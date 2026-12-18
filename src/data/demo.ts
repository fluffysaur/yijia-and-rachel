import type { DinnerMealOption, InviteGroup, InviteGuest, RsvpResponse } from "../types/rsvp";
import type { EventDetails } from "../types/wedding";

// Fictional placeholder for demo mode only. Real dinner details come from /api/content.
export const demoDinnerEvent: EventDetails = {
  id: "dinner",
  label: "Demo Evening",
  title: "Demo Dinner",
  date: "2027-06-19",
  startTime: "6:30 PM",
  endTime: "10:30 PM",
  venueName: "Demo Banquet Hall",
  address: "1 Example Street, Singapore 000000",
  attire: "Demo attire",
  description: "An evening dinner for dinner invitees. Demo details only.",
  mapUrl: "https://maps.google.com/?q=Singapore",
  mapEmbedUrl: "https://maps.google.com/maps?q=Singapore&output=embed",
  rsvpNote: "Demo dinner note for dinner invitees.",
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

// Slots on the main guest's invite, as the Notion sync creates them.
const plusOne = { isPlusOne: true, slotType: "plus_one" } as const;
const child = { isPlusOne: true, slotType: "child" } as const;

function demoInviteCode(slug: string, word: string): string {
  return `${slug}-${word}`;
}

export const demoInviteGroups: InviteGroup[] = [
  {
    id: "demo-family-tan",
    category: "Family",
    sortOrder: 0,
    groupName: "Daniel Tan",
    invitePassword: demoInviteCode("daniel-tan", "maple"),
    notes: "Named +1 and two kids, church only for the kids. Invited, no reply yet",
    invitedAt: submittedAt,
    guests: [
      makeGuest("demo-guest-tan-1", 0, "Daniel Tan", {
        dinnerInvited: true,
        tableName: "Table 2",
      }),
      makeGuest("demo-guest-tan-2", 1, "Plus One", {
        ...plusOne,
        customName: "Grace Tan",
        dinnerInvited: true,
        tableName: "Table 2",
      }),
      makeGuest("demo-guest-tan-3", 2, "Child", child),
      makeGuest("demo-guest-tan-4", 3, "Child", child),
    ],
  },
  {
    id: "demo-lee-and-partner",
    category: "Friends",
    sortOrder: 0,
    groupName: "Marcus Lee",
    invitePassword: demoInviteCode("marcus-lee", "river"),
    notes: "Church ceremony and lunch only, includes +1 slot",
    guests: [
      makeGuest("demo-guest-lee-1", 0, "Marcus Lee", { suggestedName: "Marcus Lee Jun Hao" }),
      makeGuest("demo-guest-lee-2", 1, "Plus One", plusOne),
    ],
  },
  {
    id: "demo-ong-family",
    category: "Family",
    sortOrder: 1,
    groupName: "Andrew Ong",
    invitePassword: demoInviteCode("andrew-ong", "cedar"),
    notes: "Submitted partial attendance with mixed meal choices",
    guests: [
      makeGuest("demo-guest-ong-1", 0, "Andrew Ong", {
        dinnerInvited: true,
        tableName: "Table 3",
        churchAttending: true,
        dinnerAttending: true,
        dietaryPreference: "No beef",
      }),
      makeGuest("demo-guest-ong-2", 1, "Plus One", {
        ...plusOne,
        customName: "Melissa Ong",
        dinnerInvited: true,
        tableName: "Table 3",
        churchAttending: true,
        dinnerAttending: true,
      }),
      makeGuest("demo-guest-ong-3", 2, "Child", {
        ...child,
        customName: "Noah Ong",
        dinnerInvited: true,
        tableName: "Table 3",
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Vegetarian",
        dietaryPreference: "Vegetarian preferred",
      }),
      makeGuest("demo-guest-ong-4", 3, "Child", {
        ...child,
        customName: "Chloe Ong",
        dinnerInvited: true,
        tableName: "Table 3",
        churchAttending: false,
        dinnerAttending: true,
        dietaryPreference: "No shellfish",
      }),
      makeGuest("demo-guest-ong-5", 4, "Child", {
        ...child,
        customName: "Sarah Ong",
        dinnerInvited: true,
        tableName: "Table 3",
        churchAttending: false,
        dinnerAttending: false,
      }),
    ],
  },
  {
    id: "demo-chen-parents",
    category: "Family",
    sortOrder: 2,
    groupName: "Robert Chen",
    invitePassword: demoInviteCode("robert-chen", "amber"),
    notes: "Submitted full attendance",
    guests: [
      makeGuest("demo-guest-chen-1", 0, "Robert Chen", {
        dinnerInvited: true,
        tableName: "Table 1",
        churchAttending: true,
        dinnerAttending: true,
        dietaryPreference: "Less spicy",
      }),
      makeGuest("demo-guest-chen-2", 1, "Plus One", {
        ...plusOne,
        customName: "Lily Chen",
        dinnerInvited: true,
        tableName: "Table 1",
        churchAttending: true,
        dinnerAttending: true,
      }),
    ],
  },
  {
    id: "demo-single-jasmine",
    category: "Friends",
    sortOrder: 1,
    groupName: "Jasmine Teo",
    invitePassword: demoInviteCode("jasmine-teo", "pearl"),
    notes: "Single guest with +1 invited to both Church & Dinner, declined by text (marked in Notion)",
    invitedAt: submittedAt,
    guests: [
      makeGuest("demo-guest-jasmine-1", 0, "Jasmine Teo", {
        dinnerInvited: true,
        tableName: "Table 2",
        notionRsvpStatus: "Not Attending",
      }),
      makeGuest("demo-guest-jasmine-2", 1, "Plus One", {
        ...plusOne,
        dinnerInvited: true,
        tableName: "Table 2",
        notionRsvpStatus: "Not Attending",
      }),
    ],
  },
  {
    id: "demo-nur-and-aziz",
    category: "Friends",
    sortOrder: 2,
    groupName: "Nur Aisyah",
    invitePassword: demoInviteCode("nur-aisyah", "lotus"),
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
        ...plusOne,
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
    category: "Family",
    sortOrder: 3,
    groupName: "Priya Nair",
    invitePassword: demoInviteCode("priya-nair", "clover"),
    notes: "Submitted vegetarian meals",
    guests: [
      makeGuest("demo-guest-priya-1", 0, "Priya Nair", {
        dinnerInvited: true,
        tableName: "Table 4",
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Vegetarian",
      }),
      makeGuest("demo-guest-priya-2", 1, "Plus One", {
        ...plusOne,
        customName: "Arjun Nair",
        dinnerInvited: true,
        tableName: "Table 4",
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Vegetarian",
      }),
      makeGuest("demo-guest-priya-3", 2, "Child", {
        ...child,
        customName: "Meera Nair",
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
    category: "Friends",
    sortOrder: 3,
    groupName: "Benjamin Goh",
    invitePassword: demoInviteCode("benjamin-goh", "willow"),
    notes: "Church only, submitted decline",
    guests: [
      makeGuest("demo-guest-goh-1", 0, "Benjamin Goh"),
      makeGuest("demo-guest-goh-2", 1, "Plus One", { ...plusOne, customName: "Clara Lim" }),
    ],
  },
  {
    id: "demo-grandparents-lim",
    category: "Family",
    sortOrder: 4,
    groupName: "Ah Gong Lim",
    invitePassword: demoInviteCode("ah-gong-lim", "oak"),
    notes: "Submitted ceremony only, no dinner attendance",
    guests: [
      makeGuest("demo-guest-lim-1", 0, "Ah Gong Lim", {
        dinnerInvited: true,
        tableName: "Table 1",
        churchAttending: true,
        dietaryPreference: "Soft food preferred",
      }),
      makeGuest("demo-guest-lim-2", 1, "Plus One", {
        ...plusOne,
        customName: "Ah Ma Lim",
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
    id: "demo-rsvp-jasmine",
    inviteGroupId: "demo-single-jasmine",
    responderName: "Jasmine Teo",
    generalNotes: "",
    lockedForGuestEdit: false,
    submittedAt,
    updatedAt: submittedAt,
    source: "notion",
  },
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
    generalNotes: "We are unable to attend, but send our best wishes.",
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
