import type { InviteGroup, InviteWithRsvp, RsvpResponse } from "../types/rsvp";
import type { SiteContent } from "../types/wedding";

export type AccessRole = "lunch" | "full" | "admin";

export type AccessSession = {
  role: AccessRole;
  expiresAt: number;
  token: string;
  inviteGroupId?: string | null;
  /** Set for a guest on a general link who has not replied yet, so has no invite. */
  generalInviteId?: string | null;
};

// v2: sessions are now signed with SESSION_SECRET and guests always carry an invite id.
export const accessSessionStorageKey = "wedding-access-session-v2";

// Keep in sync with api/admin/_lib/session.js (fixed expiry from login, no sliding renewal).
export const guestSessionDurationMs = 7 * 24 * 60 * 60 * 1000;
export const adminSessionDurationMs = 8 * 60 * 60 * 1000;

export function sessionDurationForRole(role: AccessRole) {
  return role === "admin" ? adminSessionDurationMs : guestSessionDurationMs;
}

function defaultStorage(): Storage {
  return localStorage;
}

export function isAccessRole(value: unknown): value is AccessRole {
  return value === "lunch" || value === "full" || value === "admin";
}

export function isSessionActive(session: AccessSession | null, now = Date.now()) {
  return Boolean(session && session.expiresAt > now);
}

export function readAccessSession(storage: Storage = defaultStorage()): AccessSession | null {
  const stored = storage.getItem(accessSessionStorageKey);
  if (!stored) return null;

  try {
    const parsed = JSON.parse(stored) as Partial<AccessSession>;
    if (!isAccessRole(parsed.role) || typeof parsed.expiresAt !== "number" || typeof parsed.token !== "string") {
      return null;
    }

    const session = {
      role: parsed.role,
      expiresAt: parsed.expiresAt,
      token: parsed.token,
      inviteGroupId: typeof parsed.inviteGroupId === "string" ? parsed.inviteGroupId : null,
      ...(typeof parsed.generalInviteId === "string" ? { generalInviteId: parsed.generalInviteId } : {}),
    };
    // Guest sessions from the retired shared passwords have no invite and cannot RSVP.
    if (session.role !== "admin" && !session.inviteGroupId && !session.generalInviteId) return null;
    return isSessionActive(session) ? session : null;
  } catch {
    return null;
  }
}

export function saveAccessSession(session: AccessSession, storage: Storage = defaultStorage()) {
  storage.setItem(accessSessionStorageKey, JSON.stringify(session));
}

export function clearAccessSession(storage: Storage = defaultStorage()) {
  storage.removeItem(accessSessionStorageKey);
}

export function canSeeDinner(role: AccessRole | null) {
  return role === "full" || role === "admin";
}

/** The lunch, then the dinner when the role may see it and the server sent it. */
export function eventsForSession(
  { ceremony, dinner }: Pick<SiteContent, "ceremony" | "dinner">,
  role: AccessRole | null,
) {
  return canSeeDinner(role) && dinner ? [ceremony, dinner] : [ceremony];
}

export function filterInviteForRole(invite: InviteGroup, role: AccessRole | null): InviteGroup {
  if (canSeeDinner(role)) return invite;

  return {
    ...invite,
    guests: invite.guests.map((guest) => ({
      ...guest,
      dinnerInvited: false,
      dinnerAttending: false,
      dinnerCheckedIn: false,
    })),
  };
}

export function filterRsvpForRole(rsvp: RsvpResponse | null, _role: AccessRole | null): RsvpResponse | null {
  return rsvp;
}

export function filterInviteWithRsvpForRole(result: InviteWithRsvp, role: AccessRole | null): InviteWithRsvp {
  return {
    inviteGroup: filterInviteForRole(result.inviteGroup, role),
    rsvp: filterRsvpForRole(result.rsvp, role),
    ...(result.generalInvite ? { generalInvite: result.generalInvite } : {}),
    ...(result.invitePassword ? { invitePassword: result.invitePassword } : {}),
  };
}
