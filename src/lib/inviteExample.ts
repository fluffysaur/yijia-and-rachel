import type { InviteGroup, InviteGuest } from "../types/rsvp";

function exampleGuest(overrides: Partial<InviteGuest>): InviteGuest {
    return {
        id: "example-guest",
        sortOrder: 0,
        name: "Alex",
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

/** A made-up invite for previewing a template in Settings. */
export function getExampleInvite(withDinner: boolean): InviteGroup {
    return {
        id: "example-invite",
        groupName: "Alex",
        invitePassword: "example-password",
        guests: [
            exampleGuest({ dinnerInvited: withDinner }),
            exampleGuest({
                id: "example-plus-one",
                sortOrder: 1,
                name: "Plus One",
                isPlusOne: true,
                customName: "Sam",
                slotType: "plus_one",
                dinnerInvited: withDinner,
            }),
            exampleGuest({
                id: "example-family",
                sortOrder: 2,
                name: "Family",
                isPlusOne: true,
                slotType: "child",
                dinnerInvited: withDinner,
            }),
        ],
    };
}

/** 1 May 2027 in Singapore time. */
export const exampleRsvpDeadline = "2027-04-30T16:30:00.000Z";
