// The rules of a general invite link: who on a reply is confirmed and who is only requested, plus what the
// admin sees waiting. The server enforces them; demo mode uses this copy.
// Keep in sync with api/admin/_lib/generalReply.js (generalReplyParity.test.js runs both).
import type {
    ChildrenRule,
    GeneralEventKey,
    GeneralEventSeats,
    GeneralInvite,
    GeneralInviteInput,
    GeneralInvitesOverview,
    GeneralReply,
    GeneralReplyPerson,
    GeneralRequestDecision,
} from "../types/generalInvite";
import type { InviteGroup, InviteGuest, RsvpGuestDraft, RsvpResponse } from "../types/rsvp";
import { normalizeDinnerMealOption } from "./rsvpValidation";

type Row = InviteGroup & { rsvp: RsvpResponse | null };
type ReplyRules = Pick<
    GeneralInvite,
    "includesDinner" | "extraAdults" | "churchChildren" | "dinnerChildren" | "churchSeatLimit" | "dinnerSeatLimit"
>;
type Entry = {
    prev: InviteGuest | undefined;
    main: boolean;
    child: boolean;
    name: string;
    age: number | null;
    churchAttending: boolean;
    dinnerAttending: boolean;
    dinnerMeal: InviteGuest["dinnerMeal"];
    dietaryPreference: string;
};
type Place = Pick<
    InviteGuest,
    "churchInvited" | "churchAttending" | "churchRequest" | "dinnerInvited" | "dinnerAttending" | "dinnerRequest"
>;
type Ask = {
    error?: string;
    isNew?: boolean;
    mustAsk?: boolean;
    invited?: boolean;
    attending?: boolean;
    request?: InviteGuest["churchRequest"];
};
/** One person to save; `id` is null for someone new. */
export type PlannedPerson = Place &
    Pick<InviteGuest, "sortOrder" | "name" | "isPlusOne" | "customName" | "dinnerMeal" | "dietaryPreference"> & {
        id: string | null;
        slotType: NonNullable<InviteGuest["slotType"]>;
        childAge: number | null;
    };
export type ReplyPlan =
    | { error: string; people?: undefined; removedGuestIds?: undefined }
    | { error?: undefined; people: PlannedPerson[]; removedGuestIds: string[] };

const maxChildAge = 11;
const maxChildren = 10;
const maxNameLength = 120;
const childRules: ChildrenRule[] = ["welcome", "ask", "adults_only"];

const events = [
    {
        key: "church",
        label: "church and lunch",
        attending: "churchAttending",
        invited: "churchInvited",
        request: "churchRequest",
        children: "churchChildren",
        limit: "churchSeatLimit",
    },
    {
        key: "dinner",
        label: "dinner",
        attending: "dinnerAttending",
        invited: "dinnerInvited",
        request: "dinnerRequest",
        children: "dinnerChildren",
        limit: "dinnerSeatLimit",
    },
] as const;
type EventRules = (typeof events)[number];

const tidy = (value: unknown) => String(value ?? "").trim().replace(/\s+/g, " ");
const isChild = (guest: InviteGuest) => guest.slotType === "child";
const personName = (guest: InviteGuest) => tidy(guest.isPlusOne ? guest.customName : guest.name);

/** A person whose only answers are requests: nothing about them is confirmed yet. */
export function hasOnlyRequests(guest: Place): boolean {
    return !guest.churchAttending && !guest.dinnerAttending && Boolean(guest.churchRequest || guest.dinnerRequest);
}

/** A mobile number as "+6580000000" (a bare 8-digit number is Singaporean), null when blank, undefined when invalid. */
export function cleanMobile(value: unknown): string | null | undefined {
    const compact = String(value ?? "").replace(/[\s().-]+/g, "").replace(/^00/, "+");
    if (!compact) return null;
    if (!/^\+?\d{8,15}$/.test(compact)) return undefined;
    if (/^\d{8}$/.test(compact)) return `+65${compact}`;
    return /^65\d{8}$/.test(compact) ? `+${compact}` : compact;
}

/** The older RSVP form's answers, as a reply. It can't show a request, so an untouched one is kept. */
export function replyFromDraft(current: InviteGuest[], drafts: RsvpGuestDraft[]): GeneralReply {
    const byId = new Map(drafts.map((draft) => [draft.guestId, draft]));
    const people = current.map((guest) => {
        const draft = byId.get(guest.id);
        return {
            guestId: guest.id,
            name: draft?.customName ?? guest.customName ?? "",
            churchAttending: Boolean(draft?.churchAttending) || guest.churchRequest === "requested",
            dinnerAttending: Boolean(draft?.dinnerAttending) || guest.dinnerRequest === "requested",
            dinnerMeal: draft?.dinnerMeal ?? guest.dinnerMeal,
            dietaryPreference: draft?.dietaryPreference ?? guest.dietaryPreference,
        };
    });
    return { coming: people.some((person) => person.churchAttending || person.dinnerAttending), people };
}

/** One person's place at one event, before seats are checked. */
function askFor(event: EventRules, link: ReplyRules, entry: Entry): Ask {
    const { prev } = entry;
    const available = event.key === "church" || link.includesDinner;
    const rule = link[event.children];
    const request = prev?.[event.request] ?? null;
    const invited = Boolean(prev?.[event.invited]);

    // "Unable to host" stands until the couple change it.
    if (request === "declined") return { invited: false, attending: false, request };
    if (!entry[event.attending]) {
        const open = available && !(entry.child && rule !== "welcome");
        return { invited: prev && !request ? invited : open, attending: false, request: null };
    }
    if (prev?.[event.attending]) return { invited: true, attending: true, request: null };
    // Only the couple settle a request, even if seats have opened since.
    if (request === "requested") return { invited: false, attending: false, request };
    if (!invited && !available) return { error: `This invitation doesn't include the ${event.label}.` };
    if (!invited && entry.child && rule === "adults_only") {
        return { error: `The ${event.label} is for adults only, so ${entry.name} can't join it.` };
    }
    // Someone the couple took off an event has to ask, like a child on "Ask us first".
    return { isNew: true, mustAsk: !invited && (Boolean(prev) || (entry.child && rule === "ask")) };
}

/**
 * Work out a reply to a general link: `{ error }`, or the people to save as `{ people, removedGuestIds }`.
 * link: the general invite. seats: { church, dinner }, everyone confirmed through the link so far, this
 * invite included. current: the invite's people when editing, [] for a new reply.
 */
export function planReply({
    link,
    seats,
    current = [],
    reply,
}: {
    link: ReplyRules;
    seats: Record<GeneralEventKey, number>;
    current?: InviteGuest[];
    reply: GeneralReply;
}): ReplyPlan {
    const isEdit = current.length > 0;
    const byId = new Map(current.map((guest) => [guest.id, guest]));
    const removed = new Set(reply.coming === false ? [] : (reply.removedGuestIds ?? []));
    const sent = reply.people ?? [];
    // "Can't make it" needs only a name; on an edit it applies to everyone on the invite.
    const everyone: GeneralReplyPerson[] = isEdit ? current.map((guest) => ({ ...guest, guestId: guest.id, name: guest.customName ?? "" })) : sent.slice(0, 1);
    const answers =
        reply.coming === false
            ? everyone.map((person) => ({ ...person, churchAttending: false, dinnerAttending: false }))
            : sent;

    const entries: Entry[] = [];
    for (const [index, person] of answers.entries()) {
        const prev = person.guestId ? byId.get(person.guestId) : undefined;
        if ((person.guestId && !prev) || (prev && (removed.has(prev.id) || entries.some((entry) => entry.prev === prev)))) {
            return { error: "Your reply has changed since you opened it. Please reload and try again." };
        }
        const main = isEdit ? Boolean(prev && !prev.isPlusOne) : index === 0;
        const child = prev ? isChild(prev) : !main && person.kind === "child";
        const name = main && prev ? tidy(prev.name) : tidy(person.name);
        const wants = Boolean(person.churchAttending || person.dinnerAttending);
        if (!name && (main || !prev || wants)) {
            return { error: main ? "Please add your name." : child ? "Please add each child's name." : "Please add your guest's name." };
        }
        if (name.length > maxNameLength) return { error: "That name is too long." };
        if (!wants && !main && !prev) return { error: `Please choose which parts ${name} is coming to.` };
        const age = child ? (person.age ?? prev?.childAge ?? null) : null;
        // A child the couple added by hand may have no age yet.
        if (child && !(age === null && prev) && !(age !== null && Number.isInteger(age) && age >= 0 && age <= maxChildAge)) {
            return { error: `Please add an age from 0 to ${maxChildAge} for ${name}. Anyone 12 or older counts as an adult.` };
        }
        entries.push({
            prev,
            main,
            child,
            name,
            age,
            churchAttending: Boolean(person.churchAttending),
            dinnerAttending: Boolean(person.dinnerAttending),
            dinnerMeal: normalizeDinnerMealOption(person.dinnerMeal),
            dietaryPreference: tidy(person.dietaryPreference),
        });
    }

    if (!entries.some((entry) => entry.main)) return { error: "Please add your name." };
    if (current.some((guest) => !removed.has(guest.id) && !entries.some((entry) => entry.prev === guest))) {
        return { error: "Your reply has changed since you opened it. Please reload and try again." };
    }
    if (current.some((guest) => removed.has(guest.id) && !guest.isPlusOne)) {
        return { error: "The main guest can't be removed. Choose \"Can't make it\" instead." };
    }
    if (reply.coming !== false && !entries.some((entry) => entry.churchAttending || entry.dinnerAttending)) {
        return { error: "Please choose at least one part, or let us know you can't make it." };
    }
    // A limit lowered later doesn't take away anyone already on the reply; it only stops new people.
    const adults = entries.filter((entry) => !entry.main && !entry.child);
    if (adults.length > link.extraAdults && adults.some((entry) => !entry.prev)) {
        return {
            error:
                link.extraAdults === 0
                    ? "This invitation is for one adult. Please contact us if more are coming."
                    : `You can bring up to ${link.extraAdults} more ${link.extraAdults === 1 ? "adult" : "adults"}. Please contact us if more are coming.`,
        };
    }
    const children = entries.filter((entry) => entry.child);
    if (children.length > maxChildren && children.some((entry) => !entry.prev)) {
        return { error: "That's more children than we can add here. Please contact us." };
    }

    const places = new Map(entries.map((entry) => [entry, {} as Place]));
    for (const event of events) {
        const asks = entries.map((entry) => [entry, askFor(event, link, entry)] as const);
        const failure = asks.find(([, ask]) => ask.error);
        if (failure?.[1].error) return { error: failure[1].error };

        const newcomers = asks.filter(([, ask]) => ask.isNew).length;
        const kept = asks.filter(([, ask]) => ask.attending).length;
        const others = seats[event.key] - current.filter((guest) => guest[event.attending]).length;
        const limit = event.key === "church" || link.includesDinner ? link[event.limit] : null;
        // A party that doesn't fit is asked for together; people already confirmed keep their seats.
        const full = limit !== null && newcomers > limit - others - kept;
        for (const [entry, ask] of asks) {
            const confirmed = ask.isNew ? !full && !ask.mustAsk : Boolean(ask.attending);
            const place = places.get(entry) as Place;
            place[event.invited] = ask.isNew ? confirmed : Boolean(ask.invited);
            place[event.attending] = confirmed;
            place[event.request] = ask.isNew ? (confirmed ? null : "requested") : ask.request;
        }
    }

    let nextOrder = Math.max(-1, ...current.map((guest) => guest.sortOrder)) + 1;
    return {
        removedGuestIds: [...removed].filter((id) => byId.has(id)),
        people: entries.map((entry) => ({
            id: entry.prev?.id ?? null,
            sortOrder: entry.prev?.sortOrder ?? nextOrder++,
            name: entry.main ? entry.name : (entry.prev?.name ?? (entry.child ? "Child" : "Plus One")),
            isPlusOne: !entry.main,
            slotType: entry.main ? "guest" : entry.child ? "child" : "plus_one",
            customName: entry.main ? null : entry.name || null,
            childAge: entry.age,
            ...(places.get(entry) as Place),
            dinnerMeal: entry.dinnerMeal,
            dietaryPreference: entry.dietaryPreference,
        })),
    };
}

/** Admin link settings: `{ error }`, or the cleaned fields. A missing field keeps its value from `existing`. */
export function cleanGeneralInvite(
    input: Partial<GeneralInviteInput>,
    existing: Partial<GeneralInvite> = {},
): { error: string; values?: undefined } | { error?: undefined; values: GeneralInviteInput } {
    const merged: Omit<GeneralInviteInput, "name"> & { name?: string } = {
        category: null,
        includesDinner: false,
        extraAdults: 1,
        churchChildren: "welcome",
        dinnerChildren: "ask",
        churchSeatLimit: null,
        dinnerSeatLimit: null,
        message: "",
        ...existing,
        ...Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)),
    };
    const name = tidy(merged.name);
    if (!name) return { error: "A link needs a name." };
    if (name.length > maxNameLength) return { error: "That name is too long." };
    if (!Number.isInteger(merged.extraAdults) || merged.extraAdults < 0 || merged.extraAdults > 20) {
        return { error: "Extra adults must be a whole number from 0 to 20." };
    }
    if (!childRules.includes(merged.churchChildren) || !childRules.includes(merged.dinnerChildren)) {
        return { error: "Choose Welcome, Ask us first or Adults only for children." };
    }
    for (const limit of [merged.churchSeatLimit, merged.dinnerSeatLimit]) {
        if (limit !== null && (!Number.isInteger(limit) || limit < 0 || limit > 10000)) {
            return { error: "A seat limit must be a whole number, or empty for no limit." };
        }
    }
    const message = String(merged.message ?? "").trim();
    if (message.length > 4000) return { error: "That message is too long." };
    return {
        values: {
            name,
            category: tidy(merged.category) || null,
            includesDinner: Boolean(merged.includesDinner),
            extraAdults: merged.extraAdults,
            churchChildren: merged.churchChildren,
            dinnerChildren: merged.dinnerChildren,
            churchSeatLimit: merged.churchSeatLimit,
            dinnerSeatLimit: merged.dinnerSeatLimit,
            message,
        },
    };
}

/**
 * What an admin decision writes to one person's event, or null when it no longer applies (the guest or
 * another tab changed it first). "undo" puts an approved or declined request back to waiting.
 */
export function decideRequest(
    guest: InviteGuest,
    eventKey: GeneralEventKey,
    decision: GeneralRequestDecision,
): Partial<Place> | null {
    const event = events.find((item) => item.key === eventKey);
    if (!event) return null;
    const request = guest[event.request] ?? null;
    const place = (attending: boolean, next: InviteGuest["churchRequest"]): Partial<Place> => ({
        [event.invited]: attending,
        [event.attending]: attending,
        [event.request]: next,
    });
    if (decision === "approve" && request) return place(true, null);
    if (decision === "decline" && request === "requested") return place(false, "declined");
    if (decision === "undo" && (request === "declined" || (!request && guest[event.attending]))) return place(false, "requested");
    return null;
}

/** A name for matching: ignores case, accents, punctuation and word order, and keeps Chinese characters. */
export function nameKey(value: string) {
    return tidy(value)
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .sort()
        .join(" ");
}

const adultNameKeys = (row: Row) =>
    new Set(row.guests.filter((guest) => !isChild(guest)).map((guest) => nameKey(personName(guest))).filter(Boolean));

/** Replies that share an adult's name or the mobile number with another invite, one entry per pair. */
function findDuplicates(rows: Row[]): GeneralInvitesOverview["duplicates"] {
    const names = new Map(rows.map((row) => [row.id, adultNameKeys(row)]));
    const dismissed = (a: Row, b: Row) => (a.duplicateDismissedIds ?? []).includes(b.id);
    const pairs: GeneralInvitesOverview["duplicates"] = [];
    rows.forEach((row, index) => {
        if (!row.generalInviteId) return;
        rows.forEach((other, otherIndex) => {
            if (other === row || (other.generalInviteId && otherIndex < index)) return;
            if (dismissed(row, other) || dismissed(other, row)) return;
            const sameName = [...(names.get(row.id) ?? [])].some((key) => names.get(other.id)?.has(key));
            const sameMobile = Boolean(row.mobile) && row.mobile === other.mobile;
            if (sameName || sameMobile) pairs.push({ inviteGroupId: row.id, otherInviteGroupId: other.id, sameName, sameMobile });
        });
    });
    return pairs;
}

/** Everything the admin Links tab shows, from the links and every invite row. */
export function buildGeneralOverview(links: GeneralInvite[], rows: Row[]): GeneralInvitesOverview {
    const eventSeats = (link: GeneralInvite, guests: InviteGuest[], event: EventRules): GeneralEventSeats => {
        const confirmed = guests.filter((guest) => guest[event.attending]).length;
        const limit = link[event.limit];
        return {
            limit,
            confirmed,
            requested: guests.filter((guest) => guest[event.request] === "requested").length,
            // Below zero when approvals went past the limit.
            left: limit === null ? null : limit - confirmed,
        };
    };
    const requests = rows
        .filter((row) => row.generalInviteId)
        .map((row) => ({
            inviteGroupId: row.id,
            generalInviteId: row.generalInviteId ?? "",
            name: row.groupName,
            mobile: row.mobile ?? null,
            note: row.rsvp?.generalNotes ?? "",
            submittedAt: row.rsvp?.submittedAt ?? null,
            items: row.guests.flatMap((guest) =>
                events
                    .filter((event) => guest[event.request] === "requested")
                    .map((event) => ({
                        guestId: guest.id,
                        event: event.key,
                        name: personName(guest),
                        childAge: guest.childAge ?? null,
                    })),
            ),
        }))
        .filter((request) => request.items.length > 0)
        .sort((a, b) => String(a.submittedAt ?? "").localeCompare(String(b.submittedAt ?? "")));
    const duplicates = findDuplicates(rows);

    return {
        links: links.map((link) => {
            const replies = rows.filter((row) => row.generalInviteId === link.id);
            const guests = replies.flatMap((row) => row.guests);
            return {
                ...link,
                replies: replies.length,
                church: eventSeats(link, guests, events[0]),
                dinner: link.includesDinner ? eventSeats(link, guests, events[1]) : null,
            };
        }),
        requests,
        duplicates,
        waitingCount: requests.length + duplicates.length,
    };
}
