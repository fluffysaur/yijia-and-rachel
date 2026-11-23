// Called by the RSVP form after a successful submit to mirror the saved answers into Notion.
// It only re-reads stored state, so any signed-in guest may trigger it; nothing in the body is written.
import { pushToNotionSafely } from "../admin/_lib/notionPush.js";
import { jsonMethod, verifySessionToken } from "../admin/_lib/session.js";
import { getServiceClient } from "../admin/_lib/supabase.js";

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["POST"])) return;

  const header = req.headers.authorization || "";
  const session = verifySessionToken(header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "");
  if (!session) {
    res.status(401).json({ error: "Session required." });
    return;
  }

  const inviteGroupId = typeof req.body?.inviteGroupId === "string" ? req.body.inviteGroupId : "";
  if (!inviteGroupId) {
    res.status(400).json({ error: "inviteGroupId is required." });
    return;
  }
  if (session.role !== "admin" && session.inviteGroupId && session.inviteGroupId !== inviteGroupId) {
    res.status(403).json({ error: "This session belongs to a different invite." });
    return;
  }

  const result = await pushToNotionSafely(getServiceClient(), { groupIds: [inviteGroupId] });
  res.status(200).json({ notion: result ?? { skipped: true } });
}
