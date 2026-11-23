export const dinnerMealOptions = [
  "Standard (Chinese Banquet)",
  "Halal",
  "Vegetarian",
] as const;

export type DinnerMealOption = (typeof dinnerMealOptions)[number];

export type InviteGuest = {
  id: string;
  sortOrder: number;
  name: string;
  isPlusOne: boolean;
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
};

export function getGuestDisplayName(
  guest: Pick<InviteGuest, "name" | "isPlusOne" | "customName">,
): string {
  if (guest.isPlusOne && guest.customName?.trim()) {
    return guest.customName.trim();
  }
  return guest.name.trim() || (guest.isPlusOne ? "Plus One" : "Guest");
}

export type InviteGroup = {
  id: string;
  groupName: string;
  invitePassword?: string | null;
  invitedAt?: string | null;
  guests: InviteGuest[];
  notes?: string | null;
  hasSubmitted?: boolean;
  /** Set when the invite group is managed by the Notion Guest List. */
  notionGroupKey?: string | null;
};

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
};

export type RsvpSettings = {
  rsvpDeadline: string | null;
};

export type InviteMessageTemplates = {
  lunchTemplate: string;
  dinnerTemplate: string;
  saveTheDateTemplate: string;
  saveTheDateUrl?: string | null;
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
