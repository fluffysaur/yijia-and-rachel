// What the step-by-step reply to a general link (#174) needs to know before sending: its people, what is
// still missing, and which places will be requests. The server decides what is saved (generalReply.ts);
// these only drive the form, and the thank-you screen always shows the server's answer.
import type { GeneralEventKey, GeneralReply, GuestGeneralInvite } from "../types/generalInvite";
import type { DinnerMealOption, GuestRequest, InviteGroup, InviteGuest } from "../types/rsvp";
import { cleanMobile } from "./generalReply";
import { normalizeDinnerMealOption } from "./rsvpValidation";

export type FormPerson = {
    /** Stable on screen; the guest id for someone already on the reply. */
    key: string;
    kind: "self" | "adult" | "child";
    name: string;
    /** "" until chosen. Children only. */
    age: string;
    church: boolean;
    dinner: boolean;
    meal: DinnerMealOption;
    diet: string;
    /** Their place as last saved; absent for someone new. */
    saved?: Pick<
        InviteGuest,
        | "churchInvited"
        | "dinnerInvited"
        | "churchAttending"
        | "dinnerAttending"
        | "churchRequest"
        | "dinnerRequest"
    >;
};

export type FormStep = "join" | "who" | "parts" | "food" | "check" | "name";

export type FormProblem = { key: string; field: "name" | "age" | "events" | "mobile"; message: string };

export const maxChildren = 10;
export const maxChildAge = 11;

export const eventKeys: GeneralEventKey[] = ["church", "dinner"];
/** "church" covers the ceremony and lunch; guests know it as lunch. */
export const shortEventNames: Record<GeneralEventKey, string> = { church: "lunch", dinner: "dinner" };
export const longEventNames: Record<GeneralEventKey, string> = { church: "Church and lunch", dinner: "Dinner banquet" };

const childRule = (rules: GuestGeneralInvite, event: GeneralEventKey) =>
    event === "church" ? rules.churchChildren : rules.dinnerChildren;

export const linkEvents = (rules: GuestGeneralInvite): GeneralEventKey[] =>
    rules.includesDinner ? eventKeys : ["church"];

const savedRequest = (person: FormPerson, event: GeneralEventKey): GuestRequest | null =>
    (event === "church" ? person.saved?.churchRequest : person.saved?.dinnerRequest) ?? null;

/** Whether this person can ask for this event at all. */
export function canJoin(rules: GuestGeneralInvite, person: Pick<FormPerson, "kind" | "saved">, event: GeneralEventKey) {
    if (event === "dinner" && !rules.includesDinner) return false;
    const request = event === "church" ? person.saved?.churchRequest : person.saved?.dinnerRequest;
    // "Unable to host" stands until the couple change it.
    if (request === "declined") return false;
    const invited = event === "church" ? person.saved?.churchInvited : person.saved?.dinnerInvited;
    return !(person.kind === "child" && childRule(rules, event) === "adults_only" && !invited);
}

export const childrenAllowed = (rules: GuestGeneralInvite) =>
    linkEvents(rules).some((event) => childRule(rules, event) !== "adults_only");

export const hasTicks = (person: Pick<FormPerson, "church" | "dinner">) => person.church || person.dinner;

export function newPerson(rules: GuestGeneralInvite, kind: FormPerson["kind"], key: string): FormPerson {
    const person = { kind };
    return {
        key,
        kind,
        name: "",
        age: "",
        church: canJoin(rules, person, "church"),
        // Adults start ticked for both; a child's dinner is for the parent to ask for.
        dinner: kind !== "child" && canJoin(rules, person, "dinner"),
        meal: normalizeDinnerMealOption(undefined),
        diet: "",
    };
}

export function savedPeople(inviteGroup: InviteGroup): FormPerson[] {
    return [...inviteGroup.guests]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((guest) => ({
            key: guest.id,
            kind: !guest.isPlusOne ? "self" : guest.slotType === "child" ? "child" : "adult",
            name: (guest.isPlusOne ? guest.customName : guest.name) ?? "",
            age: guest.childAge === null || guest.childAge === undefined ? "" : String(guest.childAge),
            church: guest.churchAttending || guest.churchRequest === "requested",
            dinner: guest.dinnerAttending || guest.dinnerRequest === "requested",
            meal: normalizeDinnerMealOption(guest.dinnerMeal),
            diet: guest.dietaryPreference,
            saved: {
                churchInvited: guest.churchInvited,
                dinnerInvited: guest.dinnerInvited,
                churchAttending: guest.churchAttending,
                dinnerAttending: guest.dinnerAttending,
                churchRequest: guest.churchRequest,
                dinnerRequest: guest.dinnerRequest,
            },
        }));
}

/** A typed name, else "You", "Your guest" or "Child", numbered when there are several. */
export function formLabels(people: readonly FormPerson[]): Record<string, string> {
    const stock = { self: "You", adult: "Your guest", child: "Child" };
    const seen = { self: 0, adult: 0, child: 0 };
    return Object.fromEntries(
        people.map((person) => {
            const number = ++seen[person.kind];
            const several = people.filter((other) => other.kind === person.kind).length > 1;
            return [person.key, person.name.trim() || `${stock[person.kind]}${several ? ` ${number}` : ""}`];
        }),
    );
}

export type Prediction = {
    /** Who will be asking rather than confirmed, per person. */
    requested: Record<string, GeneralEventKey[]>;
    /** Seats this reply can give to new places; null when there is no limit. */
    free: Record<GeneralEventKey, number | null>;
    /** Events where the party's new places don't fit the free seats. */
    short: GeneralEventKey[];
};

/**
 * The server's seat and children rules (planReply), worked out from the seats left. `onReply` is everyone
 * on the saved reply, removed people included: the seats they hold can be given out again by the same send.
 * The server sends no seats left below zero, so a link approved past its limit can read one seat too free.
 */
export function predictRequests(
    rules: GuestGeneralInvite,
    people: readonly FormPerson[],
    onReply: readonly FormPerson[] = [],
): Prediction {
    const requested: Prediction["requested"] = Object.fromEntries(people.map((person) => [person.key, []]));
    const free: Prediction["free"] = { church: null, dinner: null };
    const short: GeneralEventKey[] = [];

    for (const event of linkEvents(rules)) {
        const attendingKey = event === "church" ? "churchAttending" : "dinnerAttending";
        const invitedKey = event === "church" ? "churchInvited" : "dinnerInvited";
        const ticked = people.filter((person) => person[event] && canJoin(rules, person, event));
        const kept = ticked.filter((person) => person.saved?.[attendingKey]).length;
        const fresh = ticked.filter((person) => !person.saved?.[attendingKey] && !savedRequest(person, event));
        // Seats this reply already holds, less the ones it keeps: removing or unticking someone frees theirs.
        const held = onReply.filter((person) => person.saved?.[attendingKey]).length;
        const left = rules.seatsLeft[event];
        const open = left === null ? null : Math.max(0, left + held - kept);
        free[event] = open;
        const full = open !== null && fresh.length > open;
        if (full) short.push(event);

        for (const person of ticked) {
            if (person.saved?.[attendingKey]) continue;
            const mustAsk =
                !person.saved?.[invitedKey] &&
                (Boolean(person.saved) || (person.kind === "child" && childRule(rules, event) === "ask"));
            if (savedRequest(person, event) === "requested" || full || mustAsk) requested[person.key].push(event);
        }
    }
    return { requested, free, short };
}

/** What a parent should know about children before sending; null when there is nothing to say. */
export function childrenNote(rules: GuestGeneralInvite): { text: string; asks: boolean } | null {
    const events = linkEvents(rules);
    const named = (rule: string) =>
        events.filter((event) => childRule(rules, event) === rule).map((event) => shortEventNames[event]);
    const ask = named("ask");
    const adultsOnly = named("adults_only");
    const welcome = named("welcome");
    if (!ask.length && !adultsOnly.length) return null;

    const sentences = welcome.length ? [`Children are welcome at ${welcome.join(" and ")}.`] : [];
    if (adultsOnly.length) {
        const which = adultsOnly.join(" and ");
        sentences.push(`${which[0].toUpperCase()}${which.slice(1)} is for adults only.`);
    }
    if (ask.length) sentences.push(`For ${ask.join(" and ")}, we’ll check our seats for children and confirm.`);
    return { text: sentences.join(" "), asks: ask.length > 0 };
}

/** Everything still missing on one step. */
export function problemsOn(
    step: FormStep,
    rules: GuestGeneralInvite,
    people: readonly FormPerson[],
    mobile: string,
): FormProblem[] {
    const problems: FormProblem[] = [];
    const add = (key: string, field: FormProblem["field"], message: string) => problems.push({ key, field, message });

    if (step === "name") {
        if (!people[0].name.trim()) add(people[0].key, "name", "Please add your name.");
    }
    if (step === "who") {
        for (const person of people) {
            // Someone already on the reply who isn't coming may stay unnamed.
            if (!person.name.trim() && (!person.saved || person.kind === "self" || hasTicks(person))) {
                add(person.key, "name", "Please add a name.");
            }
            if (person.kind === "child" && !person.saved && person.age === "") {
                add(person.key, "age", "Please choose an age.");
            }
        }
        if (cleanMobile(mobile) === undefined) {
            add(people[0].key, "mobile", "Please check the mobile number, or leave it empty.");
        }
    }
    if (step === "parts") {
        const ticked = (person: FormPerson) => linkEvents(rules).some((e) => person[e] && canJoin(rules, person, e));
        for (const person of people) {
            if (!person.saved && !ticked(person)) add(person.key, "events", "Choose at least one.");
        }
        if (!problems.length && !people.some(ticked)) add(people[0].key, "events", "Choose at least one.");
    }
    return problems;
}

export type ReplyAnswers = {
    coming: boolean;
    people: FormPerson[];
    removedGuestIds: string[];
    mobile: string;
    note: string;
};

export function buildReply(
    rules: GuestGeneralInvite,
    { coming, people, removedGuestIds, mobile, note }: ReplyAnswers,
    editing: boolean,
): GeneralReply {
    const generalNotes = note.trim();
    if (!coming) {
        // A new "Can't make it" is a name and a note; on an edit it applies to everyone already saved.
        return {
            coming: false,
            people: editing
                ? []
                : [{ kind: "adult", name: people[0].name.trim(), churchAttending: false, dinnerAttending: false }],
            generalNotes,
        };
    }
    return {
        coming: true,
        people: people.map((person) => ({
            ...(person.saved ? { guestId: person.key } : {}),
            kind: person.kind === "child" ? "child" : "adult",
            name: person.name.trim(),
            ...(person.kind === "child" && person.age !== "" ? { age: Number(person.age) } : {}),
            churchAttending: person.church && canJoin(rules, person, "church"),
            dinnerAttending: person.dinner && canJoin(rules, person, "dinner"),
            dinnerMeal: person.meal,
            dietaryPreference: person.diet,
        })),
        ...(editing ? { removedGuestIds } : {}),
        // The saved number is never sent back to guests, so an empty box on an edit keeps it.
        ...(mobile.trim() ? { mobile: mobile.trim() } : {}),
        generalNotes,
    };
}

export type EventStatus = { event: GeneralEventKey; status: "Confirmed" | "Requested" | "Unable to host" };

/** Where one saved person stands at each event they asked for. */
export function eventStatuses(guest: InviteGuest): EventStatus[] {
    return eventKeys.flatMap((event): EventStatus[] => {
        const attending = event === "church" ? guest.churchAttending : guest.dinnerAttending;
        const request = event === "church" ? guest.churchRequest : guest.dinnerRequest;
        if (request === "requested") return [{ event, status: "Requested" }];
        if (request === "declined") return [{ event, status: "Unable to host" }];
        return attending ? [{ event, status: "Confirmed" }] : [];
    });
}

const keyName = (generalInviteId: string) => `wedding-general-reply-key:${generalInviteId}`;

/**
 * One key per reply, kept on the device until it is saved, so a double tap, a retry or a reload after a
 * lost answer never creates a second invite.
 */
export function readSubmissionKey(generalInviteId: string): string {
    const stored = localStorage.getItem(keyName(generalInviteId));
    if (stored) return stored;
    const key = crypto.randomUUID();
    localStorage.setItem(keyName(generalInviteId), key);
    return key;
}

export function clearSubmissionKey(generalInviteId: string) {
    localStorage.removeItem(keyName(generalInviteId));
}
