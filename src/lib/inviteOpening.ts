import { eventsForSession, type AccessRole } from "./access";
import type { InviteGroup, InviteWithRsvp, RsvpResponse } from "../types/rsvp";
import { getInviteName } from "../types/rsvp";
import type { EventDetails, SiteContent } from "../types/wedding";

/**
 * When each step of the envelope opening starts, in ms after the seal is tapped.
 * Keep in sync with the delays in `src/components/invite/inviteEnvelope.css`.
 */
export const openingTimeline = {
    /** The seal fades and the "You're invited" line steps aside. */
    seal: 0,
    /** The flap turns up. */
    flap: 600,
    /** The folded note card rises out of the pocket, then rests. */
    rise: 1400,
    /** The envelope glides out of the bottom of the frame. */
    glide: 2700,
    /** The card grows to full size and moves up to make room to open. */
    grow: 3700,
    /** The card unfolds on its crease; petals start falling. */
    unfold: 4500,
    /** The card is open and the buttons have faded in. */
    done: 6300,
} as const;

/** What the envelope and its card show for one invite. */
export type Invitation = {
    /** The invite group's id (or the general link's): what a device remembers an opening by. */
    groupKey: string;
    /** "Alex", "Alex & Sam" or "Alex, Sam & family": written on the folded card's cover. Empty on a general link. */
    addressee: string;
    /** The lunch, then the dinner if this invite is asked to it. */
    events: EventDetails[];
    /** True once the invite has an RSVP, from the site or recorded from Notion. */
    replied: boolean;
};

export function buildInvitation(
    content: Pick<SiteContent, "ceremony" | "dinner">,
    role: AccessRole | null,
    /** A guest on a general link who has not replied yet has no invite to name. */
    invite: InviteWithRsvp | { generalInviteId: string },
): Invitation {
    if ("generalInviteId" in invite) {
        return {
            groupKey: `general:${invite.generalInviteId}`,
            addressee: "",
            events: eventsForSession(content, role),
            replied: false,
        };
    }
    return {
        groupKey: invite.inviteGroup.id,
        addressee: getInviteName(invite.inviteGroup),
        events: eventsForSession(content, role),
        replied: Boolean(invite.rsvp) || Boolean(invite.inviteGroup.hasSubmitted),
    };
}

/** Builds an invite card preview for one admin row from its invited event flags. */
export function buildAdminPreviewInvitation(
    content: Pick<SiteContent, "ceremony" | "dinner">,
    row: InviteGroup & { rsvp?: RsvpResponse | null },
): Invitation {
    const events: EventDetails[] = [];
    if (row.guests.some((guest) => guest.churchInvited)) events.push(content.ceremony);
    if (row.guests.some((guest) => guest.dinnerInvited) && content.dinner) events.push(content.dinner);

    return {
        groupKey: row.id,
        addressee: getInviteName(row),
        events,
        replied: Boolean(row.rsvp) || Boolean(row.hasSubmitted),
    };
}
