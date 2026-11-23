import { pushToNotionSafely } from "./_lib/notionPush.js";
import { notionHostPageId } from "./_lib/notionSync.js";
import { normalizeTableName } from "./_lib/notionWriteback.js";
import { jsonMethod, requireAdmin } from "./_lib/session.js";
import { getServiceClient } from "./_lib/supabase.js";

// PATCH { guestId, tableName }: reassign a dinner table on the day. A Notion-synced guest moves
// with their whole Notion row (host + its +1/kid slots), and the change is written back to Notion.
async function updateTable(req, res) {
  const { guestId, tableName: rawTableName } = req.body || {};
  if (!guestId) {
    res.status(400).json({ error: "guestId is required." });
    return;
  }

  const supabase = getServiceClient();
  const tableName = normalizeTableName(rawTableName);
  const { data: guest, error: fetchError } = await supabase
    .from("invite_guests")
    .select("id,notion_page_id")
    .eq("id", guestId)
    .maybeSingle();
  if (fetchError) throw fetchError;
  if (!guest) {
    res.status(404).json({ error: "Guest not found." });
    return;
  }

  const hostPageId = notionHostPageId(guest.notion_page_id);
  // Notion page ids are fixed-length UUIDs, so the prefix matches the host row and its slots only.
  const query = supabase.from("invite_guests").update({ table_name: tableName, updated_at: new Date().toISOString() });
  const { data: updated, error: updateError } = await (hostPageId
    ? query.like("notion_page_id", `${hostPageId}%`)
    : query.eq("id", guestId)
  ).select("id,notion_page_id");
  if (updateError) throw updateError;

  const hostRow = hostPageId ? (updated ?? []).find((row) => row.notion_page_id === hostPageId) : null;
  if (hostRow) {
    // Flag first so a failed write is kept (not overwritten) and retried by the next Sync.
    const { error } = await supabase.from("invite_guests").update({ notion_sync_pending: true }).eq("id", hostRow.id);
    if (error) throw error;
  }
  const notion = hostRow ? await pushToNotionSafely(supabase, { guestIds: [hostRow.id], includeTable: true }) : null;

  res.status(200).json({
    tableName,
    guestIds: (updated ?? []).map((row) => row.id),
    notionPending: Boolean(notion && (notion.failed > 0 || notion.errors.length > 0)),
  });
}

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["PUT", "PATCH"])) return;
  if (!requireAdmin(req, res)) return;

  if (req.method === "PATCH") {
    try {
      await updateTable(req, res);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unable to update table." });
    }
    return;
  }

  try {
    const { inviteGroupId, eventType, checkedInGuestIds } = req.body || {};
    if (!inviteGroupId || (eventType !== "ceremony" && eventType !== "dinner")) {
      res.status(400).json({ error: "inviteGroupId and valid eventType are required." });
      return;
    }

    const supabase = getServiceClient();
    const checkedSet = new Set(Array.isArray(checkedInGuestIds) ? checkedInGuestIds.map(String) : []);
    const column = eventType === "ceremony" ? "church_checked_in" : "dinner_checked_in";
    const now = new Date().toISOString();

    const { data: guests, error: fetchError } = await supabase
      .from("invite_guests")
      .select("id")
      .eq("invite_group_id", inviteGroupId);
    if (fetchError) throw fetchError;

    const checkedIds = (guests ?? []).map((g) => g.id).filter((id) => checkedSet.has(id));
    const uncheckedIds = (guests ?? []).map((g) => g.id).filter((id) => !checkedSet.has(id));

    if (checkedIds.length) {
      const { error } = await supabase
        .from("invite_guests")
        .update({ [column]: true, updated_at: now })
        .in("id", checkedIds);
      if (error) throw error;
    }

    if (uncheckedIds.length) {
      const { error } = await supabase
        .from("invite_guests")
        .update({ [column]: false, updated_at: now })
        .in("id", uncheckedIds);
      if (error) throw error;
    }

    res.status(200).json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Unable to update check-in." });
  }
}
