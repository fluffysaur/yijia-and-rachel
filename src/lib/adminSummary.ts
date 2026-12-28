// Keep in sync with api/admin/_lib/adminSummary.js (a test asserts they match).
import { dinnerMealOptions } from "../types/rsvp";
import type { AdminEventSummary, AdminSummary, DinnerMealOption, InviteGuest, RsvpResponse } from "../types/rsvp";
import { normalizeDinnerMealOption } from "./rsvpValidation";

type SummaryGuest = Pick<
    InviteGuest,
    "isPlusOne" | "suggestedName" | "churchInvited" | "dinnerInvited" | "churchAttending" | "dinnerAttending" | "dinnerMeal" | "notionRsvpStatus"
    | "churchRequest" | "dinnerRequest"
>;

export type SummaryRow = {
    rsvp: Pick<RsvpResponse, "id"> | null;
    guests: SummaryGuest[];
};

const emptyEvent = (): AdminEventSummary => ({ invited: 0, attending: 0, declined: 0, awaiting: 0 });

function countEvent(event: AdminEventSummary, invited: boolean, answered: boolean, attending: boolean, isSlot: boolean) {
    if (!invited) return;
    event.invited += 1;
    if (!answered) event.awaiting += 1;
    else if (attending) event.attending += 1;
    // An unused +1/kid slot is spare capacity, not a no.
    else if (!isSlot) event.declined += 1;
}

/**
 * Admin overview counts. A guest's answer is known when their group has an RSVP or when Notion
 * holds a reply for them (a group that replied only in part), so every known yes and no counts.
 */
export function buildAdminSummary(rows: SummaryRow[]): AdminSummary {
    const church = emptyEvent();
    const dinner = emptyEvent();
    const mealCounts = Object.fromEntries(dinnerMealOptions.map((option) => [option, 0])) as Record<
        DinnerMealOption,
        number
    >;
    let repliedGroups = 0;
    let declinedGroups = 0;
    let requestOnlyGroups = 0;
    let nameFixes = 0;

    rows.forEach((row) => {
        // Someone who only asked for a place isn't invited to that event yet, so their guests count nowhere
        // below. An invite with nothing but requests isn't counted as an invite either until one is approved.
        const invited = row.guests.some((guest) => guest.churchInvited || guest.dinnerInvited);
        const asked = row.guests.some((guest) => guest.churchRequest || guest.dinnerRequest);
        const waiting = row.guests.some((guest) => guest.churchRequest === "requested" || guest.dinnerRequest === "requested");
        if (!invited && asked) requestOnlyGroups += 1;
        else if (row.rsvp) {
            repliedGroups += 1;
            if (!waiting && !row.guests.some((guest) => guest.churchAttending || guest.dinnerAttending)) declinedGroups += 1;
        }

        row.guests.forEach((guest) => {
            if (guest.suggestedName) nameFixes += 1;
            const answered = Boolean(row.rsvp || guest.notionRsvpStatus);
            countEvent(church, guest.churchInvited, answered, guest.churchAttending, guest.isPlusOne);
            countEvent(dinner, guest.dinnerInvited, answered, guest.dinnerAttending, guest.isPlusOne);
            if (answered && guest.dinnerInvited && guest.dinnerAttending) {
                mealCounts[normalizeDinnerMealOption(guest.dinnerMeal)] += 1;
            }
        });
    });

    return { totalInviteGroups: rows.length - requestOnlyGroups, repliedGroups, declinedGroups, church, dinner, mealCounts, nameFixes };
}

/** Share of an event's expected answers that are in, from 0 to 1. */
export function eventReplyRatio(event: AdminEventSummary) {
    const answered = event.attending + event.declined;
    const total = answered + event.awaiting;
    return total === 0 ? 0 : answered / total;
}

/** Whole-number share of attending guests who have arrived, or null when nobody is attending. Uncapped. */
export function arrivedPercent(arrived: number, attending: number) {
    return attending === 0 ? null : Math.round((arrived / attending) * 100);
}

export type ResponseTally = { responded: number; total: number; coming: number; declined: number };

/** Invites tally: a group has responded once it replied, and is coming unless every guest declined. */
export function inviteResponseTally(summary: Pick<AdminSummary, "totalInviteGroups" | "repliedGroups" | "declinedGroups">): ResponseTally {
    const { totalInviteGroups, repliedGroups, declinedGroups } = summary;
    return {
        responded: repliedGroups,
        total: totalInviteGroups,
        coming: Math.max(0, repliedGroups - declinedGroups),
        declined: declinedGroups,
    };
}

/** Church or dinner tally: responses are yes plus no, out of everyone invited. */
export function eventResponseTally(event: AdminEventSummary): ResponseTally {
    return {
        responded: event.attending + event.declined,
        total: event.invited,
        coming: event.attending,
        declined: event.declined,
    };
}
