// The public site copy for signed-in guests and admins.
// Keep this at 12 Vercel functions (Hobby plan limit): PR 2's PUT must live in this same file,
// not in a new api/ file.
import { jsonMethod, readBearerSession } from "./admin/_lib/session.js";
import { readSiteContent } from "./admin/_lib/siteContent.js";
import { getServiceClient } from "./admin/_lib/supabase.js";

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET"])) return;

  // Any valid guest or admin session may read; the role decides which sections come back.
  const session = readBearerSession(req);
  if (!session) {
    res.status(401).json({ error: "Sign in to view the site." });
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
