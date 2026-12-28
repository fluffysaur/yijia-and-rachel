import type { InviteGroup, InviteGuest, RsvpDraft, RsvpResponse } from "../../types/rsvp";

// Invites and the exact drafts the form must send for them. The drafts were recorded from the
// single-page form that came before the step-by-step one, so the saved data cannot drift.

const standard = "Standard (Chinese Banquet)" as const;

function guest(id: string, name: string, overrides: Partial<InviteGuest> = {}): InviteGuest {
    return {
        id,
        sortOrder: 0,
        name,
        isPlusOne: false,
        slotType: "guest",
        customName: null,
        churchInvited: true,
        dinnerInvited: true,
        churchAttending: false,
        dinnerAttending: false,
        dinnerMeal: standard,
        dietaryPreference: "",
        remarks: "",
        churchCheckedIn: false,
        dinnerCheckedIn: false,
        ...overrides,
    };
}

const plusOne = { isPlusOne: true, slotType: "plus_one" } as const;
const child = { isPlusOne: true, slotType: "child" } as const;

export const soloInvite: InviteGroup = {
    id: "invite-solo",
    groupName: "Jordan Demo",
    guests: [guest("s-1", "Jordan Demo")],
};

export const familyInvite: InviteGroup = {
    id: "invite-family",
    groupName: "Casey Demo",
    guests: [
        guest("f-1", "Casey Demo"),
        guest("f-2", "Plus One", plusOne),
        guest("f-3", "Child", child),
        guest("f-4", "Child", child),
    ],
};

export const savedFamilyInvite: InviteGroup = {
    id: "invite-saved",
    groupName: "Casey Demo",
    guests: [
        guest("f-1", "Casey Demo", { churchAttending: true, dinnerAttending: true, dietaryPreference: "Halal; no beef", dinnerMeal: "Halal" }),
        guest("f-2", "Plus One", { ...plusOne, customName: "Riley Demo" }),
        guest("f-3", "Child", { ...child, customName: "Millie Demo", dinnerAttending: true, dinnerMeal: "Vegetarian", dietaryPreference: "Vegetarian" }),
    ],
};

export const savedRsvp: RsvpResponse = {
    id: "rsvp-saved",
    inviteGroupId: "invite-saved",
    responderName: "Riley Demo",
    generalNotes: "Arriving late",
    lockedForGuestEdit: false,
    submittedAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
};

const row = (guestId: string, overrides: Partial<RsvpDraft["guests"][number]> = {}) => ({
    guestId,
    customName: "",
    churchAttending: false,
    dinnerAttending: false,
    dinnerMeal: standard,
    dietaryPreference: "",
    ...overrides,
});

/** Accept, Halal meal, the Vegan chip plus "no shellfish", a remark. */
export const soloDraft: RsvpDraft = {
    inviteGroupId: "invite-solo",
    responderName: "Jordan Demo",
    generalNotes: "See you there",
    guests: [row("s-1", { churchAttending: true, dinnerAttending: true, dinnerMeal: "Halal", dietaryPreference: "Vegan; no shellfish" })],
};

/** Main guest skips dinner, the +1 is named then declined, the first child comes, the second does not. */
export const familyDraft: RsvpDraft = {
    inviteGroupId: "invite-family",
    responderName: "Casey Demo",
    generalNotes: "",
    guests: [
        row("f-1", { churchAttending: true }),
        row("f-2", { customName: "Riley Demo" }),
        row("f-3", { customName: "Millie Demo", churchAttending: true, dinnerAttending: true }),
        row("f-4"),
    ],
};

/** A saved reply sent again without changes. */
export const savedDraft: RsvpDraft = {
    inviteGroupId: "invite-saved",
    responderName: "Riley Demo",
    generalNotes: "Arriving late",
    guests: [
        row("f-1", { churchAttending: true, dinnerAttending: true, dinnerMeal: "Halal", dietaryPreference: "Halal; no beef" }),
        row("f-2", { customName: "Riley Demo" }),
        row("f-3", { customName: "Millie Demo", dinnerAttending: true, dinnerMeal: "Vegetarian", dietaryPreference: "Vegetarian" }),
    ],
};
