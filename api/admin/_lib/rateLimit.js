// Failed-password throttle backed by the login_attempts table (service role only).
// Counts failures, not attempts, so a venue full of guests on one Wi-Fi IP is not locked out
// by successful logins. Fails open if the table is unavailable so guests can still sign in.
export const failureWindowMs = 15 * 60 * 1000;
export const maxFailuresPerWindow = 20;

export function clientIp(req) {
  const forwarded = req.headers?.["x-forwarded-for"];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded || "").split(",")[0].trim();
  return first || String(req.headers?.["x-real-ip"] || req.socket?.remoteAddress || "unknown");
}

export async function isRateLimited(supabase, ip, now = Date.now()) {
  try {
    const { count, error } = await supabase
      .from("login_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip", ip)
      .gte("attempted_at", new Date(now - failureWindowMs).toISOString());
    if (error) throw error;
    return (count ?? 0) >= maxFailuresPerWindow;
  } catch (error) {
    console.error("Unable to read login attempts.", error);
    return false;
  }
}

export async function recordFailedAttempt(supabase, ip, now = Date.now()) {
  try {
    const { error } = await supabase.from("login_attempts").insert({ ip, attempted_at: new Date(now).toISOString() });
    if (error) throw error;
    await supabase
      .from("login_attempts")
      .delete()
      .lt("attempted_at", new Date(now - 24 * 60 * 60 * 1000).toISOString());
  } catch (error) {
    console.error("Unable to record login attempt.", error);
  }
}

export function sendRateLimited(res, error = "Too many incorrect passwords. Please wait 15 minutes and try again.") {
  res.setHeader("Retry-After", String(Math.ceil(failureWindowMs / 1000)));
  res.status(429).json({ error });
}

/** Replies through general links are counted apart from failed passwords, so neither can use up the other. */
export function replyLimitKey(req) {
  return `reply:${clientIp(req)}`;
}
