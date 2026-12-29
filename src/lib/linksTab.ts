// The wording and sums behind the admin Links tab (issue #173): requests, duplicates, seats and the texts to copy.
import { siteConfig } from "../content/siteConfig";
import type { GeneralEventKey, GeneralInvitesOverview } from "../types/generalInvite";
import { getGuestDisplayName, type InviteGroup, type InviteGuest, type RsvpResponse } from "../types/rsvp";
import { nameKey } from "./generalReply";
import { buildInviteLink } from "./inviteLink";
import { formatRsvpDeadline } from "./inviteMessage";

export type LinkRow = InviteGroup & { rsvp: RsvpResponse | null };
export type OverviewLink = GeneralInvitesOverview["links"][number];
export type OverviewRequest = GeneralInvitesOverview["requests"][number];
export type OverviewDuplicate = GeneralInvitesOverview["duplicates"][number];

const eventKeys: GeneralEventKey[] = ["church", "dinner"];
const eventWords: Record<GeneralEventKey, string> = { church: "lunch", dinner: "dinner" };
const fields = {
    church: { invited: "churchInvited", attending: "churchAttending", request: "churchRequest" },
    dinner: { invited: "dinnerInvited", attending: "dinnerAttending", request: "dinnerRequest" },
} as const;

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const isChild = (guest: InviteGuest) => guest.slotType === "child";
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** "A", "A and B" or "A, B and C". */
const listed = (items: string[]) =>
    items.length < 3 ? items.join(" and ") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const eventList = (events: GeneralEventKey[]) => events.map((event) => eventWords[event]).join(" and ");

/** "2 adults and 1 child" */
function headCount(guests: InviteGuest[]) {
    const children = guests.filter(isChild).length;
    const adults = guests.length - children;
    return [adults ? plural(adults, "adult") : "", children ? plural(children, "child", "children") : ""]
        .filter(Boolean)
        .join(" and ");
}

type RequestGroup = { events: GeneralEventKey[]; guests: InviteGuest[] };

/** The requested events, those asked for by the same people put together. */
function requestGroups(request: OverviewRequest, row: LinkRow): RequestGroup[] {
    const groups = new Map<string, RequestGroup>();
    for (const event of eventKeys) {
        const ids = new Set(request.items.filter((item) => item.event === event).map((item) => item.guestId));
        const guests = row.guests.filter((guest) => ids.has(guest.id));
        if (!guests.length) continue;
        const key = guests.map((guest) => guest.id).join();
        const group = groups.get(key);
        if (group) group.events.push(event);
        else groups.set(key, { events: [event], guests });
    }
    return [...groups.values()];
}

/** "Dinner seat for Noah, age 6" or "Lunch and dinner for 2 adults", one line per group of people. */
export function requestLines(request: OverviewRequest, row: LinkRow): string[] {
    return requestGroups(request, row).map(({ events, guests }) => {
        const [only] = guests;
        if (guests.length > 1) return `${capitalise(eventList(events))} for ${headCount(guests)}`;
        const age = isChild(only) && only.childAge != null ? `, age ${only.childAge}` : "";
        const seat = events.length > 1 ? "seats" : "seat";
        return `${capitalise(eventList(events))} ${seat} for ${getGuestDisplayName(only)}${age}`;
    });
}

/** Who on the invite already has a place, such as "Both are confirmed for lunch". */
export function partyLine(request: OverviewRequest, row: LinkRow): string {
    const requested = new Set(request.items.map((item) => item.guestId));
    const groups = new Map<string, RequestGroup>();
    for (const event of eventKeys) {
        const guests = row.guests.filter((guest) => guest[fields[event].attending]);
        if (!guests.length) continue;
        const key = guests.map((guest) => guest.id).join();
        const group = groups.get(key);
        if (group) group.events.push(event);
        else groups.set(key, { events: [event], guests });
    }
    if (!groups.size) return "Nothing is confirmed yet";
    const parts = [...groups.values()].map(({ events, guests }, index) => {
        const sameParty = guests.length === requested.size && guests.every((guest) => requested.has(guest.id));
        let who = headCount(guests);
        if (guests.length === 1) who = getGuestDisplayName(guests[0]);
        else if (sameParty) who = guests.length === 2 ? "Both" : `All ${guests.length}`;
        const verb = index > 0 ? "" : guests.length === 1 ? " is confirmed" : " are confirmed";
        return `${who}${verb} for ${eventList(events)}`;
    });
    return parts.join("; ");
}

/** The seats left at each requested event, and by how many approving would go past the limit. */
export function seatsLeftLines(request: OverviewRequest, link: OverviewLink): string[] {
    return eventKeys.flatMap((event) => {
        const asked = request.items.filter((item) => item.event === event).length;
        const seats = event === "church" ? link.church : link.dinner;
        if (!asked || !seats) return [];
        const word = eventWords[event];
        if (seats.left === null) return [`No ${word} seat limit`];
        if (seats.left >= asked) return [`${plural(seats.left, `${word} seat`)} left`];
        const over = asked - seats.left;
        if (seats.left <= 0) return [`${capitalise(word)} is full. Approving goes ${over} over`];
        return [`${plural(seats.left, `${word} seat`)} left. Approving goes ${over} over`];
    });
}

/** The ready WhatsApp message offered after a request is approved or declined. */
export function decisionMessage(request: OverviewRequest, row: LinkRow, approved: boolean): string {
    const parts = requestGroups(request, row).map(({ events, guests }) => {
        const self = guests.length === 1 && !guests[0].isPlusOne;
        const who = self ? "you" : guests.length === 1 ? getGuestDisplayName(guests[0]) : headCount(guests);
        return { who, events: eventList(events) };
    });
    if (approved) {
        const saved = parts.map((part) => `${part.events} for ${part.who}`).join(", and ");
        return `Hi ${request.name}, good news: we’ve saved ${saved}. We look forward to seeing you!`;
    }
    const full = parts.map((part) => `${part.who} at ${part.events}`).join(", or ");
    return `Hi ${request.name}, thank you for your reply. We’re sorry, we can’t fit ${full}.`;
}

export type LinkStatus = { kind: "open" | "full" | "closed"; label: string };

export const deadlinePassed = (deadline: string | null, now = Date.now()) =>
    Boolean(deadline) && now >= new Date(deadline ?? "").getTime();

export function linkStatus(link: OverviewLink, rsvpDeadline: string | null): LinkStatus {
    if (link.closedAt || deadlinePassed(rsvpDeadline)) return { kind: "closed", label: "Closed" };
    const full = (seats: OverviewLink["dinner"]) => seats !== null && seats.left !== null && seats.left <= 0;
    if (full(link.dinner)) return { kind: "full", label: "Dinner full" };
    if (full(link.church)) return { kind: "full", label: "Lunch full" };
    return { kind: "open", label: "Open" };
}

/** The message a new link starts with. `{link}` becomes the link when copied. */
export function defaultLinkMessage(rsvpDeadline: string | null): string {
    const by = formatRsvpDeadline(rsvpDeadline);
    return (
        `You’re warmly invited to celebrate our wedding on ${siteConfig.couple.dateLabel}.\n` +
        `Please reply here${by ? ` by ${by}` : ""}: {link}`
    );
}

export function forwardMessage(
    link: Pick<OverviewLink, "message" | "code">,
    siteUrl: string,
    rsvpDeadline: string | null,
): string {
    const message = link.message.trim() || defaultLinkMessage(rsvpDeadline);
    const url = buildInviteLink(siteUrl, link.code);
    return message.includes("{link}") ? message.replaceAll("{link}", url) : `${message}\n${url}`;
}

/** One reply's line in the summary, or null when nobody on it is confirmed. */
function comingLine(row: LinkRow): string | null {
    const coming = row.guests.filter((guest) => guest.churchAttending || guest.dinnerAttending);
    if (!coming.length) return null;
    const adults = coming.filter((guest) => !isChild(guest));
    const children = coming.length - adults.length;
    const kids = children ? plural(children, "child", "children") : "";
    if (!adults.length) return `${row.groupName}: ${kids}`;
    const [first, ...others] = adults.map(getGuestDisplayName);
    const rest = [...others, kids].filter(Boolean);
    return rest.length ? `${first}, with ${rest.join(" and ")}` : first;
}

/** Names and totals to send on. No mobile numbers, and requests are left out. */
export function linkSummary(link: OverviewLink, rows: LinkRow[]): string {
    const replies = rows.filter((row) => row.generalInviteId === link.id);
    const coming = replies.map(comingLine).filter((line): line is string => line !== null);
    const declined = replies
        .filter((row) =>
            row.guests.every(
                (guest) =>
                    !guest.churchAttending && !guest.dinnerAttending && !guest.churchRequest && !guest.dinnerRequest,
            ),
        )
        .map((row) => row.groupName);
    return [
        link.name,
        plural(replies.length, "reply", "replies"),
        `Lunch: ${link.church.confirmed} coming`,
        ...(link.dinner ? [`Dinner: ${link.dinner.confirmed} coming`] : []),
        ...(coming.length ? ["", "Coming", ...coming] : []),
        ...(declined.length ? ["", "Can’t make it", ...declined] : []),
    ].join("\n");
}

function sameWhat({ sameName, sameMobile }: OverviewDuplicate) {
    if (sameName && sameMobile) return "name and mobile number";
    return sameName ? "name" : "mobile number";
}

/** The adults' names as typed, the ones the duplicate check compares (children are left out, as there). */
const adultNames = (row: LinkRow) =>
    row.guests
        .filter((guest) => !isChild(guest))
        .map((guest) => ((guest.isPlusOne ? guest.customName : guest.name) ?? "").trim())
        .filter((name) => nameKey(name));

/** The reply's adults who are also on the other invite, matched as the duplicate check matches them. */
export function sharedNames(reply: LinkRow, other: LinkRow): string[] {
    const theirs = new Set(adultNames(other).map(nameKey));
    return [...new Map(adultNames(reply).map((name) => [nameKey(name), name])).values()].filter((name) =>
        theirs.has(nameKey(name)),
    );
}

/** Whether the one shared name is the main guest's, on the reply or on both. */
function isMain(row: LinkRow, shared: string[]) {
    return shared.length === 1 && nameKey(row.groupName) === nameKey(shared[0]);
}

/** What the compare sheet says the two invites have in common. */
export function duplicateIntro(duplicate: OverviewDuplicate, reply: LinkRow, other: LinkRow): string {
    const shared = duplicate.sameName ? sharedNames(reply, other) : [];
    if (!shared.length) return "These two invites share a mobile number.";
    if (isMain(reply, shared) && isMain(other, shared)) return `Both invites are for ${reply.groupName}.`;
    return `${listed(shared)} ${shared.length === 1 ? "is" : "are"} on both invites.`;
}

/** The card for a reply that may be the same person as another invite. */
export function duplicateLines(duplicate: OverviewDuplicate, reply: LinkRow, other: LinkRow, links: OverviewLink[]) {
    // Named when it isn't the person heading the card, such as a guest they are bringing.
    const shared = duplicate.sameName ? sharedNames(reply, other) : [];
    const who = shared.length && !isMain(reply, shared) ? listed(shared) : "";
    const what = (text: string) => (who ? `${who} ${text}` : capitalise(text));
    const linkName = links.find((link) => link.id === other.generalInviteId)?.name;
    if (other.generalInviteId) {
        return {
            what: what(who ? "may be on two replies" : "may have replied twice"),
            party: `Same ${sameWhat(duplicate)} as a reply on ${linkName ?? "a general link"}`,
        };
    }
    return {
        what: what("may already have a personal invite"),
        party: `Same ${sameWhat(duplicate)} as ${other.category ? `an invite in ${other.category}` : "another invite"}`,
    };
}

/** Where one invite of a pair came from, and where it stands. */
export function inviteSource(row: LinkRow, links: OverviewLink[]): string {
    if (row.generalInviteId) {
        const name = links.find((link) => link.id === row.generalInviteId)?.name;
        return name ? `General reply, ${name}` : "General reply";
    }
    return row.category ? `Personal invite, in ${row.category}` : "Personal invite";
}

export function inviteStanding(row: LinkRow): string {
    const others = row.guests.filter((guest) => guest.isPlusOne);
    const named = others.map((guest) => guest.customName?.trim() ?? "");
    const unnamed = (child: boolean) => others.filter((guest, index) => isChild(guest) === child && !named[index]).length;
    const [guests, children] = [unnamed(false), unnamed(true)];
    const companions = [
        ...named.filter(Boolean),
        ...(guests ? [guests === 1 ? "a guest" : `${guests} guests`] : []),
        ...(children ? [plural(children, "child", "children")] : []),
    ];
    const withThem = companions.length ? `, with ${listed(companions)}` : "";
    const events = (field: "invited" | "attending" | "request") =>
        eventKeys.filter((event) => row.guests.some((guest) => guest[fields[event][field]]));

    if (!row.rsvp) {
        const invited = events("invited");
        const scope = invited.length === 1 ? `${capitalise(eventList(invited))} only` : capitalise(eventList(invited));
        return `No reply yet. ${scope || "Not invited to an event"}${withThem}`;
    }
    const coming = events("attending");
    const asked = eventKeys.filter((event) => row.guests.some((guest) => guest[fields[event].request] === "requested"));
    const waiting = asked.length ? `Waiting for you: ${eventList(asked)}` : "";
    if (!coming.length) return `${waiting || "Can’t make it"}${withThem}`;
    return [`Coming to ${eventList(coming)}${withThem}`, waiting].filter(Boolean).join(". ");
}
