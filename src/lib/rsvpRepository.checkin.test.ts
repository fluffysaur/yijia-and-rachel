// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  getActiveCheckInEvent,
  listAdminInvites,
  getGuestCheckInState,
  setActiveCheckInEvent,
  setAdminGuestTable,
  submitGuestCheckIn,
  submitGuestRsvp,
} from "./rsvpRepository";
import { seedDemoInvite } from "./testing/seedDemoInvite";

describe("Check-in repository functions", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults active check-in event to ceremony and allows updating", async () => {
    expect(await getActiveCheckInEvent()).toBe("ceremony");

    await setActiveCheckInEvent("dinner");
    expect(await getActiveCheckInEvent()).toBe("dinner");

    await setActiveCheckInEvent("ceremony");
    expect(await getActiveCheckInEvent()).toBe("ceremony");
  });

  it("resolves check-in state for an un-RSVPed invite group by password", async () => {
    const group = await seedDemoInvite({
      groupName: "Smith Family",
      invitePassword: "smith-pass-123",
      guests: [
        { name: "Alice Smith", churchInvited: true, dinnerInvited: true },
        { name: "Bob Smith", churchInvited: true, dinnerInvited: false },
      ],
    });

    const state = await getGuestCheckInState({ invitePassword: "smith-pass-123" });
    expect(state.inviteGroup.id).toBe(group.id);
    expect(state.eventType).toBe("ceremony");

    const spacedState = await getGuestCheckInState({ invitePassword: "Smith Pass 123" });
    expect(spacedState.inviteGroup.id).toBe(group.id);

    const compactState = await getGuestCheckInState({ invitePassword: "smithpass123" });
    expect(compactState.inviteGroup.id).toBe(group.id);
    expect(state.hasRsvp).toBe(false);
    expect(state.attendees).toEqual([
      { guestId: group.guests[0].id, name: "Alice Smith", isPlusOne: false, checkedIn: false },
      { guestId: group.guests[1].id, name: "Bob Smith", isPlusOne: false, checkedIn: false },
    ]);
    expect(state.checkedInGuestIds).toEqual([]);
  });

  it("prioritizes confirmed RSVP attending guests and shows custom +1 name", async () => {
    const group = await seedDemoInvite({
      groupName: "Tan Family",
      invitePassword: "tan-pass-456",
      guests: [
        { name: "Charlie Tan", churchInvited: true, dinnerInvited: true },
        { name: "Plus One", isPlusOne: true, churchInvited: true, dinnerInvited: true },
      ],
    });

    const [charlie, plusOne] = group.guests;

    await submitGuestRsvp({
      inviteGroupId: group.id,
      responderName: "Charlie Tan",
      generalNotes: "",
      guests: [
        {
          guestId: charlie.id,
          customName: "",
          churchAttending: true,
          dinnerAttending: true,
          dinnerMeal: "Standard (Chinese Banquet)",
          dietaryPreference: "",
        },
        {
          guestId: plusOne.id,
          customName: "Diana Lim",
          churchAttending: false,
          dinnerAttending: true,
          dinnerMeal: "Halal",
          dietaryPreference: "",
        },
      ],
    });

    const ceremonyState = await getGuestCheckInState({ invitePassword: "tan-pass-456" });
    expect(ceremonyState.hasRsvp).toBe(true);
    expect(ceremonyState.attendees).toEqual([
      { guestId: charlie.id, name: "Charlie Tan", isPlusOne: false, checkedIn: false },
    ]);

    await setActiveCheckInEvent("dinner");
    const dinnerState = await getGuestCheckInState({ inviteGroupId: group.id });
    expect(dinnerState.eventType).toBe("dinner");
    expect(dinnerState.attendees).toEqual([
      { guestId: charlie.id, name: "Charlie Tan", isPlusOne: false, checkedIn: false },
      { guestId: plusOne.id, name: "Diana Lim", isPlusOne: true, checkedIn: false },
    ]);
  });

  it("submits and updates check-in attendees by guestId, allowing edits", async () => {
    const group = await seedDemoInvite({
      groupName: "Lee Family",
      invitePassword: "lee-pass-789",
      guests: [
        { name: "Eve Lee", churchInvited: true, dinnerInvited: false },
        { name: "Frank Lee", churchInvited: true, dinnerInvited: false },
      ],
    });
    const [eve, frank] = group.guests;

    await submitGuestCheckIn({
      inviteGroupId: group.id,
      eventType: "ceremony",
      checkedInGuestIds: [eve.id],
    });

    let state = await getGuestCheckInState({ invitePassword: "lee-pass-789" });
    expect(state.checkedInGuestIds).toEqual([eve.id]);
    expect(state.attendees).toEqual([
      { guestId: eve.id, name: "Eve Lee", isPlusOne: false, checkedIn: true },
      { guestId: frank.id, name: "Frank Lee", isPlusOne: false, checkedIn: false },
    ]);

    await submitGuestCheckIn({
      inviteGroupId: group.id,
      eventType: "ceremony",
      checkedInGuestIds: [eve.id, frank.id],
    });

    state = await getGuestCheckInState({ inviteGroupId: group.id });
    expect(state.checkedInGuestIds).toEqual([eve.id, frank.id]);

    await submitGuestCheckIn({
      inviteGroupId: group.id,
      eventType: "ceremony",
      checkedInGuestIds: [eve.id],
    });

    state = await getGuestCheckInState({ inviteGroupId: group.id });
    expect(state.checkedInGuestIds).toEqual([eve.id]);
  });

  it("reassigns a demo guest's dinner table, normalizing blanks and commas", async () => {
    const group = await seedDemoInvite({
      groupName: "Wong Family",
      invitePassword: "wong-pass-321",
      guests: [
        { name: "Gary Wong", churchInvited: true, dinnerInvited: true },
        { name: "Hana Wong", churchInvited: true, dinnerInvited: true },
      ],
    });
    const [gary, hana] = group.guests;
    const tableOf = async (guestId: string) =>
      (await listAdminInvites()).flatMap((row) => row.guests).find((guest) => guest.id === guestId)?.tableName;

    expect(await setAdminGuestTable(gary.id, " Table 6, near stage ")).toEqual({
      tableName: "Table 6 near stage",
      guestIds: [gary.id],
      notionPending: false,
    });
    expect(await tableOf(gary.id)).toBe("Table 6 near stage");
    expect(await tableOf(hana.id)).toBeNull();

    await setAdminGuestTable(gary.id, "   ");
    expect(await tableOf(gary.id)).toBeNull();
  });
});
