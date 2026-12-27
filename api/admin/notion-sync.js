import { CUTOVER_SETTING_KEY } from "./_lib/guestListOwnership.js";
import { jsonMethod, requireAdmin } from "./_lib/session.js";
import { fetchNotionGuestPages, readNotionConfig, restoreNotionPage } from "./_lib/notionClient.js";
import { readNotionChangedIds, updateNotionChangedIds } from "./_lib/notionChanged.js";
import { buildPlannedGroups, diffNotionSync, parseNotionPage } from "./_lib/notionSync.js";
import { pushToNotionSafely } from "./_lib/notionPush.js";
import { chunk, errorMessage, forEachConcurrent, selectAll } from "./_lib/paged.js";
import { buildGroupNormalizedName, createUniqueInvitePasswords, getServiceClient } from "./_lib/supabase.js";

/** Rows per bulk insert. */
const INSERT_CHUNK_SIZE = 500;

export async function loadExisting(supabase) {
  // Paged: a truncated read makes the diff re-insert guests that already exist (issue #17).
  const [groups, guests, responses] = await Promise.all([
    selectAll(supabase, "invite_groups", "id,group_name,notion_group_key,invited_at,category,sort_order"),
    selectAll(
      supabase,
      "invite_guests",
      "id,invite_group_id,name,custom_name,is_plus_one,slot_type,notion_page_id,church_invited,dinner_invited,church_attending,dinner_attending,notion_rsvp_status,sort_order,table_name,notion_sync_pending,dietary_preference,notion_last_edited_at,updated_at",
    ),
    selectAll(supabase, "rsvp_responses", "id,invite_group_id,source"),
  ]);

  const sourceByGroup = new Map(responses.map((row) => [row.invite_group_id, row.source ?? "site"]));
  const guestsByGroup = new Map();
  for (const guest of guests) {
    const list = guestsByGroup.get(guest.invite_group_id) ?? [];
    list.push(guest);
    guestsByGroup.set(guest.invite_group_id, list);
  }
  return groups.map((group) => ({
    id: group.id,
    groupName: group.group_name,
    notionGroupKey: group.notion_group_key,
    invitedAt: group.invited_at ?? null,
    category: group.category ?? null,
    sortOrder: Number(group.sort_order ?? 0),
    // Only website RSVPs are protected; Notion-sourced ones just mirror Notion.
    hasRsvp: sourceByGroup.get(group.id) === "site",
    rsvpSource: sourceByGroup.get(group.id) ?? null,
    guests: (guestsByGroup.get(group.id) ?? [])
      .map((guest) => ({
        id: guest.id,
        name: guest.name,
        customName: guest.custom_name ?? null,
        isPlusOne: Boolean(guest.is_plus_one),
        slotType: guest.slot_type ?? (guest.is_plus_one ? "plus_one" : "guest"),
        notionPageId: guest.notion_page_id,
        churchInvited: Boolean(guest.church_invited),
        dinnerInvited: Boolean(guest.dinner_invited),
        churchAttending: Boolean(guest.church_attending),
        dinnerAttending: Boolean(guest.dinner_attending),
        notionRsvpStatus: guest.notion_rsvp_status ?? null,
        sortOrder: Number(guest.sort_order ?? 0),
        tableName: guest.table_name ?? null,
        notionSyncPending: Boolean(guest.notion_sync_pending),
        dietaryPreference: guest.dietary_preference ?? "",
        notionLastEditedAt: guest.notion_last_edited_at ?? null,
        updatedAt: guest.updated_at ?? null,
      })),
  }));
}

/** Whether the one-time cutover sync has run (issue #90). Absent means seed mode: Notion seeds category and order. */
export async function readCutover(supabase) {
  const { data, error } = await supabase.from("site_settings").select("key,value").eq("key", CUTOVER_SETTING_KEY);
  if (error) throw error;
  return Boolean(data?.[0]?.value);
}

async function computeDiff(supabase, config, conflictChoices, removalChoices) {
  const pages = await fetchNotionGuestPages(config);
  const planned = buildPlannedGroups(pages.map(parseNotionPage));
  const cutover = await readCutover(supabase);
  const diff = diffNotionSync(planned, await loadExisting(supabase), { conflictChoices, removalChoices, cutover });
  return { diff, planned, pages };
}

/** Admin conflict choices from the apply body: { guestId: "notion" | "website" }. */
function readConflictChoices(body) {
  const raw = body?.conflictChoices;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).filter(([, choice]) => choice === "notion" || choice === "website"),
  );
}

/** Admin choices for invites whose Notion page is gone: { groupId: "remove" | "restore" }. */
function readRemovalChoices(body) {
  const raw = body?.removalChoices;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([, choice]) => choice === "remove" || choice === "restore"));
}

/** The apply must answer exactly the conflicts found now; otherwise something changed since the review. */
function choicesMatchConflicts(conflicts, choices) {
  const ids = conflicts.map((conflict) => conflict.guestId).sort();
  const chosen = Object.keys(choices).sort();
  return ids.length === chosen.length && ids.every((id, index) => id === chosen[index]);
}

/** Guests whose website changes have not reached Notion yet, and the invites they belong to. */
async function loadPendingWritebacks(supabase) {
  const rows = await selectAll(supabase, "invite_guests", "id,invite_group_id", (query) =>
    query.eq("notion_sync_pending", true),
  );
  return { count: rows.length, groupIds: new Set(rows.map((row) => row.invite_group_id)) };
}

/** Bring back the Notion pages the admin chose to restore, and remember the edit time that produces. */
export async function restoreRemovedPages(supabase, config, restores) {
  const result = { restored: 0, failed: 0 };
  for (const restore of restores) {
    try {
      const page = await restoreNotionPage(config, restore.pageId);
      result.restored += 1;
      if (page?.last_edited_time && restore.hostGuestId) {
        await supabase
          .from("invite_guests")
          .update({ notion_last_edited_at: page.last_edited_time, notion_last_synced_at: new Date().toISOString() })
          .eq("id", restore.hostGuestId);
      }
    } catch (error) {
      console.error("Notion page restore failed", error);
      result.failed += 1;
    }
  }
  return result;
}

function guestRow(fields, groupId, now, { isInsert = false } = {}) {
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
  // Bulk inserts send every row with the union of all keys, so a key missing from some
  // rows becomes an explicit null (not the column default) and violates not-null. Always
  // set the attending flags on insert; on update, only clear them when not invited.
  if (isInsert || !fields.churchInvited) row.church_attending = false;
  if (isInsert || !fields.dinnerInvited) row.dinner_attending = false;
  if (isInsert) row.notion_rsvp_status = null;
  // The Notion edit time this sync saw for the host row, so later edits there can be told apart.
  // Inserts always send both keys (see above); slots have no Notion page of their own.
  if (isInsert || fields.notionLastEditedAt) {
    row.notion_last_edited_at = fields.notionLastEditedAt ?? null;
    row.notion_last_synced_at = fields.notionLastEditedAt ? now : null;
  }
  // Set only when an admin kept Notion's side of a conflict.
  if (fields.dietaryPreference !== undefined) row.dietary_preference = fields.dietaryPreference;
  if (fields.notionSyncPending !== undefined) row.notion_sync_pending = fields.notionSyncPending;
  // A Notion +1 or child name fills custom_name; a blank one leaves the website's name alone, unless the
  // child was dropped from Notion's Kids Names.
  if (isInsert || fields.customName || fields.clearCustomName) row.custom_name = fields.customName ?? null;
  // A reply pulled from Notion (or the clearing of one) sets attendance explicitly.
  if (fields.rsvp) {
    row.church_attending = fields.rsvp.churchAttending;
    row.dinner_attending = fields.rsvp.dinnerAttending;
    row.notion_rsvp_status = fields.rsvp.notionRsvpStatus;
  }
  return row;
}

// Order matters: create groups, move/update guests out of doomed groups, delete removed
// guests, insert new guests, then rename and delete groups. Each phase is batched (bulk
// inserts, chunked deletes, bounded-concurrency updates) so large syncs fit the function
// time limit. Re-running converges, so a partial failure is fixed by syncing again.
export async function applyDiff(supabase, { diff, planned }) {
  const now = new Date().toISOString();
  const groupIds = new Map();
  const plannedByKey = new Map(planned.groups.map((group) => [group.key, group]));

  const newInviteNames = diff.groupCreates.map((create) => {
    const mainGuest = plannedByKey.get(create.notionGroupKey)?.guests.find((guest) => !guest.isPlusOne);
    return mainGuest?.name ?? create.groupName;
  });
  const passwords = await createUniqueInvitePasswords(supabase, newInviteNames);
  const refByKey = new Map(diff.groupCreates.map((create) => [create.notionGroupKey, create.ref]));
  for (const creates of chunk(diff.groupCreates, INSERT_CHUNK_SIZE)) {
    const offset = diff.groupCreates.indexOf(creates[0]);
    const { data, error } = await supabase
      .from("invite_groups")
      .insert(
        creates.map((create, index) => ({
          group_name: create.groupName,
          notion_group_key: create.notionGroupKey,
          category: create.category ?? null,
          sort_order: create.sortOrder ?? 0,
          invite_password: passwords[offset + index],
          normalized_name: buildGroupNormalizedName(
            create.groupName,
            plannedByKey.get(create.notionGroupKey)?.guests ?? [],
          ),
        })),
      )
      .select("id,notion_group_key");
    if (error) throw error;
    // notion_group_key is unique, so it maps returned rows back to their create refs.
    for (const row of data ?? []) groupIds.set(refByKey.get(row.notion_group_key), row.id);
  }
  const resolve = (ref) => groupIds.get(ref) ?? ref;

  await forEachConcurrent(diff.guestUpdates, async (update) => {
    const { error } = await supabase
      .from("invite_guests")
      .update(guestRow(update.fields, resolve(update.groupRef), now))
      .eq("id", update.id);
    if (error) throw error;
  });

  await forEachConcurrent(diff.notionSeen, async (seen) => {
    const { error } = await supabase
      .from("invite_guests")
      .update({ notion_last_edited_at: seen.notionLastEditedAt, notion_last_synced_at: now })
      .eq("id", seen.id);
    if (error) throw error;
  });

  for (const ids of chunk(diff.guestDeletes.map((guest) => guest.id))) {
    const { error } = await supabase.from("invite_guests").delete().in("id", ids);
    if (error) throw error;
  }

  for (const inserts of chunk(diff.guestInserts, INSERT_CHUNK_SIZE)) {
    const { error } = await supabase
      .from("invite_guests")
      .insert(inserts.map((guest) => guestRow(guest, resolve(guest.groupRef), now, { isInsert: true })));
    if (error) throw error;
  }

  // Existing groups: apply renames/links and refresh the search index when their guests changed.
  const touchedGroups = new Set([
    ...diff.groupUpdates.map((group) => group.id),
    ...diff.guestUpdates.map((guest) => guest.groupRef),
    ...diff.guestInserts.map((guest) => guest.groupRef),
    ...diff.guestDeletes.map((guest) => guest.groupId),
  ]);
  const groupRefreshes = planned.groups.filter((plannedGroup) => {
    const groupId = diff.groupRefs[plannedGroup.key];
    return groupId && !groupId.startsWith("new:") && touchedGroups.has(groupId);
  });
  const groupUpdateById = new Map(diff.groupUpdates.map((update) => [update.id, update]));
  await forEachConcurrent(groupRefreshes, async (plannedGroup) => {
    // After the cutover the website owns the name, category and order: only the Notion link is written,
    // plus a category or order the admin took from Notion in the conflict review.
    const chosen = groupUpdateById.get(diff.groupRefs[plannedGroup.key]);
    const seed = diff.cutover
      ? {
          ...(chosen?.category !== undefined ? { category: chosen.category } : {}),
        }
      : {
          group_name: plannedGroup.groupName,
          normalized_name: buildGroupNormalizedName(plannedGroup.groupName, plannedGroup.guests),
          category: plannedGroup.category ?? null,
          sort_order: plannedGroup.sortOrder ?? 0,
        };
    const { error } = await supabase
      .from("invite_groups")
      .update({ notion_group_key: plannedGroup.key, ...seed, updated_at: now })
      .eq("id", diff.groupRefs[plannedGroup.key]);
    if (error) throw error;
  });

  for (const ids of chunk(diff.groupDeletes.map((group) => group.id))) {
    const { error } = await supabase.from("invite_groups").delete().in("id", ids);
    if (error) throw error;
  }

  // Notion RSVP replies: clear withdrawn ones, record complete ones, mark texted invites as sent.
  // Deletes only ever match Notion-sourced rows, so a guest's own RSVP is never removed here.
  for (const ids of chunk(diff.rsvpDeletes.map((rsvp) => rsvp.groupId))) {
    const { error } = await supabase.from("rsvp_responses").delete().in("invite_group_id", ids).eq("source", "notion");
    if (error) throw error;
  }
  for (const creates of chunk(diff.rsvpCreates, INSERT_CHUNK_SIZE)) {
    const { error } = await supabase.from("rsvp_responses").upsert(
      creates.map((rsvp) => ({
        invite_group_id: resolve(rsvp.groupRef),
        responder_name: rsvp.responderName,
        general_notes: "",
        locked_for_guest_edit: false,
        source: "notion",
        submitted_at: now,
        updated_at: now,
      })),
      // A guest may have submitted between the read and now: keep their RSVP.
      { onConflict: "invite_group_id", ignoreDuplicates: true },
    );
    if (error) throw error;
  }
  for (const ids of chunk(diff.invitedUpdates.map((group) => resolve(group.groupRef)))) {
    const { error } = await supabase
      .from("invite_groups")
      .update({ invited_at: now, updated_at: now })
      .in("id", ids)
      .is("invited_at", null);
    if (error) throw error;
  }

  // The first successful seed sync is the cutover: from now on the website owns the guest list.
  if (!diff.cutover) {
    const { error } = await supabase
      .from("site_settings")
      .upsert({ key: CUTOVER_SETTING_KEY, value: now, updated_at: now }, { onConflict: "key" });
    if (error) throw error;
  }

  return {
    categorySeeded: !diff.cutover,
    groupsCreated: diff.groupCreates.length,
    groupsUpdated: diff.groupUpdates.length,
    groupsDeleted: diff.groupDeletes.length,
    guestsAdded: diff.guestInserts.length,
    guestsUpdated: diff.guestUpdates.length,
    guestsRemoved: diff.guestDeletes.length,
    rsvpsRecorded: diff.rsvpCreates.length,
    rsvpsCleared: diff.rsvpDeletes.length,
    invitesMarkedSent: diff.invitedUpdates.length,
    conflictsResolved: diff.conflicts.length,
  };
}

/**
 * "Update Notion": send every waiting website change, without pulling anything in. One call stops after the
 * push's time budget, so the client calls again while `waiting` (invites) keeps falling.
 */
async function sendWaitingChanges(res, supabase) {
  const result = await pushToNotionSafely(supabase, {
    pendingOnly: true,
    includeTable: true,
    includePlusOneName: true,
    includeStructure: true,
  });
  const waiting = (await loadPendingWritebacks(supabase)).groupIds.size;
  if (result?.errors.length) console.error("Notion update errors", result.errors);
  res.status(200).json({ waiting, needsReview: result?.deferred ?? 0, failed: Boolean(result?.errors.length) });
}

// GET previews a sync, POST applies it, PUT only sends waiting website changes to Notion.
export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET", "POST", "PUT"])) return;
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
    if (req.method === "PUT") {
      await sendWaitingChanges(res, supabase);
      return;
    }
    const conflictChoices = req.method === "POST" ? readConflictChoices(req.body) : {};
    const removalChoices = req.method === "POST" ? readRemovalChoices(req.body) : {};
    const computed = await computeDiff(supabase, config, conflictChoices, removalChoices);

    if (req.method === "GET") {
      const pending = await loadPendingWritebacks(supabase);
      if (computed.diff.cutover) {
        // Conflicts and removed pages found now are what the guest list editor marks "Notion changed";
        // earlier marks stay only while the invite still has an unsent change.
        const earlier = await readNotionChangedIds(supabase);
        await updateNotionChangedIds(supabase, {
          replace: [...computed.diff.notionChangedGroupIds, ...[...earlier].filter((id) => pending.groupIds.has(id))],
        });
      }
      res.status(200).json({ preview: { ...computed.diff, pendingWritebacks: pending.count } });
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
    if (!choicesMatchConflicts(computed.diff.conflicts, conflictChoices)) {
      res.status(409).json({
        error: "Guests edited on both Notion and the website changed since the review. Review the conflicts again.",
        preview: computed.diff,
      });
      return;
    }

    if (!Object.keys(removalChoices).every((id) => computed.diff.notionRemovals.some((removal) => removal.groupId === id))) {
      res.status(409).json({
        error: "An invite removed in Notion changed since the review. Review the removals again.",
        preview: computed.diff,
      });
      return;
    }

    let applied;
    try {
      applied = await applyDiff(supabase, computed);
    } catch (error) {
      console.error("Notion sync apply failed", error);
      res.status(500).json({
        error: `${errorMessage(error, "Notion sync failed.")} Some changes may already be saved; run the sync again to finish.`,
        partial: true,
      });
      return;
    }
    // What is still waiting for the admin: removed pages with no choice yet. The push below adds any invite it holds back.
    await updateNotionChangedIds(supabase, {
      replace: computed.diff.notionRemovals.filter((removal) => !removal.choice).map((removal) => removal.groupId),
    });
    const restored = await restoreRemovedPages(supabase, config, computed.diff.restores);
    if (computed.diff.sortWritebacks.length) {
      // The website's order always wins: mark these hosts pending so the push below overwrites Notion's Sort.
      for (const ids of chunk(computed.diff.sortWritebacks)) {
        const { error } = await supabase.from("invite_guests").update({ notion_sync_pending: true }).in("id", ids);
        if (error) throw error;
      }
    }
    // Retry RSVP / sent / table / +1 and kids' name write-backs that failed earlier, reusing the pages just read.
    // The pull above already copied non-blank Notion +1 names in, so a name push here only fills a blank.
    const pages = new Map(computed.pages.map((page) => [String(page.id), page]));
    const retry = await pushToNotionSafely(supabase, { pendingOnly: true, includeTable: true, includePlusOneName: true, includeStructure: true, pages });
    const names = computed.diff.plusOneNameWritebacks.length
      ? await pushToNotionSafely(supabase, { guestIds: computed.diff.plusOneNameWritebacks, includePlusOneName: true, pages })
      : null;
    res.status(200).json({
      applied: {
        ...applied,
        writebacksRetried: (retry?.updated ?? 0) + (names?.updated ?? 0),
        writebacksFailed: (retry?.failed ?? 0) + (names?.failed ?? 0),
        pagesRestored: restored.restored,
        restoresFailed: restored.failed,
      },
    });
  } catch (error) {
    console.error("Notion sync failed", error);
    res.status(500).json({ error: errorMessage(error, "Notion sync failed.") });
  }
}
