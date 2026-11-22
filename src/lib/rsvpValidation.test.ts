import { describe, expect, it } from "vitest";
import type { InviteGroup, InviteGuest, RsvpDraft } from "../types/rsvp";
import { isGuestReadOnly, normalizeDinnerMealOption, validateRsvpDraft } from "./rsvpValidation";

function guest(id: string, name: string, overrides: Partial<InviteGuest> = {}): InviteGuest {
  return {
    id,
    sortOrder: 0,
    name,
    isPlusOne: false,
    customName: null,
    churchInvited: true,
    dinnerInvited: false,
    churchAttending: false,
    dinnerAttending: false,
    dinnerMeal: "Standard (Chinese Banquet)",
    dietaryPreference: "",
    remarks: "",
    churchCheckedIn: false,
    dinnerCheckedIn: false,
    ...overrides,
  };
}

const inviteGroup: InviteGroup = {
  id: "invite-1",
  groupName: "Tan Family",
  guests: [
    guest("g-1", "Daniel Tan", { sortOrder: 0, dinnerInvited: true }),
    guest("g-2", "Plus One", { sortOrder: 1, isPlusOne: true, dinnerInvited: true }),
    guest("g-3", "Ethan Tan", { sortOrder: 2, dinnerInvited: false }),
  ],
};

const validDraft: RsvpDraft = {
  inviteGroupId: "invite-1",
  responderName: "Daniel Tan",
  generalNotes: "",
  guests: [
    {
      guestId: "g-1",
      customName: "",
      churchAttending: true,
      dinnerAttending: true,
      dinnerMeal: "Halal",
      dietaryPreference: "",
    },
    {
      guestId: "g-2",
      customName: "Jane Doe",
      churchAttending: true,
      dinnerAttending: true,
      dinnerMeal: "Standard (Chinese Banquet)",
      dietaryPreference: "No peanuts",
    },
    {
      guestId: "g-3",
      customName: "",
      churchAttending: false,
      dinnerAttending: false,
      dinnerMeal: "Standard (Chinese Banquet)",
      dietaryPreference: "",
    },
  ],
};

describe("validateRsvpDraft", () => {
  it("accepts a complete RSVP with a named +1 guest", () => {
    expect(validateRsvpDraft(inviteGroup, validDraft).valid).toBe(true);
  });

  it("requires a custom name when a +1 guest is marked attending", () => {
    const result = validateRsvpDraft(inviteGroup, {
      ...validDraft,
      guests: validDraft.guests.map((g) => (g.guestId === "g-2" ? { ...g, customName: "   " } : g)),
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Please enter a name for Plus One.");
  });

  it("allows blank custom name when a +1 guest is not attending", () => {
    const result = validateRsvpDraft(inviteGroup, {
      ...validDraft,
      guests: validDraft.guests.map((g) =>
        g.guestId === "g-2" ? { ...g, customName: "", churchAttending: false, dinnerAttending: false } : g,
      ),
    });

    expect(result.valid).toBe(true);
  });

  it("rejects dinner attendance for a guest not invited to dinner", () => {
    const result = validateRsvpDraft(inviteGroup, {
      ...validDraft,
      guests: validDraft.guests.map((g) => (g.guestId === "g-3" ? { ...g, dinnerAttending: true } : g)),
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Ethan Tan is not invited to the dinner banquet.");
  });
});

describe("isGuestReadOnly", () => {
  it("locks guest editing after submission", () => {
    expect(isGuestReadOnly(true)).toBe(true);
    expect(isGuestReadOnly(false)).toBe(false);
  });
});

describe("normalizeDinnerMealOption", () => {
  it("maps legacy Option 1 and Option 2 to Standard (Chinese Banquet)", () => {
    expect(normalizeDinnerMealOption("Option 1")).toBe("Standard (Chinese Banquet)");
    expect(normalizeDinnerMealOption("Option 2")).toBe("Standard (Chinese Banquet)");
  });

  it("preserves Halal and Vegetarian options", () => {
    expect(normalizeDinnerMealOption("Halal")).toBe("Halal");
    expect(normalizeDinnerMealOption("Vegetarian")).toBe("Vegetarian");
  });

  it("defaults unknown or null meal options to Standard (Chinese Banquet)", () => {
    expect(normalizeDinnerMealOption(null)).toBe("Standard (Chinese Banquet)");
    expect(normalizeDinnerMealOption(undefined)).toBe("Standard (Chinese Banquet)");
    expect(normalizeDinnerMealOption("unknown")).toBe("Standard (Chinese Banquet)");
  });
});
