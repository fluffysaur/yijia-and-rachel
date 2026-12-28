import { createHmac, timingSafeEqual } from "node:crypto";

const guestSessionDurationMs = 7 * 24 * 60 * 60 * 1000;
const adminSessionDurationMs = 8 * 60 * 60 * 1000;

// A dedicated secret means rotating ADMIN_PASSWORD no longer signs every guest out.
function secret() {
  return process.env.SESSION_SECRET || "";
}

export function hasSessionSecret() {
  return secret().length >= 32;
}

function base64UrlEncode(value) {
  return Buffer.from(value).toString("base64url");
}

function base64UrlDecode(value) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(payload) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

/** `generalInviteId` marks a guest on a general link who has not replied yet, so has no invite. */
export function createSessionToken(role, inviteGroupId = null, generalInviteId = null) {
  if (!hasSessionSecret()) {
    throw new Error("SESSION_SECRET must be set to at least 32 characters.");
  }
  const expiresAt = Date.now() + (role === "admin" ? adminSessionDurationMs : guestSessionDurationMs);
  const general = generalInviteId ? { generalInviteId } : {};
  const payload = base64UrlEncode(JSON.stringify({ role, expiresAt, inviteGroupId, ...general }));
  return {
    role,
    expiresAt,
    inviteGroupId,
    ...general,
    token: `${payload}.${sign(payload)}`,
  };
}

export function verifySessionToken(token) {
  if (!token || !hasSessionSecret()) return null;

  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;

  const expectedSignature = sign(payload);
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);
  if (signatureBuffer.length !== expectedBuffer.length || !timingSafeEqual(signatureBuffer, expectedBuffer)) {
    return null;
  }

  try {
    const session = JSON.parse(base64UrlDecode(payload));
    if (!["lunch", "full", "admin"].includes(session.role) || Number(session.expiresAt) <= Date.now()) {
      return null;
    }
    return {
      role: session.role,
      expiresAt: Number(session.expiresAt),
      inviteGroupId: typeof session.inviteGroupId === "string" ? session.inviteGroupId : null,
      ...(typeof session.generalInviteId === "string" ? { generalInviteId: session.generalInviteId } : {}),
    };
  } catch {
    return null;
  }
}

export function readBearerSession(req) {
  const header = req.headers?.authorization || "";
  return verifySessionToken(header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "");
}

export function requireAdmin(req, res) {
  const session = readBearerSession(req);

  if (session?.role !== "admin") {
    res.status(401).json({ error: "Admin session required." });
    return null;
  }

  return session;
}

export function jsonMethod(req, res, methods) {
  if (methods.includes(req.method)) return true;

  res.setHeader("Allow", methods.join(", "));
  res.status(405).json({ error: "Method not allowed." });
  return false;
}
