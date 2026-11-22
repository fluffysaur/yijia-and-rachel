import { jsonMethod, requireAdmin } from "./_lib/session.js";
import { getServiceClient } from "./_lib/supabase.js";

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["PUT"])) return;
  if (!requireAdmin(req, res)) return;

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
