import type { AdminInviteRow } from "../components/admin/types";

export type InviteStatusKind = "rsvped" | "declined" | "partial" | "invited" | "notInvited";

export const inviteStatusLabels: Record<InviteStatusKind, string> = {
    rsvped: "RSVPed",
    declined: "Declined",
    partial: "Partially replied",
    invited: "Invited",
    notInvited: "Not invited",
};

/**
 * The admin status of one invite. RSVPs can come from the website form or from replies marked in
 * Notion (e.g. a guest who replied by text); a group with only some Notion replies is partial.
 */
export function getInviteStatus(row: Pick<AdminInviteRow, "rsvp" | "invitedAt" | "guests">): InviteStatusKind {
    if (row.rsvp) {
        const attending = row.guests.some((guest) => guest.churchAttending || guest.dinnerAttending);
        return attending ? "rsvped" : "declined";
    }
    if (row.guests.some((guest) => guest.notionRsvpStatus)) return "partial";
    return row.invitedAt ? "invited" : "notInvited";
}

/** The three-way status the invites table shows: a reply (from the site or Notion), still waiting, or not yet invited. */
export type TableStatusKind = "replied" | "waiting" | "notInvited";

export const tableStatusLabels: Record<TableStatusKind, string> = {
    replied: "Replied",
    waiting: "Waiting",
    notInvited: "Not invited",
};

export function getTableStatus(row: Pick<AdminInviteRow, "rsvp" | "invitedAt" | "guests">): TableStatusKind {
    const status = getInviteStatus(row);
    if (status === "notInvited") return "notInvited";
    return status === "invited" ? "waiting" : "replied";
}
