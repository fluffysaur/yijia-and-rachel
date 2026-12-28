import { createHash, timingSafeEqual } from "node:crypto";
import { clientIp, isRateLimited, recordFailedAttempt, sendRateLimited } from "../admin/_lib/rateLimit.js";
import { findGeneralInviteByCode, isReplyToGeneralInvite } from "../admin/_lib/generalInvites.js";
import { createSessionToken, hasSessionSecret, jsonMethod, readBearerSession } from "../admin/_lib/session.js";
import { findInviteGroupByPassword, getServiceClient, readInviteRole } from "../admin/_lib/supabase.js";

function safeEqual(a, b) {
  const digest = (value) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["POST"])) return;

  // Fail closed: never fall back to a default admin password or an unsigned session.
  const adminPassword = process.env.ADMIN_PASSWORD || "";
  if (!adminPassword || !hasSessionSecret()) {
    console.error("ADMIN_PASSWORD and SESSION_SECRET must be configured.");
    res.status(500).json({ error: "Sign-in is not configured." });
    return;
  }

  const password = typeof req.body?.password === "string" ? req.body.password.trim() : "";
  if (!password) {
    res.status(401).json({ error: "Invalid password." });
    return;
  }

  let supabase;
  try {
    supabase = getServiceClient();
  } catch (error) {
    console.error("Unable to reach Supabase.", error);
    res.status(500).json({ error: "Sign-in is temporarily unavailable." });
    return;
  }

  const ip = clientIp(req);
  if (await isRateLimited(supabase, ip)) {
    sendRateLimited(res);
    return;
  }

  // An invite link is for guests only, so a link carrying the admin password never signs the admin in.
  const viaLink = req.body?.via === "link";
  if (!viaLink && safeEqual(password, adminPassword)) {
    res.status(200).json(createSessionToken("admin"));
    return;
  }

  try {
    const data = await findInviteGroupByPassword(supabase, password);

    if (data) {
      // The role always comes from the invite: any dinner-invited guest unlocks full details.
      const role = await readInviteRole(supabase, data.id);
      res.status(200).json(createSessionToken(role, String(data.id)));
      return;
    }

    // A general link has no invite until the guest replies. A closed one still signs in, so it can say so.
    const general = await findGeneralInviteByCode(supabase, password);
    if (general) {
      // Opening the link again on the device that replied through it goes back to that reply.
      const ownId = readBearerSession(req)?.inviteGroupId;
      if (ownId && (await isReplyToGeneralInvite(supabase, ownId, general.id))) {
        res.status(200).json(createSessionToken(await readInviteRole(supabase, ownId), ownId));
        return;
      }
      res.status(200).json(createSessionToken(general.includesDinner ? "full" : "lunch", null, general.id));
      return;
    }
  } catch (error) {
    console.error("Unable to check invite password.", error);
    res.status(500).json({ error: "Sign-in is temporarily unavailable." });
    return;
  }

  await recordFailedAttempt(supabase, ip);
  res.status(401).json({ error: "Invalid password." });
}
