import { beforeEach, describe, expect, it } from "vitest";
import { defaultInviteMessageTemplates } from "./inviteMessage";
import { invitePasswordWords } from "./invitePassword";
import {
  createDemoSessionForPassword,
  getAdminSummary,
  getInviteMessageTemplates,
  getRsvpSettings,
  listAdminInvites,
  regenerateInvitePasswords,
  submitGuestRsvp,
  updateAdminInviteStatus,
  updateAdminInviteGroup,
  updateInviteMessageTemplates,
  updateRsvpSettings,
} from "./rsvpRepository";
import { seedDemoInvite } from "./testing/seedDemoInvite";
import { demoDinnerEvent } from "../data/demo";

describe("demo RSVP repository", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("gives demo dinner details only to dinner invitees and admins", async () => {
    await seedDemoInvite({
      groupName: "Lunch Only",
      invitePassword: "lunch-only-pass",
      guests: [{ name: "Lunch One", churchInvited: true, dinnerInvited: false }],
    });
    await seedDemoInvite({
      groupName: "Dinner Too",
      invitePassword: "dinner-too-pass",
      guests: [{ name: "Dinner One", churchInvited: true, dinnerInvited: true }],
    });

    expect(createDemoSessionForPassword("lunch-only-pass")).toMatchObject({ role: "lunch", dinnerEvent: null });
    expect(createDemoSessionForPassword("dinner-too-pass")).toMatchObject({ role: "full", dinnerEvent: demoDinnerEvent });
    expect(createDemoSessionForPassword("admin")).toMatchObject({ role: "admin", dinnerEvent: demoDinnerEvent });
  });

  it("loads seeded invite rows and admin summary in demo mode", async () => {
    const rows = await listAdminInvites();
    const summary = await getAdminSummary();

    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].invitePassword).toMatch(/^demo-/);
    expect(summary.totalInviteGroups).toBe(rows.length);
    expect(summary.repliedGroups).toBeLessThan(summary.totalInviteGroups);
  });

  it("saves admin edits without changing the guest list", async () => {
    const created = await seedDemoInvite({
      groupName: "Local Test Group",
      invitePassword: "local-test-pass",
      guests: [
        { name: "Local One", churchInvited: true, dinnerInvited: true },
        { name: "Plus One", isPlusOne: true, churchInvited: true, dinnerInvited: false },
      ],
    });

    expect((await listAdminInvites()).find((row) => row.id === created.id)).toEqual(
      expect.objectContaining({ id: created.id, invitePassword: "local-test-pass" }),
    );
    expect(createDemoSessionForPassword("local-test-pass")).toMatchObject({
      role: "full",
      inviteGroupId: created.id,
    });

    await updateAdminInviteGroup({
      id: created.id,
      invitePassword: "renamed-pass",
      guests: [{ ...created.guests[1], customName: "Local Two", remarks: "Window seat" }],
      notes: "Updated locally",
    });

    const edited = (await listAdminInvites()).find((row) => row.id === created.id);
    expect(edited).toMatchObject({ groupName: "Local Test Group", notes: "Updated locally" });
    expect(edited?.guests.map((guest) => [guest.name, guest.customName, guest.remarks])).toEqual([
      ["Local One", null, ""],
      ["Plus One", "Local Two", "Window seat"],
    ]);
    expect(createDemoSessionForPassword("local-test-pass")).toBeNull();
    expect(createDemoSessionForPassword("renamed-pass")).toMatchObject({
      role: "full",
      inviteGroupId: created.id,
    });
  });

  it("persists custom +1 name on guest RSVP submission and allows edits before deadline", async () => {
    const created = await seedDemoInvite({
      groupName: "Editable RSVP Group",
      invitePassword: "editable-pass",
      guests: [
        { name: "Editable One", churchInvited: true, dinnerInvited: true },
        { name: "Plus One", isPlusOne: true, churchInvited: true, dinnerInvited: true },
      ],
    });
    await updateRsvpSettings({ rsvpDeadline: new Date(Date.now() + 60_000).toISOString() });

    const [host, plusOne] = created.guests;
    const submitted = await submitGuestRsvp({
      inviteGroupId: created.id,
      responderName: "Editable One",
      generalNotes: "Original note",
      guests: [
        {
          guestId: host.id,
          customName: "",
          churchAttending: true,
          dinnerAttending: true,
          dinnerMeal: "Standard (Chinese Banquet)",
          dietaryPreference: "",
        },
        {
          guestId: plusOne.id,
          customName: "Alex Partner",
          churchAttending: true,
          dinnerAttending: true,
          dinnerMeal: "Vegetarian",
          dietaryPreference: "No nuts",
        },
      ],
    });

    const savedPlusOne = submitted.inviteGroup.guests.find((g) => g.id === plusOne.id);
    expect(savedPlusOne?.customName).toBe("Alex Partner");
    expect(savedPlusOne?.dinnerMeal).toBe("Vegetarian");

    const edited = await submitGuestRsvp({
      inviteGroupId: created.id,
      responderName: "Editable One",
      generalNotes: "Updated note",
      guests: [
        {
          guestId: host.id,
          customName: "",
          churchAttending: false,
          dinnerAttending: false,
          dinnerMeal: "Standard (Chinese Banquet)",
          dietaryPreference: "",
        },
        {
          guestId: plusOne.id,
          customName: "",
          churchAttending: false,
          dinnerAttending: false,
          dinnerMeal: "Standard (Chinese Banquet)",
          dietaryPreference: "",
        },
      ],
    });

    expect(edited.rsvp?.id).toBe(submitted.rsvp?.id);
    expect(edited.rsvp?.submittedAt).toBe(submitted.rsvp?.submittedAt);
    expect(edited.rsvp?.generalNotes).toBe("Updated note");
    expect(edited.inviteGroup.guests.every((g) => !g.churchAttending && !g.dinnerAttending)).toBe(true);
  });

  it("blocks demo guest RSVP writes after the deadline", async () => {
    const created = await seedDemoInvite({
      groupName: "Closed RSVP Group",
      invitePassword: "closed-pass",
      guests: [{ name: "Closed One", churchInvited: true, dinnerInvited: false }],
    });
    await updateRsvpSettings({ rsvpDeadline: new Date(Date.now() - 60_000).toISOString() });

    await expect(
      submitGuestRsvp({
        inviteGroupId: created.id,
        responderName: "Closed One",
        generalNotes: "",
        guests: [
          {
            guestId: created.guests[0].id,
            customName: "",
            churchAttending: true,
            dinnerAttending: false,
            dinnerMeal: "Standard (Chinese Banquet)",
            dietaryPreference: "",
          },
        ],
      }),
    ).rejects.toThrow("The RSVP deadline has passed.");
  });

  it("only signs in with the admin password or an invite password", () => {
    expect(createDemoSessionForPassword("dinner")).toBeNull();
    expect(createDemoSessionForPassword("church")).toBeNull();
    expect(createDemoSessionForPassword("demo-family-tan")).toMatchObject({
      role: "full",
      inviteGroupId: "demo-family-tan",
    });
  });

  it("regenerates every invite password to a distinct strong password", async () => {
    const before = await listAdminInvites();
    const { updated } = await regenerateInvitePasswords();
    const after = await listAdminInvites();

    expect(updated).toBe(before.length);
    const passwords = after.map((row) => row.invitePassword ?? "");
    expect(new Set(passwords).size).toBe(passwords.length);
    for (const password of passwords) {
      const parts = password.split("-");
      expect(parts).toHaveLength(4);
      expect(parts.slice(0, 3).every((word) => (invitePasswordWords as readonly string[]).includes(word))).toBe(true);
      expect(parts[3]).toMatch(/^[1-9]\d{3}$/);
    }
    expect(createDemoSessionForPassword(before[0].invitePassword ?? "")).toBeNull();
    expect(createDemoSessionForPassword(passwords[0])).toMatchObject({ inviteGroupId: after[0].id });
  });

  it("persists demo deadline, templates, and invited status", async () => {

    expect(await getRsvpSettings()).toEqual({ rsvpDeadline: null });
    const deadline = new Date(Date.now() + 60_000).toISOString();
    await updateRsvpSettings({ rsvpDeadline: deadline });
    expect(await getRsvpSettings()).toEqual({ rsvpDeadline: deadline });

    await updateInviteMessageTemplates({
      lunchTemplate: "Lunch invite for {groupName}",
      dinnerTemplate: "Dinner invite for {groupName}",
    });
    expect(await getInviteMessageTemplates()).toEqual({
      lunchTemplate: "Lunch invite for {groupName}",
      dinnerTemplate: "Dinner invite for {groupName}",
    });
    localStorage.setItem(
      "wedding-demo-invite-message-templates",
      JSON.stringify({ lunchTemplate: "  ", dinnerTemplate: "D", saveTheDateTemplate: "old" }),
    );
    expect(await getInviteMessageTemplates()).toEqual({
      lunchTemplate: defaultInviteMessageTemplates.lunchTemplate,
      dinnerTemplate: "D",
    });

    const created = await seedDemoInvite({
      groupName: "Invited Local Group",
      invitePassword: "invited-local-pass",
      guests: [{ name: "Invited One", churchInvited: true, dinnerInvited: false }],
    });
    const invitedAt = new Date("2026-06-11T10:00:00.000Z").toISOString();
    await updateAdminInviteStatus(created.id, invitedAt);
    expect(await listAdminInvites()).toContainEqual(expect.objectContaining({ id: created.id, invitedAt }));
    await updateAdminInviteStatus(created.id, null);
    expect(await listAdminInvites()).toContainEqual(expect.objectContaining({ id: created.id, invitedAt: null }));
  });
});
