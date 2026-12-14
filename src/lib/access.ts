import type { InviteGroup, InviteWithRsvp, RsvpResponse } from "../types/rsvp";
import type { EventDetails } from "../types/wedding";

export type AccessRole = "lunch" | "full" | "admin";

export type AccessSession = {
  role: AccessRole;
  expiresAt: number;
  token: string;
  inviteGroupId?: string | null;
  // Sent by login only to dinner invitees and admins, so it never ships in the bundle.
  dinnerEvent?: EventDetails | null;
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

const eventTextFields = [
  "label",
  "title",
  "date",
  "startTime",
  "endTime",
  "venueName",
  "address",
  "attire",
  "description",
  "mapUrl",
  "mapEmbedUrl",
] as const;

export function isDinnerEvent(value: unknown): value is EventDetails {
  if (!value || typeof value !== "object") return false;
  const event = value as Record<string, unknown>;
  return (
    event.id === "dinner" &&
    eventTextFields.every((field) => typeof event[field] === "string") &&
    (event.rsvpNote === undefined || typeof event.rsvpNote === "string")
  );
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
      dinnerEvent: isDinnerEvent(parsed.dinnerEvent) ? parsed.dinnerEvent : null,
    };
    // Guest sessions from the retired shared passwords have no invite and cannot RSVP.
    if (session.role !== "admin" && !session.inviteGroupId) return null;
    // Sessions saved before dinner details came from login sign in again to fetch them.
    if (canSeeDinner(session.role) && !session.dinnerEvent) return null;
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

export function eventsForSession(ceremony: EventDetails, session: AccessSession | null): EventDetails[] {
  return canSeeDinner(session?.role ?? null) && session?.dinnerEvent ? [ceremony, session.dinnerEvent] : [ceremony];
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
  };
}
