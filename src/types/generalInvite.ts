import type { AccessSession } from "../lib/access";
import type { DinnerMealOption, InviteWithRsvp } from "./rsvp";

/** A child is under 12. "ask": adults are confirmed and the child waits for the couple. */
export type ChildrenRule = "welcome" | "ask" | "adults_only";
/** "church" is the ceremony and lunch. */
export type GeneralEventKey = "church" | "dinner";

/** The settings of a shared link that guests fill in themselves. */
export type GeneralInviteInput = {
    /** Only the couple see this. */
    name: string;
    /** Category for the invites its replies create. */
    category: string | null;
    includesDinner: boolean;
    /** Adults a guest may bring besides themselves. */
    extraAdults: number;
    churchChildren: ChildrenRule;
    dinnerChildren: ChildrenRule;
    /** Null for no limit. */
    churchSeatLimit: number | null;
    dinnerSeatLimit: number | null;
    /** The message to forward. */
    message: string;
};

export type GeneralInvite = GeneralInviteInput & {
    id: string;
    /** The link is `/invite#<code>`. */
    code: string;
    closedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

/** What a guest on a general link may see of it: the rules, never its name, category or message. */
export type GuestGeneralInvite = Pick<
    GeneralInvite,
    "id" | "includesDinner" | "extraAdults" | "churchChildren" | "dinnerChildren"
> & {
    /** Seats left per event; null when there is no limit. */
    seatsLeft: Record<GeneralEventKey, number | null>;
    closed: boolean;
    deadlinePassed: boolean;
};

export type GeneralReplyPerson = {
    /** The person's id on the invite; leave out for someone new. */
    guestId?: string;
    /** For someone new; the first person is always the adult replying. */
    kind?: "adult" | "child";
    name: string;
    /** Whole years, 0 to 11. Children only. */
    age?: number | null;
    churchAttending: boolean;
    dinnerAttending: boolean;
    dinnerMeal?: DinnerMealOption;
    dietaryPreference?: string;
};

export type GeneralReply = {
    /** False for "Can't make it", which needs only the first person's name. */
    coming: boolean;
    /** On an edit, everyone on the invite must be here or in removedGuestIds. */
    people: GeneralReplyPerson[];
    removedGuestIds?: string[];
    /** On an edit, leave out to keep the saved number; "" clears it. */
    mobile?: string;
    generalNotes?: string;
};

export type GeneralReplyResult = InviteWithRsvp & {
    /** The guest's own session, for the invite just created. */
    session: AccessSession;
    /** For the guest's personal link. */
    invitePassword: string;
    /** True when this submissionKey was saved before; the result is what was saved then. */
    alreadySaved: boolean;
};

export type GeneralEventSeats = {
    limit: number | null;
    confirmed: number;
    requested: number;
    /** Null without a limit; below zero when approvals went past it. */
    left: number | null;
};

export type GeneralInvitesOverview = {
    links: (GeneralInvite & { replies: number; church: GeneralEventSeats; dinner: GeneralEventSeats | null })[];
    /** One entry per invite that has something to approve or decline, oldest first. */
    requests: {
        inviteGroupId: string;
        generalInviteId: string;
        name: string;
        mobile: string | null;
        note: string;
        submittedAt: string | null;
        items: { guestId: string; event: GeneralEventKey; name: string; childAge: number | null }[];
    }[];
    /** Replies that may be the same person as another invite, one entry per pair. */
    duplicates: { inviteGroupId: string; otherInviteGroupId: string; sameName: boolean; sameMobile: boolean }[];
    /** Requests plus duplicates. */
    waitingCount: number;
};

/** "undo" puts an approved or declined request back to waiting. */
export type GeneralRequestDecision = "approve" | "decline" | "undo";
export type GeneralRequestChoice = { guestId: string; event: GeneralEventKey; decision: GeneralRequestDecision };
