// Demo mode's general links, kept in this browser. The rules are the server's (generalReply.ts).
import type { GeneralInvite, GeneralReply, GuestGeneralInvite } from "../types/generalInvite";
import type { InviteGroup } from "../types/rsvp";
import { cleanMobile, planReply, type PlannedPerson } from "./generalReply";
import { normalizeInvitePassword } from "./invitePassword";

export const demoGeneralInvitesStorageKey = "wedding-demo-general-invites";
const demoSubmissionsStorageKey = "wedding-demo-general-submissions";

export const generalReplyMessages = {
    closed: "This invite link is closed. Please contact us if you'd like to join.",
    missing: "This invite link no longer works. Please ask for a new one.",
};

function read<T>(key: string, fallback: T): T {
    try {
        return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
    } catch {
        return fallback;
    }
}

export function readDemoGeneralInvites(): GeneralInvite[] {
    return read<GeneralInvite[]>(demoGeneralInvitesStorageKey, []);
}

export function writeDemoGeneralInvites(links: GeneralInvite[]) {
    localStorage.setItem(demoGeneralInvitesStorageKey, JSON.stringify(links));
}

export function findDemoGeneralInvite(normalizedCode: string): GeneralInvite | undefined {
    if (!normalizedCode) return undefined;
    return readDemoGeneralInvites().find((link) => normalizeInvitePassword(link.code) === normalizedCode);
}

/** The invite an earlier send of the same reply created. */
export function readDemoSubmission(submissionKey: string): string | undefined {
    return read<Record<string, string>>(demoSubmissionsStorageKey, {})[submissionKey];
}

export function saveDemoSubmission(submissionKey: string, inviteGroupId: string) {
    const saved = read<Record<string, string>>(demoSubmissionsStorageKey, {});
    localStorage.setItem(demoSubmissionsStorageKey, JSON.stringify({ ...saved, [submissionKey]: inviteGroupId }));
}

function countSeats(generalInviteId: string, invites: InviteGroup[]) {
    const guests = invites.filter((invite) => invite.generalInviteId === generalInviteId).flatMap((invite) => invite.guests);
    return {
        church: guests.filter((guest) => guest.churchAttending).length,
        dinner: guests.filter((guest) => guest.dinnerAttending).length,
    };
}

export function readDemoGuestGeneralInvite(
    generalInviteId: string,
    invites: InviteGroup[],
    rsvpDeadline: string | null,
): GuestGeneralInvite | null {
    const link = readDemoGeneralInvites().find((item) => item.id === generalInviteId);
    if (!link) return null;
    const seats = countSeats(link.id, invites);
    const left = (limit: number | null, taken: number) => (limit === null ? null : Math.max(0, limit - taken));
    return {
        id: link.id,
        includesDinner: link.includesDinner,
        extraAdults: link.extraAdults,
        churchChildren: link.churchChildren,
        dinnerChildren: link.dinnerChildren,
        seatsLeft: {
            church: left(link.churchSeatLimit, seats.church),
            dinner: link.includesDinner ? left(link.dinnerSeatLimit, seats.dinner) : null,
        },
        closed: link.closedAt !== null,
        deadlinePassed: Boolean(rsvpDeadline) && Date.now() >= new Date(rsvpDeadline ?? "").getTime(),
    };
}

/** Work out a new reply (`existing` null) or an edit, throwing the message a guest would see. */
export function planDemoReply(
    generalInviteId: string,
    invites: InviteGroup[],
    existing: InviteGroup | null,
    reply: GeneralReply,
): { link: GeneralInvite; people: PlannedPerson[]; mobile: string | null | undefined } {
    const link = readDemoGeneralInvites().find((item) => item.id === generalInviteId);
    if (!link) throw new Error(generalReplyMessages.missing);
    if (!existing && link.closedAt) throw new Error(generalReplyMessages.closed);
    const mobile = cleanMobile(reply.mobile);
    if (mobile === undefined) throw new Error("Please check the mobile number, or leave it empty.");
    const plan = planReply({ link, seats: countSeats(link.id, invites), current: existing?.guests ?? [], reply });
    if (plan.error !== undefined) throw new Error(plan.error);
    return { link, people: plan.people, mobile: reply.mobile === undefined ? undefined : mobile };
}
