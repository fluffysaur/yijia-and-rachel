// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  accessSessionStorageKey,
  clearAccessSession,
  eventsForSession,
  filterInviteForRole,
  filterRsvpForRole,
  isSessionActive,
  readAccessSession,
  saveAccessSession,
  sessionDurationForRole,
  type AccessRole,
  type AccessSession,
} from "./access";
import type { InviteGroup, RsvpResponse } from "../types/rsvp";
import type { EventDetails } from "../types/wedding";
import { demoDinnerEvent } from "../data/demo";

describe("access helpers", () => {
  it("expires sessions after their expiry time", () => {
    const session: AccessSession = { role: "full", expiresAt: 2000, token: "token" };

    expect(isSessionActive(session, 1999)).toBe(true);
    expect(isSessionActive(session, 2000)).toBe(false);
  });

  it("reads invite-bound sessions from storage", () => {
    const storage = new Map<string, string>();
    const fakeStorage = {
      get length() {
        return storage.size;
      },
      clear: () => storage.clear(),
      getItem: (key: string) => storage.get(key) ?? null,
      key: (index: number) => Array.from(storage.keys())[index] ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    } satisfies Storage;

    fakeStorage.setItem(
      accessSessionStorageKey,
      JSON.stringify({ role: "lunch", expiresAt: Date.now() + 2000, token: "token", inviteGroupId: "invite-1" }),
    );

    expect(readAccessSession(fakeStorage)).toMatchObject({
      role: "lunch",
      inviteGroupId: "invite-1",
    });
  });

  it("drops guest sessions that are not bound to an invite", () => {
    localStorage.clear();
    saveAccessSession({ role: "full", expiresAt: Date.now() + 60_000, token: "shared-token" });
    expect(readAccessSession()).toBeNull();

    // Unless they opened a general link and have not replied yet.
    saveAccessSession({ role: "full", expiresAt: Date.now() + 60_000, token: "link-token", generalInviteId: "link-1" });
    expect(readAccessSession()).toMatchObject({ inviteGroupId: null, generalInviteId: "link-1" });

    saveAccessSession({ role: "admin", expiresAt: Date.now() + 60_000, token: "admin-token" });
    expect(readAccessSession()).toMatchObject({ role: "admin", token: "admin-token" });
    clearAccessSession();
  });

  it("keeps sessions saved by an earlier version signed in, ignoring the dinner details they carried", () => {
    localStorage.clear();
    const base = { expiresAt: Date.now() + 60_000, token: "token", inviteGroupId: "invite-1" };

    // Earlier versions stored the dinner event inside the session and signed dinner roles out without it.
    for (const role of ["full", "admin", "lunch"] as const) {
      localStorage.setItem(accessSessionStorageKey, JSON.stringify({ ...base, role, dinnerEvent: demoDinnerEvent }));
      const session = readAccessSession();
      expect(session).toMatchObject({ role, token: "token" });
      expect(session).not.toHaveProperty("dinnerEvent");
    }

    saveAccessSession({ ...base, role: "full" });
    expect(readAccessSession()).toMatchObject({ role: "full" });
    saveAccessSession({ role: "admin", expiresAt: base.expiresAt, token: "admin-token" });
    expect(readAccessSession()).toMatchObject({ role: "admin" });
    clearAccessSession();
  });

  it("uses a long guest session and a shorter admin session", () => {
    expect(sessionDurationForRole("lunch")).toBe(7 * 24 * 60 * 60 * 1000);
    expect(sessionDurationForRole("full")).toBe(7 * 24 * 60 * 60 * 1000);
    expect(sessionDurationForRole("admin")).toBe(8 * 60 * 60 * 1000);
  });

  it("persists sessions in localStorage by default", () => {
    localStorage.clear();
    saveAccessSession({ role: "lunch", expiresAt: Date.now() + 60_000, token: "token", inviteGroupId: "invite-1" });

    expect(localStorage.getItem(accessSessionStorageKey)).not.toBeNull();
    expect(readAccessSession()).toMatchObject({ role: "lunch", token: "token" });

    clearAccessSession();
    expect(readAccessSession()).toBeNull();
  });

  it("shows the dinner event only to dinner-level roles when the content carries it", () => {
    const ceremony = { id: "ceremony", title: "Church" } as EventDetails;
    const dinner = { id: "dinner", title: "Dinner" } as EventDetails;
    const ids = (content: { dinner: EventDetails | null }, role: AccessRole | null) =>
      eventsForSession({ ceremony, ...content }, role).map((event) => event.id);

    expect(ids({ dinner }, null)).toEqual(["ceremony"]);
    expect(ids({ dinner }, "lunch")).toEqual(["ceremony"]);
    expect(ids({ dinner: null }, "full")).toEqual(["ceremony"]);
    expect(ids({ dinner }, "full")).toEqual(["ceremony", "dinner"]);
    expect(ids({ dinner }, "admin")).toEqual(["ceremony", "dinner"]);
  });

  it("removes dinner invitation and attendance flags for lunch access", () => {
    const invite: InviteGroup = {
      id: "invite-1",
      groupName: "Tan",
      guests: [
        {
          id: "g-1",
          sortOrder: 0,
          name: "A",
          isPlusOne: false,
          customName: null,
          churchInvited: true,
          dinnerInvited: true,
          churchAttending: true,
          dinnerAttending: true,
          dinnerMeal: "Standard (Chinese Banquet)",
          dietaryPreference: "",
          remarks: "",
          churchCheckedIn: false,
          dinnerCheckedIn: false,
        },
      ],
    };
    const rsvp: RsvpResponse = {
      id: "rsvp-1",
      inviteGroupId: "invite-1",
      responderName: "A",
      generalNotes: "",
      lockedForGuestEdit: true,
      submittedAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    const filteredInvite = filterInviteForRole(invite, "lunch");
    expect(filteredInvite.guests[0].dinnerInvited).toBe(false);
    expect(filteredInvite.guests[0].dinnerAttending).toBe(false);
    expect(filterRsvpForRole(rsvp, "lunch")).toEqual(rsvp);
  });
});
