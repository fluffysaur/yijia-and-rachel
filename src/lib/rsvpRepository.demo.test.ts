import { beforeEach, describe, expect, it } from "vitest";
import {
  createAdminInviteGroup,
  createDemoSessionForPassword,
  deleteAdminInviteGroup,
  getAdminSummary,
  getGuestPasswords,
  getInviteMessageTemplates,
  getRsvpSettings,
  listAdminInvites,
  searchInviteGroups,
  submitGuestRsvp,
  updateAdminInviteStatus,
  updateAdminInviteGroup,
  updateGuestPasswords,
  updateInviteMessageTemplates,
  updateRsvpSettings,
} from "./rsvpRepository";

describe("demo RSVP repository", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("loads seeded invite rows and admin summary in demo mode", async () => {
    const rows = await listAdminInvites();
    const summary = await getAdminSummary();

    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].invitePassword).toMatch(/^demo-/);
    expect(summary.totalInviteGroups).toBe(rows.length);
    expect(summary.pendingResponses).toBeGreaterThan(0);
  });

  it("persists local invite create, update, search, and delete with +1 slots", async () => {
    const created = await createAdminInviteGroup({
      groupName: "Local Test Group",
      invitePassword: "local-test-pass",
      guests: [
        { name: "Local One", churchInvited: true, dinnerInvited: true },
        { name: "Plus One", isPlusOne: true, churchInvited: true, dinnerInvited: false },
      ],
      notes: "Created locally",
    });

    expect(await searchInviteGroups("local test")).toEqual([
      expect.objectContaining({ id: created.id, invitePassword: "local-test-pass" }),
    ]);
    expect(createDemoSessionForPassword("local-test-pass")).toMatchObject({
      role: "full",
      inviteGroupId: created.id,
    });

    await updateAdminInviteGroup({
      id: created.id,
      groupName: "Renamed Local Group",
      invitePassword: "renamed-pass",
      guests: [{ ...created.guests[0], dinnerInvited: false }],
      notes: "Updated locally",
    });

    const renamed = await searchInviteGroups("renamed");
    expect(renamed).toHaveLength(1);
    expect(renamed[0].groupName).toBe("Renamed Local Group");
    expect(renamed[0].guests.some((g) => g.dinnerInvited)).toBe(false);
    expect(createDemoSessionForPassword("renamed-pass")).toMatchObject({
      role: "lunch",
      inviteGroupId: created.id,
    });

    await deleteAdminInviteGroup(created.id);
    expect(await searchInviteGroups("renamed")).toEqual([]);
  });

  it("persists custom +1 name on guest RSVP submission and allows edits before deadline", async () => {
    const created = await createAdminInviteGroup({
      groupName: "Editable RSVP Group",
      invitePassword: "editable-pass",
      guests: [
        { name: "Editable One", churchInvited: true, dinnerInvited: true },
        { name: "Plus One", isPlusOne: true, churchInvited: true, dinnerInvited: true },
      ],
      notes: "",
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
    const created = await createAdminInviteGroup({
      groupName: "Closed RSVP Group",
      invitePassword: "closed-pass",
      guests: [{ name: "Closed One", churchInvited: true, dinnerInvited: false }],
      notes: "",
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

  it("persists demo guest passwords, deadline, templates, and invited status", async () => {
    expect(await getGuestPasswords()).toEqual({ lunchPassword: "church", fullPassword: "dinner" });
    await updateGuestPasswords({ lunchPassword: "lunch-local", fullPassword: "full-local" });
    expect(await getGuestPasswords()).toEqual({ lunchPassword: "lunch-local", fullPassword: "full-local" });

    expect(await getRsvpSettings()).toEqual({ rsvpDeadline: null });
    const deadline = new Date(Date.now() + 60_000).toISOString();
    await updateRsvpSettings({ rsvpDeadline: deadline });
    expect(await getRsvpSettings()).toEqual({ rsvpDeadline: deadline });

    await updateInviteMessageTemplates({
      lunchTemplate: "Lunch invite for {groupName}",
      dinnerTemplate: "Dinner invite for {groupName}",
      saveTheDateTemplate: "Save the date for {groupName}: {saveTheDateUrl}",
      saveTheDateUrl: "https://savethedate.link",
    });
    expect(await getInviteMessageTemplates()).toMatchObject({
      lunchTemplate: "Lunch invite for {groupName}",
      saveTheDateUrl: "https://savethedate.link",
    });

    const created = await createAdminInviteGroup({
      groupName: "Invited Local Group",
      invitePassword: "invited-local-pass",
      guests: [{ name: "Invited One", churchInvited: true, dinnerInvited: false }],
      notes: "",
    });
    const invitedAt = new Date("2026-06-11T10:00:00.000Z").toISOString();
    await updateAdminInviteStatus(created.id, invitedAt);
    expect(await listAdminInvites()).toContainEqual(expect.objectContaining({ id: created.id, invitedAt }));
    await updateAdminInviteStatus(created.id, null);
    expect(await listAdminInvites()).toContainEqual(expect.objectContaining({ id: created.id, invitedAt: null }));
  });
});
