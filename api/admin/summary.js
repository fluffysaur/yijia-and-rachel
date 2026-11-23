import { buildAdminSummary } from "./_lib/adminSummary.js";
import { jsonMethod, requireAdmin } from "./_lib/session.js";
import { listAdminInviteRows } from "./_lib/supabase.js";

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET"])) return;
  if (!requireAdmin(req, res)) return;

  try {
    const rows = await listAdminInviteRows();
    res.status(200).json({ summary: buildAdminSummary(rows) });
  } catch (error) {
    console.error("Unable to load summary.", error);
    res.status(500).json({ error: error instanceof Error ? error.message : "Unable to load summary." });
  }
}
