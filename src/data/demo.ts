import type { DinnerMealOption, InviteGroup, InviteGuest, RsvpResponse } from "../types/rsvp";
import type { EventDetails } from "../types/wedding";

// Placeholder for demo mode only. Real dinner details come from /api/auth/login.
export const demoDinnerEvent: EventDetails = {
  id: "dinner",
  title: "Dinner Banquet",
  date: "2027-06-19",
  startTime: "7:00 PM",
  endTime: "11:00 PM",
  venueName: "Demo Banquet Hall",
  address: "1 Example Street, Singapore 000000",
  attire: "Semi-formal",
  description: "An evening banquet for dinner invitees. Demo details only.",
  mapUrl: "https://maps.google.com/?q=Singapore",
  mapEmbedUrl: "https://maps.google.com/maps?q=Singapore&output=embed",
};

const submittedAt = new Date("2026-01-01T10:00:00.000Z").toISOString();

function makeGuest(
  id: string,
  sortOrder: number,
  name: string,
  options: Partial<Omit<InviteGuest, "id" | "sortOrder" | "name">> = {},
): InviteGuest {
  return {
    id,
    sortOrder,
    name,
    isPlusOne: false,
    customName: null,
    churchInvited: true,
    dinnerInvited: false,
    churchAttending: false,
    dinnerAttending: false,
    dinnerMeal: "Standard (Chinese Banquet)" as DinnerMealOption,
    dietaryPreference: "",
    remarks: "",
    churchCheckedIn: false,
    dinnerCheckedIn: false,
    tableName: null,
    ...options,
  };
}

export const demoInviteGroups: InviteGroup[] = [
  {
    id: "demo-family-tan",
    groupName: "Tan Family",
    notes: "Partial dinner invite, pending RSVP",
    guests: [
      makeGuest("demo-guest-tan-1", 0, "Daniel Tan", { dinnerInvited: true, tableName: "Table 2" }),
      makeGuest("demo-guest-tan-2", 1, "Grace Tan", { dinnerInvited: true, tableName: "Table 2" }),
      makeGuest("demo-guest-tan-3", 2, "Ethan Tan"),
      makeGuest("demo-guest-tan-4", 3, "Emma Tan"),
    ],
  },
  {
    id: "demo-lee-and-partner",
    groupName: "Lee and Partner",
    notes: "Church ceremony and lunch only, includes +1 slot",
    guests: [
      makeGuest("demo-guest-lee-1", 0, "Marcus Lee"),
      makeGuest("demo-guest-lee-2", 1, "Marcus's +1", { isPlusOne: true }),
    ],
  },
  {
    id: "demo-ong-family",
    groupName: "Ong Family",
    notes: "Submitted partial attendance with mixed meal choices",
    guests: [
      makeGuest("demo-guest-ong-1", 0, "Andrew Ong", {
        dinnerInvited: true,
        tableName: "Table 3",
        churchAttending: true,
        dinnerAttending: true,
        dietaryPreference: "No beef",
      }),
      makeGuest("demo-guest-ong-2", 1, "Melissa Ong", {
        dinnerInvited: true,
        tableName: "Table 3",
        churchAttending: true,
        dinnerAttending: true,
      }),
      makeGuest("demo-guest-ong-3", 2, "Noah Ong", {
        dinnerInvited: true,
        tableName: "Table 3",
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Vegetarian",
        dietaryPreference: "Vegetarian preferred",
      }),
      makeGuest("demo-guest-ong-4", 3, "Chloe Ong", {
        dinnerInvited: true,
        tableName: "Table 3",
        churchAttending: false,
        dinnerAttending: true,
        dietaryPreference: "No shellfish",
      }),
      makeGuest("demo-guest-ong-5", 4, "Sarah Ong", {
        dinnerInvited: true,
        tableName: "Table 3",
        churchAttending: false,
        dinnerAttending: false,
      }),
    ],
  },
  {
    id: "demo-chen-parents",
    groupName: "Chen Parents",
    notes: "Submitted full attendance",
    guests: [
      makeGuest("demo-guest-chen-1", 0, "Robert Chen", {
        dinnerInvited: true,
        tableName: "Table 1",
        churchAttending: true,
        dinnerAttending: true,
        dietaryPreference: "Less spicy",
      }),
      makeGuest("demo-guest-chen-2", 1, "Lily Chen", {
        dinnerInvited: true,
        tableName: "Table 1",
        churchAttending: true,
        dinnerAttending: true,
      }),
    ],
  },
  {
    id: "demo-single-jasmine",
    groupName: "Jasmine Teo",
    notes: "Single guest with +1 invited to both Church & Dinner, pending RSVP",
    guests: [
      makeGuest("demo-guest-jasmine-1", 0, "Jasmine Teo", { dinnerInvited: true, tableName: "Table 2" }),
      makeGuest("demo-guest-jasmine-2", 1, "Plus One", { isPlusOne: true, dinnerInvited: true, tableName: "Table 2" }),
    ],
  },
  {
    id: "demo-nur-and-aziz",
    groupName: "Nur and Aziz",
    notes: "Submitted halal meals with named +1",
    guests: [
      makeGuest("demo-guest-nur-1", 0, "Nur Aisyah", {
        dinnerInvited: true,
        tableName: "Table 4",
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Halal",
        dietaryPreference: "Halal",
      }),
      makeGuest("demo-guest-nur-2", 1, "Plus One", {
        isPlusOne: true,
        customName: "Aziz Rahman",
        dinnerInvited: true,
        tableName: "Table 4",
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Halal",
        dietaryPreference: "No peanuts",
      }),
    ],
  },
  {
    id: "demo-priya-family",
    groupName: "Priya Family",
    notes: "Submitted vegetarian meals",
    guests: [
      makeGuest("demo-guest-priya-1", 0, "Priya Nair", {
        dinnerInvited: true,
        tableName: "Table 4",
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Vegetarian",
      }),
      makeGuest("demo-guest-priya-2", 1, "Arjun Nair", {
        dinnerInvited: true,
        tableName: "Table 4",
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Vegetarian",
      }),
      makeGuest("demo-guest-priya-3", 2, "Meera Nair", {
        dinnerInvited: true,
        tableName: "Table 4",
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Vegetarian",
        dietaryPreference: "No mushrooms",
      }),
    ],
  },
  {
    id: "demo-goh-colleagues",
    groupName: "Goh Colleagues",
    notes: "Church-only group with submitted decline",
    guests: [
      makeGuest("demo-guest-goh-1", 0, "Benjamin Goh"),
      makeGuest("demo-guest-goh-2", 1, "Clara Lim"),
      makeGuest("demo-guest-goh-3", 2, "Darren Foo"),
      makeGuest("demo-guest-goh-4", 3, "Elaine Seah"),
    ],
  },
  {
    id: "demo-grandparents-lim",
    groupName: "Grandparents Lim",
    notes: "Submitted ceremony only, no dinner attendance",
    guests: [
      makeGuest("demo-guest-lim-1", 0, "Ah Gong Lim", {
        dinnerInvited: true,
        tableName: "Table 1",
        churchAttending: true,
        dietaryPreference: "Soft food preferred",
      }),
      makeGuest("demo-guest-lim-2", 1, "Ah Ma Lim", {
        dinnerInvited: true,
        tableName: "Table 1",
        churchAttending: true,
        dietaryPreference: "No prawns",
      }),
    ],
  },
];

export const demoResponses: RsvpResponse[] = [
  {
    id: "demo-rsvp-ong",
    inviteGroupId: "demo-ong-family",
    responderName: "Melissa Ong",
    generalNotes: "Chloe and Sarah cannot attend the ceremony, but Chloe will join dinner.",
    lockedForGuestEdit: true,
    submittedAt,
    updatedAt: submittedAt,
  },
  {
    id: "demo-rsvp-chen",
    inviteGroupId: "demo-chen-parents",
    responderName: "Robert Chen",
    generalNotes: "Please seat us with family if possible.",
    lockedForGuestEdit: true,
    submittedAt,
    updatedAt: submittedAt,
  },
  {
    id: "demo-rsvp-nur-aziz",
    inviteGroupId: "demo-nur-and-aziz",
    responderName: "Nur Aisyah",
    generalNotes: "Halal meals requested.",
    lockedForGuestEdit: true,
    submittedAt,
    updatedAt: submittedAt,
  },
  {
    id: "demo-rsvp-priya",
    inviteGroupId: "demo-priya-family",
    responderName: "Priya Nair",
    generalNotes: "All vegetarian.",
    lockedForGuestEdit: true,
    submittedAt,
    updatedAt: submittedAt,
  },
  {
    id: "demo-rsvp-goh-colleagues",
    inviteGroupId: "demo-goh-colleagues",
    responderName: "Benjamin Goh",
    generalNotes: "The team is unable to attend, but sends their best wishes.",
    lockedForGuestEdit: true,
    submittedAt,
    updatedAt: submittedAt,
  },
  {
    id: "demo-rsvp-grandparents-lim",
    inviteGroupId: "demo-grandparents-lim",
    responderName: "Ah Ma Lim",
    generalNotes: "Attending church and lunch only.",
    lockedForGuestEdit: true,
    submittedAt,
    updatedAt: submittedAt,
  },
];
