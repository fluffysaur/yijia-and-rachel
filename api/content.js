// The public site copy for signed-in guests and admins (GET), and the admin save (PUT).
// Keep this at 12 Vercel functions (Hobby plan limit): the save lives in this same file, not in a new api/ file.
import { jsonMethod, readBearerSession } from "./admin/_lib/session.js";
import { readSiteContent, readSiteContentHistory, saveSiteContent } from "./admin/_lib/siteContent.js";
import { getServiceClient } from "./admin/_lib/supabase.js";

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET", "PUT"])) return;

  // Any valid guest or admin session may read; the role decides which sections come back.
  const session = readBearerSession(req);
  if (!session) {
    res.status(401).json({ error: "Sign in to view the site." });
    return;
  }

  if (req.method === "PUT") {
    await saveSection(req, res, session);
    return;
  }

  if (typeof req.query?.history === "string") {
    await sendHistory(req, res, session);
    return;
  }

  // Copy depends on who asks and changes when an admin saves, so no shared cache may keep it.
  res.setHeader("Cache-Control", "private, no-store");

  try {
    const sections = await readSiteContent(getServiceClient(), session.role);
    res.status(200).json({ sections });
  } catch (error) {
    console.error("Unable to load site content.", error);
    res.status(500).json({ error: "Unable to load the site content." });
  }
}

// Admin only. Saving publishes straight away; a stale save is rejected with 409 and the section's current value.
async function saveSection(req, res, session) {
  if (session.role !== "admin") {
    res.status(403).json({ error: "Only admins can edit the site content." });
    return;
  }
  res.setHeader("Cache-Control", "no-store");

  const { key, value, updatedAt, savedBy } = req.body ?? {};
  if (typeof key !== "string") {
    res.status(400).json({ error: "Missing the section to save." });
    return;
  }

  try {
    const result = await saveSiteContent(getServiceClient(), { key, value, expectedUpdatedAt: updatedAt, savedBy });
    res.status(result.status).json(result.body);
  } catch (error) {
    console.error("Unable to save site content.", error);
    res.status(500).json({ error: "Unable to save the site content." });
  }
}

// Admin only: the saved versions of one section, for the Versions panel.
async function sendHistory(req, res, session) {
  if (session.role !== "admin") {
    res.status(403).json({ error: "Only admins can see the version history." });
    return;
  }
  res.setHeader("Cache-Control", "private, no-store");
  try {
    const result = await readSiteContentHistory(getServiceClient(), req.query.history);
    res.status(result.status).json(result.body);
  } catch (error) {
    console.error("Unable to load site content history.", error);
    res.status(500).json({ error: "Unable to load the version history." });
  }
}
