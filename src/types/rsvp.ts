import type { GuestGeneralInvite } from "./generalInvite";

export const dinnerMealOptions = [
  "Standard (Chinese Banquet)",
  "Halal",
  "Vegetarian",
] as const;

export type DinnerMealOption = (typeof dinnerMealOptions)[number];

/** "plus_one" and "child" are unnamed slots of the main guest's invite; both have isPlusOne set. */
export type GuestSlotType = "guest" | "plus_one" | "child";

export type InviteGuest = {
  id: string;
  sortOrder: number;
  name: string;
  isPlusOne: boolean;
  slotType?: GuestSlotType;
  customName: string | null;
  churchInvited: boolean;
  dinnerInvited: boolean;
  churchAttending: boolean;
  dinnerAttending: boolean;
  dinnerMeal: DinnerMealOption;
  dietaryPreference: string;
  remarks: string;
  churchCheckedIn: boolean;
  dinnerCheckedIn: boolean;
  /** Set when the guest is synced from the Notion Guest List. */
  notionPageId?: string | null;
  /** Dinner table, from the Notion Table select; editable at dinner check-in. */
  tableName?: string | null;
  /** The Notion RSVP reply last pulled for this guest (e.g. a reply by text); null when not from Notion. */
  notionRsvpStatus?: string | null;
  /** A name fix the guest suggested, waiting for an admin to accept or dismiss it. The official `name` stays until then. */
  suggestedName?: string | null;
  /** A child's age in years (0 to 11), when they came through a general link. */
  childAge?: number | null;
  /** Asked for but not given ("requested"), or turned down ("declined"). Null once confirmed or never asked. */
  churchRequest?: GuestRequest | null;
  dinnerRequest?: GuestRequest | null;
};

/** A place at an event that waits for, or was refused by, the couple. Never counted anywhere. */
export type GuestRequest = "requested" | "declined";

export function getGuestDisplayName(
  guest: Pick<InviteGuest, "name" | "isPlusOne" | "customName">,
): string {
  if (guest.isPlusOne && guest.customName?.trim()) {
    return guest.customName.trim();
  }
  return guest.name.trim() || (guest.isPlusOne ? "Plus One" : "Guest");
}

/** One invite: a main guest plus their +1 and kids. */
export type InviteGroup = {
  id: string;
  /** The main guest's name. Show getInviteName(invite) instead, which adds the +1 and family. */
  groupName: string;
  invitePassword?: string | null;
  invitedAt?: string | null;
  guests: InviteGuest[];
  notes?: string | null;
  hasSubmitted?: boolean;
  /** The Notion Guest List row behind this invite. */
  notionGroupKey?: string | null;
  /** Free-text grouping for the guest list, e.g. "Family". Null when uncategorised. */
  category?: string | null;
  /** Manual position within the category, 0-based. */
  sortOrder?: number;
  /** True while the invite's latest changes have not reached Notion (shown as "Not in Notion yet"). */
  notionSyncPending?: boolean;
  /** True while a Notion edit (or a push held back by one) waits in the Notion Sync review (shown as "Notion changed"). */
  notionChanged?: boolean;
  /** The general link this invite's guest replied through; null for a personal invite. */
  generalInviteId?: string | null;
  /** The number the guest left on a general link. Admin only; never sent to Notion. */
  mobile?: string | null;
  /** Invites the couple said are not duplicates of this one. */
  duplicateDismissedIds?: string[];
};

/** "Alex", "Alex & Sam" (named +1), "Alex & family" (kids) or "Alex, Sam & family" (both). */
export function getInviteName(invite: Pick<InviteGroup, "groupName" | "guests">): string {
  const slots = invite.guests.filter((guest) => guest.isPlusOne);
  const names = [
    invite.groupName,
    ...slots.filter((guest) => guest.slotType !== "child").map((guest) => guest.customName?.trim() ?? ""),
    slots.some((guest) => guest.slotType === "child") ? "family" : "",
  ].filter(Boolean);
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
}

/** The invite's child slots. */
export function getKids<T extends { slotType?: GuestSlotType }>(guests: T[]): T[] {
  return guests.filter((guest) => guest.slotType === "child");
}

export type RsvpResponse = {
  id: string;
  inviteGroupId: string;
  responderName: string;
  generalNotes: string;
  lockedForGuestEdit: boolean;
  submittedAt: string;
  updatedAt: string;
  /** "notion" when the Notion sync recorded this RSVP from replies marked there. */
  source?: "site" | "notion";
};

export type RsvpGuestDraft = {
  guestId: string;
  customName: string;
  churchAttending: boolean;
  dinnerAttending: boolean;
  dinnerMeal: DinnerMealOption;
  dietaryPreference: string;
};

export type RsvpDraft = {
  inviteGroupId: string;
  responderName: string;
  generalNotes: string;
  guests: RsvpGuestDraft[];
};

export type RsvpValidationResult = {
  valid: boolean;
  errors: string[];
};

export type InviteWithRsvp = {
  inviteGroup: InviteGroup;
  rsvp: RsvpResponse | null;
  /** The rules for editing a reply that came through a general link. */
  generalInvite?: GuestGeneralInvite | null;
  /** For the guest's personal link. Only sent for a reply that came through a general link. */
  invitePassword?: string;
};

export type RsvpSettings = {
  rsvpDeadline: string | null;
};

export type InviteMessageTemplates = {
  lunchTemplate: string;
  dinnerTemplate: string;
};

/** Guest-level counts for one event (church or dinner). */
export type AdminEventSummary = {
  /** Every guest row invited to the event, including unused +1/kid slots. */
  invited: number;
  /** Guests with a known yes, from a group RSVP or a Notion reply. */
  attending: number;
  /** Named guests with a known no. Unused +1/kid slots are never counted here. */
  declined: number;
  /** Invited guests still to answer, plus +1/kid slots of groups that have not replied. */
  awaiting: number;
};

export type AdminSummary = {
  totalInviteGroups: number;
  /** Groups with a submitted RSVP (site or Notion). */
  repliedGroups: number;
  /** Replied groups where nobody attends either event. */
  declinedGroups: number;
  church: AdminEventSummary;
  dinner: AdminEventSummary;
  mealCounts: Record<DinnerMealOption, number>;
  /** Guests with a name fix waiting for review. */
  nameFixes: number;
};

export type CheckInEventType = "ceremony" | "dinner";

export type GuestCheckInAttendee = {
  guestId: string;
  name: string;
  isPlusOne: boolean;
  checkedIn: boolean;
};

export type GuestCheckInState = {
  inviteGroup: InviteGroup;
  eventType: CheckInEventType;
  attendees: GuestCheckInAttendee[];
  checkedInGuestIds: string[];
  hasRsvp: boolean;
};
