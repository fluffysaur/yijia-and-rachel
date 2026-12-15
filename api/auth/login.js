import { createHash, timingSafeEqual } from "node:crypto";
import { clientIp, isRateLimited, recordFailedAttempt, sendRateLimited } from "../admin/_lib/rateLimit.js";
import { createSessionToken, hasSessionSecret, jsonMethod } from "../admin/_lib/session.js";
import { findInviteGroupByPassword, getServiceClient } from "../admin/_lib/supabase.js";
import { sessionResponse } from "../admin/_lib/dinnerEvent.js";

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
    res.status(200).json(sessionResponse(createSessionToken("admin")));
    return;
  }

  try {
    const data = await findInviteGroupByPassword(supabase, password);

    if (data) {
      const { data: dinnerGuests, error: guestError } = await supabase
        .from("invite_guests")
        .select("id")
        .eq("invite_group_id", data.id)
        .eq("dinner_invited", true)
        .limit(1);
      if (guestError) throw guestError;

      // The role always comes from the invite: any dinner-invited guest unlocks full details.
      const role = (dinnerGuests ?? []).length > 0 ? "full" : "lunch";
      res.status(200).json(sessionResponse(createSessionToken(role, String(data.id))));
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
