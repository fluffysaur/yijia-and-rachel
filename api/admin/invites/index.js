import { jsonMethod, requireAdmin } from "../_lib/session.js";
import { listAdminInviteRows } from "../_lib/supabase.js";

// Invites are only created and removed by the Notion sync (api/admin/notion-sync.js).
export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET"])) return;
  if (!requireAdmin(req, res)) return;

  try {
    res.status(200).json({ rows: await listAdminInviteRows() });
  } catch (error) {
    console.error("Unable to load invites.", error);
    res.status(500).json({ error: "Unable to load invites." });
  }
}
