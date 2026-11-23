import { jsonMethod, requireAdmin } from "../_lib/session.js";
import { getServiceClient } from "../_lib/supabase.js";

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["DELETE", "PUT"])) return;
  if (!requireAdmin(req, res)) return;

  try {
    const supabase = getServiceClient();

    if (req.method === "DELETE") {
      const { data: existing } = await supabase
        .from("rsvp_responses")
        .select("invite_group_id")
        .eq("id", req.query.id)
        .maybeSingle();

      const { error } = await supabase.from("rsvp_responses").delete().eq("id", req.query.id);
      if (error) throw error;

      if (existing?.invite_group_id) {
        await supabase
          .from("invite_guests")
          .update({
            church_attending: false,
            dinner_attending: false,
            notion_rsvp_status: null,
            updated_at: new Date().toISOString(),
          })
          .eq("invite_group_id", existing.invite_group_id);
      }

      res.status(200).json({ ok: true });
      return;
    }

    const response = req.body?.response;
    if (!response || response.id !== req.query.id || !response.inviteGroupId) {
      res.status(400).json({ error: "Invalid RSVP payload." });
      return;
    }

    const timestamp = new Date().toISOString();
    const { error: responseError } = await supabase.from("rsvp_responses").upsert(
      {
        id: response.id,
        invite_group_id: response.inviteGroupId,
        responder_name: response.responderName,
        general_notes: response.generalNotes,
        locked_for_guest_edit: true,
        submitted_at: response.submittedAt || timestamp,
        updated_at: timestamp,
      },
      { onConflict: "invite_group_id" },
    );
    if (responseError) throw responseError;

    res.status(200).json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Unable to update RSVP." });
  }
}
