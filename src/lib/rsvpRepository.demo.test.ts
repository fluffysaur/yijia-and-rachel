// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { defaultInviteMessageTemplates } from "./inviteMessage";
import { formatInviteNameSlug, normalizeInvitePassword } from "./invitePassword";
import {
  createAdminInvite,
  createDemoSessionForPassword,
  deleteAdminInvite,
  getAdminSummary,
  getInviteMessageTemplates,
  getRsvpSettings,
  listAdminInvites,
  regenerateInvitePasswords,
  submitGuestRsvp,
  suggestGuestNameFix,
  updateAdminInviteStatus,
  updateAdminInviteGroup,
  updateInviteMessageTemplates,
  updateRsvpSettings,
} from "./rsvpRepository";
import { seedDemoInvite } from "./testing/seedDemoInvite";

describe("demo RSVP repository", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("seeds demo invites with a category and a manual order within it", async () => {
    const invites = await listAdminInvites();
    const categories = [...new Set(invites.map((invite) => invite.category))];
    expect(categories).toEqual(["Family", "Friends"]);
    for (const category of categories) {
      const orders = invites
        .filter((invite) => invite.category === category)
        .map((invite) => invite.sortOrder)
        .sort((a, b) => Number(a) - Number(b));
      expect(orders).toEqual(orders.map((_, index) => index));
    }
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

    expect(createDemoSessionForPassword("lunch-only-pass")).toMatchObject({ role: "lunch" });
    expect(createDemoSessionForPassword("dinner-too-pass")).toMatchObject({ role: "full" });
    expect(createDemoSessionForPassword("admin")).toMatchObject({ role: "admin" });
    expect(createDemoSessionForPassword("admin")).not.toHaveProperty("dinnerEvent");
  });

  it("loads seeded invite rows and admin summary in demo mode", async () => {
    const rows = await listAdminInvites();
    const summary = await getAdminSummary();

    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].invitePassword).toBe("ah-gong-lim-oak");
    expect(summary.totalInviteGroups).toBe(rows.length);
    expect(summary.repliedGroups).toBeLessThan(summary.totalInviteGroups);
  });

  it("refuses manual demo passwords that match another invite ignoring case, spaces, and hyphens", async () => {
    const first = await seedDemoInvite({
      groupName: "Marcus Lee",
      invitePassword: ["marcus", "lee", "maple"].join("-"),
      guests: [{ name: "Marcus Lee", churchInvited: true, dinnerInvited: false }],
    });
    const second = await seedDemoInvite({
      groupName: "Daniel Tan",
      invitePassword: ["daniel", "tan", "oak"].join("-"),
      guests: [{ name: "Daniel Tan", churchInvited: true, dinnerInvited: false }],
    });

    await expect(
      updateAdminInviteGroup({
        id: second.id,
        invitePassword: "Marcus Lee Maple",
        guests: [],
        notes: "",
      }),
    ).rejects.toThrow(/unique/i);

    await expect(
      updateAdminInviteGroup({
        id: second.id,
        invitePassword: "marcusleemaple",
        guests: [],
        notes: "",
      }),
    ).rejects.toThrow(/unique/i);

    await expect(
      updateAdminInviteGroup({
        id: first.id,
        invitePassword: "Marcus Lee Maple",
        guests: [],
        notes: "",
      }),
    ).resolves.toMatchObject({ invitePassword: "Marcus Lee Maple" });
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

  it("only signs in with the admin password (exact) or an invite password (ignoring case, spaces, hyphens)", () => {
    expect(createDemoSessionForPassword("dinner")).toBeNull();
    expect(createDemoSessionForPassword("church")).toBeNull();
    expect(createDemoSessionForPassword("ADMIN")).toBeNull();
    expect(createDemoSessionForPassword("a d m i n")).toBeNull();
    expect(createDemoSessionForPassword("daniel-tan-maple")).toMatchObject({
      role: "full",
      inviteGroupId: "demo-family-tan",
    });
    expect(createDemoSessionForPassword("Daniel Tan Maple")).toMatchObject({
      role: "full",
      inviteGroupId: "demo-family-tan",
    });
    expect(createDemoSessionForPassword("danieltanmaple")).toMatchObject({
      role: "full",
      inviteGroupId: "demo-family-tan",
    });
  });

  it("regenerates every invite password to <name>-<number> and keeps same-name invites distinct", async () => {
    await seedDemoInvite({
      groupName: "Marcus Lee",
      invitePassword: "legacy-pass-1",
      guests: [{ name: "Marcus Lee", churchInvited: true, dinnerInvited: false }],
    });
    const before = await listAdminInvites();
    const { updated } = await regenerateInvitePasswords();
    const after = await listAdminInvites();

    expect(updated).toBe(before.length);
    const passwords = after.map((row) => row.invitePassword ?? "");
    expect(new Set(passwords.map(normalizeInvitePassword)).size).toBe(passwords.length);
    for (const row of after) {
      const mainGuest = row.guests.find((guest) => !guest.isPlusOne)?.name || row.groupName;
      const slug = formatInviteNameSlug(mainGuest);
      const pw = row.invitePassword ?? "";
      expect(pw).toMatch(new RegExp(`^${slug}-\\d{4}$`));
    }
    const marcusPasswords = after
      .filter((row) => row.groupName === "Marcus Lee")
      .map((row) => row.invitePassword);
    expect(marcusPasswords).toHaveLength(2);
    expect(marcusPasswords[0]).not.toBe(marcusPasswords[1]);
    expect(createDemoSessionForPassword("legacy-pass-1")).toBeNull();
    for (const row of after) {
      const prev = before.find((item) => item.id === row.id);
      if (prev && prev.invitePassword && prev.invitePassword !== row.invitePassword) {
        expect(createDemoSessionForPassword(prev.invitePassword)).toBeNull();
      }
    }
    expect(createDemoSessionForPassword(after[0].invitePassword ?? "")).toMatchObject({ inviteGroupId: after[0].id });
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

  it("creates an invite in a category at a position and removes it again", async () => {
    const before = await listAdminInvites();
    const familyBefore = before.filter((invite) => invite.category === "Family").length;
    const created = await createAdminInvite({ groupName: "New Person", category: "Family", position: 0 });
    expect(created).toMatchObject({ groupName: "New Person", category: "Family", sortOrder: 0 });
    expect(created.invitePassword).toBeTruthy();
    expect(created.guests[0]).toMatchObject({ churchInvited: true, dinnerInvited: false });

    const after = await listAdminInvites();
    const family = after.filter((invite) => invite.category === "Family").sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder));
    expect(family).toHaveLength(familyBefore + 1);
    expect(family[0].id).toBe(created.id);

    await deleteAdminInvite(created.id);
    expect((await listAdminInvites()).some((invite) => invite.id === created.id)).toBe(false);
  });

  it("stores an empty category as none and moves an invite between categories", async () => {
    const created = await createAdminInvite({ groupName: "Loose End", category: "  " });
    expect(created.category).toBeNull();

    const moved = await updateAdminInviteGroup({
      id: created.id,
      invitePassword: created.invitePassword ?? "",
      notes: "",
      guests: [],
      category: "Friends",
      position: 0,
    });
    expect(moved).toMatchObject({ category: "Friends", sortOrder: 0 });
  });

  it("changes who is invited and adds a +1 and a child to an invite", async () => {
    const [invite] = await listAdminInvites();
    const main = invite.guests[0];
    const saved = await updateAdminInviteGroup({
      id: invite.id,
      invitePassword: invite.invitePassword ?? "",
      notes: "",
      guests: [
        {
          id: main.id,
          customName: main.customName,
          churchAttending: true,
          dinnerAttending: true,
          dinnerMeal: main.dinnerMeal,
          dietaryPreference: "",
          remarks: "",
          churchCheckedIn: false,
          dinnerCheckedIn: false,
          churchInvited: true,
          dinnerInvited: false,
        },
      ],
      addGuests: [
        { slotType: "plus_one", churchInvited: true, dinnerInvited: false },
        { slotType: "child", churchInvited: true, dinnerInvited: true },
      ],
    });
    expect(saved.guests[0]).toMatchObject({ dinnerInvited: false, dinnerAttending: false });
    const added = saved.guests.slice(-2);
    expect(added.map((guest) => guest.slotType)).toEqual(["plus_one", "child"]);
    expect(added.every((guest) => guest.isPlusOne)).toBe(true);
  });

  it("removes a +1 or child slot but never a main guest", async () => {
    const [invite] = await listAdminInvites();
    const slot = invite.guests.find((guest) => guest.isPlusOne);
    const main = invite.guests.find((guest) => !guest.isPlusOne);
    expect(slot && main).toBeTruthy();
    const saved = await updateAdminInviteGroup({
      id: invite.id,
      invitePassword: invite.invitePassword ?? "",
      notes: "",
      guests: [],
      removeGuestIds: [slot!.id, main!.id],
    });
    expect(saved.guests.some((guest) => guest.id === slot!.id)).toBe(false);
    expect(saved.guests.some((guest) => guest.id === main!.id)).toBe(true);
  });

  describe("name fix suggestions", () => {
    const fixed = async () => {
      const invites = await listAdminInvites();
      const invite = invites.find((item) => item.guests.some((guest) => guest.suggestedName));
      return { invites, invite: invite!, guest: invite!.guests.find((guest) => guest.suggestedName)! };
    };

    it("seeds one pending fix and counts it in the summary", async () => {
      const { invites } = await fixed();
      expect(invites.flatMap((invite) => invite.guests).filter((guest) => guest.suggestedName)).toHaveLength(1);
      expect((await getAdminSummary()).nameFixes).toBe(1);
    });

    it("saves a suggestion beside the name, replacing the old one, with the same messages as the server", async () => {
      const { invite, guest } = await fixed();
      await expect(suggestGuestNameFix(invite.id, guest.id, "  ")).rejects.toThrow("Type the name as it should read.");
      await expect(suggestGuestNameFix(invite.id, guest.id, guest.name.toUpperCase())).rejects.toThrow(
        "That's how we have it already.",
      );
      await suggestGuestNameFix(invite.id, guest.id, "A Newer Spelling");
      const after = (await listAdminInvites()).find((item) => item.id === invite.id)!;
      expect(after.guests.find((item) => item.id === guest.id)).toMatchObject({
        name: guest.name,
        suggestedName: "A Newer Spelling",
      });
    });

    it("never suggests for +1 slots or another invite's guest", async () => {
      const { invite, invites } = await fixed();
      const slot = invites.flatMap((item) => item.guests).find((item) => item.isPlusOne)!;
      await expect(suggestGuestNameFix(invite.id, slot.id, "Someone")).rejects.toThrow();
    });

    it("accept renames the guest, clears the tag and flags Notion; dismiss only clears the tag", async () => {
      const { invite, guest } = await fixed();
      const base = { id: invite.id, invitePassword: invite.invitePassword ?? "", notes: "", guests: [] };

      const dismissed = await updateAdminInviteGroup({ ...base, dismissNameFixGuestIds: [guest.id] });
      expect(dismissed.guests.find((item) => item.id === guest.id)).toMatchObject({ name: guest.name, suggestedName: null });
      expect((await listAdminInvites()).find((item) => item.id === invite.id)?.notionSyncPending).toBeFalsy();

      await suggestGuestNameFix(invite.id, guest.id, "Marcus Lee Jun Hao");
      const accepted = await updateAdminInviteGroup({
        ...base,
        acceptNameFixes: [{ guestId: guest.id, name: " Marcus  Lee Jun Hao " }],
      });
      expect(accepted.guests.find((item) => item.id === guest.id)).toMatchObject({
        name: "Marcus Lee Jun Hao",
        suggestedName: null,
      });
      expect(accepted.groupName).toBe("Marcus Lee Jun Hao");
      expect(accepted.notionSyncPending).toBe(true);
      expect((await getAdminSummary()).nameFixes).toBe(0);
    });
  });
});
