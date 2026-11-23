import { jsonMethod, requireAdmin } from "./_lib/session.js";
import { fetchNotionGuestPages, readNotionConfig } from "./_lib/notionClient.js";
import { buildPlannedGroups, diffNotionSync, parseNotionPage } from "./_lib/notionSync.js";
import { pushToNotionSafely } from "./_lib/notionPush.js";
import { buildGroupNormalizedName, createUniqueInvitePassword, getServiceClient } from "./_lib/supabase.js";

async function loadExisting(supabase) {
  const [
    { data: groups, error: groupError },
    { data: guests, error: guestError },
    { data: responses, error: responseError },
  ] = await Promise.all([
    supabase.from("invite_groups").select("id,group_name,notion_group_key"),
    supabase
      .from("invite_guests")
      .select("id,invite_group_id,name,is_plus_one,slot_type,notion_page_id,church_invited,dinner_invited,sort_order,table_name,notion_sync_pending"),
    supabase.from("rsvp_responses").select("invite_group_id"),
  ]);
  if (groupError) throw groupError;
  if (guestError) throw guestError;
  if (responseError) throw responseError;

  const answered = new Set((responses ?? []).map((row) => row.invite_group_id));
  return (groups ?? []).map((group) => ({
    id: group.id,
    groupName: group.group_name,
    notionGroupKey: group.notion_group_key,
    hasRsvp: answered.has(group.id),
    guests: (guests ?? [])
      .filter((guest) => guest.invite_group_id === group.id)
      .map((guest) => ({
        id: guest.id,
        name: guest.name,
        isPlusOne: Boolean(guest.is_plus_one),
        slotType: guest.slot_type ?? (guest.is_plus_one ? "plus_one" : "guest"),
        notionPageId: guest.notion_page_id,
        churchInvited: Boolean(guest.church_invited),
        dinnerInvited: Boolean(guest.dinner_invited),
        sortOrder: Number(guest.sort_order ?? 0),
        tableName: guest.table_name ?? null,
        notionSyncPending: Boolean(guest.notion_sync_pending),
      })),
  }));
}

async function computeDiff(supabase, config) {
  const pages = await fetchNotionGuestPages(config);
  const planned = buildPlannedGroups(pages.map(parseNotionPage));
  const diff = diffNotionSync(planned, await loadExisting(supabase));
  return { diff, planned, pages };
}

async function countPendingWritebacks(supabase) {
  const { count, error } = await supabase
    .from("invite_guests")
    .select("id", { count: "exact", head: true })
    .eq("notion_sync_pending", true);
  if (error) throw error;
  return count ?? 0;
}

function guestRow(fields, groupId, now) {
  const row = {
    invite_group_id: groupId,
    sort_order: fields.sortOrder,
    name: fields.name,
    is_plus_one: fields.isPlusOne,
    slot_type: fields.slotType,
    notion_page_id: fields.notionPageId,
    church_invited: fields.churchInvited,
    dinner_invited: fields.dinnerInvited,
    table_name: fields.tableName ?? null,
    updated_at: now,
  };
  if (!fields.churchInvited) row.church_attending = false;
  if (!fields.dinnerInvited) row.dinner_attending = false;
  return row;
}

// Order matters: create groups, move/update guests out of doomed groups, delete removed
// guests, insert new guests, then rename and delete groups. Re-running converges, so a
// partial failure is fixed by syncing again.
async function applyDiff(supabase, { diff, planned }) {
  const now = new Date().toISOString();
  const groupIds = new Map();

  for (const create of diff.groupCreates) {
    const plannedGroup = planned.groups.find((group) => group.key === create.notionGroupKey);
    const { data, error } = await supabase
      .from("invite_groups")
      .insert({
        group_name: create.groupName,
        notion_group_key: create.notionGroupKey,
        invite_password: await createUniqueInvitePassword(supabase),
        normalized_name: buildGroupNormalizedName(create.groupName, plannedGroup?.guests ?? []),
      })
      .select("id")
      .single();
    if (error) throw error;
    groupIds.set(create.ref, data.id);
  }
  const resolve = (ref) => groupIds.get(ref) ?? ref;

  for (const update of diff.guestUpdates) {
    const { error } = await supabase
      .from("invite_guests")
      .update(guestRow(update.fields, resolve(update.groupRef), now))
      .eq("id", update.id);
    if (error) throw error;
  }

  if (diff.guestDeletes.length) {
    const { error } = await supabase
      .from("invite_guests")
      .delete()
      .in(
        "id",
        diff.guestDeletes.map((guest) => guest.id),
      );
    if (error) throw error;
  }

  if (diff.guestInserts.length) {
    const { error } = await supabase
      .from("invite_guests")
      .insert(diff.guestInserts.map((guest) => guestRow(guest, resolve(guest.groupRef), now)));
    if (error) throw error;
  }

  // Existing groups: apply renames/links and refresh the search index when their guests changed.
  const touchedGroups = new Set([
    ...diff.groupUpdates.map((group) => group.id),
    ...diff.guestUpdates.map((guest) => guest.groupRef),
    ...diff.guestInserts.map((guest) => guest.groupRef),
    ...diff.guestDeletes.map((guest) => guest.groupId),
  ]);
  for (const plannedGroup of planned.groups) {
    const groupId = diff.groupRefs[plannedGroup.key];
    if (!groupId || groupId.startsWith("new:") || !touchedGroups.has(groupId)) continue;

    const { error } = await supabase
      .from("invite_groups")
      .update({
        group_name: plannedGroup.groupName,
        notion_group_key: plannedGroup.key,
        normalized_name: buildGroupNormalizedName(plannedGroup.groupName, plannedGroup.guests),
        updated_at: now,
      })
      .eq("id", groupId);
    if (error) throw error;
  }

  if (diff.groupDeletes.length) {
    const { error } = await supabase
      .from("invite_groups")
      .delete()
      .in(
        "id",
        diff.groupDeletes.map((group) => group.id),
      );
    if (error) throw error;
  }

  return {
    groupsCreated: diff.groupCreates.length,
    groupsUpdated: diff.groupUpdates.length,
    groupsDeleted: diff.groupDeletes.length,
    guestsAdded: diff.guestInserts.length,
    guestsUpdated: diff.guestUpdates.length,
    guestsRemoved: diff.guestDeletes.length,
  };
}

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET", "POST"])) return;
  if (!requireAdmin(req, res)) return;

  const config = readNotionConfig();
  if (!config) {
    res.status(503).json({
      error: "Notion sync is not configured. Set NOTION_TOKEN and NOTION_GUEST_DATA_SOURCE_ID.",
    });
    return;
  }

  try {
    const supabase = getServiceClient();
    const computed = await computeDiff(supabase, config);

    if (req.method === "GET") {
      res.status(200).json({ preview: { ...computed.diff, pendingWritebacks: await countPendingWritebacks(supabase) } });
      return;
    }

    // Always re-read Notion on apply so a stale preview can never be written.
    // The admin confirms the number of flagged items they saw; if Notion changed since, re-review.
    if (computed.diff.flaggedCount > 0 && req.body?.confirmFlaggedCount !== computed.diff.flaggedCount) {
      res.status(409).json({
        error: "This sync removes or moves guests who already RSVPed. Review and confirm to continue.",
        preview: computed.diff,
      });
      return;
    }

    const applied = await applyDiff(supabase, computed);
    // Retry RSVP / sent / table write-backs that failed earlier, reusing the pages just read.
    const retry = await pushToNotionSafely(supabase, {
      pendingOnly: true,
      includeTable: true,
      pages: new Map(computed.pages.map((page) => [String(page.id), page])),
    });
    res.status(200).json({
      applied: { ...applied, writebacksRetried: retry?.updated ?? 0, writebacksFailed: retry?.failed ?? 0 },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Notion sync failed." });
  }
}
