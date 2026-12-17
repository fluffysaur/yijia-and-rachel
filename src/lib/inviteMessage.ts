import { siteConfig } from "../content/siteConfig";
import { buildInviteLink } from "./inviteLink";
import { getInviteName, type InviteGroup, type InviteMessageTemplates } from "../types/rsvp";
import type { EventDetails } from "../types/wedding";
import {
    fillInviteSegments,
    parseInviteTemplate,
    toPlainText,
    toTelegramText,
    toWhatsAppText,
    type InviteSegment,
} from "./inviteFormat";

export const defaultInviteMessageTemplates: InviteMessageTemplates = {
    lunchTemplate: [
        "Dear {inviteName},",
        "",
        "We are getting married and would love for you to celebrate with us at our wedding ceremony and lunch.",
        "",
        "{lunchDetails}",
        "",
        "Please let us know if you can make it by {rsvpDeadline}. Open your invitation here:",
        "{inviteLink}",
        "",
        "If the link doesn't open, enter the password `{password}` on our wedding site.",
        "",
        "If you have any questions, just reply here. We hope to see you there!",
        "",
        "Yi Jia & Rachel",
    ].join("\n"),
    dinnerTemplate: [
        "Dear {inviteName},",
        "",
        "We are getting married and would love for you to celebrate with us at our wedding ceremony, lunch and dinner banquet.",
        "",
        "{eventDetails}",
        "",
        "Please let us know if you can make it by {rsvpDeadline}. Open your invitation here:",
        "{inviteLink}",
        "",
        "If the link doesn't open, enter the password `{password}` on our wedding site.",
        "",
        "If you have any questions, just reply here. We hope to see you there!",
        "",
        "Yi Jia & Rachel",
    ].join("\n"),
};

export function hasDinnerInvite(invite: Pick<InviteGroup, "guests">) {
    return invite.guests.some((guest) => guest.dinnerInvited);
}

function formatEventDetails(event: EventDetails | undefined) {
    if (!event) return "";

    return [
        `*${event.title}*`,
        `${siteConfig.couple.dateLabel}, ${event.startTime} - ${event.endTime}`,
        event.venueName,
        event.address,
    ].join("\n");
}

/** The RSVP deadline as a date only, in Singapore time. Null when missing or invalid. */
export function formatRsvpDeadline(value: string | null) {
    if (!value) return null;

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;

    return new Intl.DateTimeFormat("en-SG", {
        timeZone: "Asia/Singapore",
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(date);
}

export type SendBlocker = {
    code: "deadline" | "password" | "details" | "dinnerEvent";
    message: string;
};

/** Problems that must stop a send. Empty means the message is safe to send. */
export function getSendBlockers(input: {
    invite: Pick<InviteGroup, "invitePassword" | "guests">;
    rsvpDeadline: string | null;
    ceremony?: EventDetails | null;
    dinnerEvent?: EventDetails | null;
}) {
    const blockers: SendBlocker[] = [];
    if (!formatRsvpDeadline(input.rsvpDeadline)) {
        blockers.push({ code: "deadline", message: "Set the RSVP deadline in Settings before sending." });
    }
    if (!input.invite.invitePassword?.trim()) {
        blockers.push({ code: "password", message: "This invite has no password yet. Add one before sending." });
    }
    if (!input.ceremony) {
        blockers.push({ code: "details", message: "The wedding details have not loaded yet. Reload the page and try again." });
    } else if (hasDinnerInvite(input.invite) && !input.dinnerEvent) {
        blockers.push({ code: "dinnerEvent", message: "The dinner details have not loaded yet. Reload the page and try again." });
    }
    return blockers;
}

export type InviteMessageInput = {
    invite: InviteGroup;
    templates: InviteMessageTemplates;
    /** Site origin, e.g. https://example.com. Each guest's personal link is built from it. */
    siteUrl: string;
    rsvpDeadline: string | null;
    /** The lunch details, from the site content. */
    ceremony?: EventDetails | null;
    /** Dinner details, from the site content. Needed when the guest is invited to dinner. */
    dinnerEvent?: EventDetails | null;
    /** Wording for this one message instead of the saved template; placeholders still apply. */
    template?: string;
};

/** The finished message as styled segments, for on-screen preview and for conversion. */
export function buildInviteSegments(input: InviteMessageInput): InviteSegment[] {
    const lunchDetails = formatEventDetails(input.ceremony ?? undefined);
    const dinnerDetails = hasDinnerInvite(input.invite) ? formatEventDetails(input.dinnerEvent ?? undefined) : "";
    const eventDetails = [lunchDetails, dinnerDetails].filter(Boolean).join("\n\n");
    const template =
        input.template ?? (hasDinnerInvite(input.invite) ? input.templates.dinnerTemplate : input.templates.lunchTemplate);

    // Code-generated blocks go in before parsing so their markup is converted; guest values go in after.
    const codeBlocks: Record<string, string> = {
        weddingDate: siteConfig.couple.dateLabel,
        lunchDetails,
        dinnerDetails,
        eventDetails,
    };
    const withBlocks = template.replace(/\{(\w+)\}/g, (whole, key: string) =>
        Object.hasOwn(codeBlocks, key) ? codeBlocks[key] : whole,
    );

    const inviteName = getInviteName(input.invite);
    const password = input.invite.invitePassword?.trim() ?? "";
    const inviteLink = buildInviteLink(input.siteUrl, password);
    return fillInviteSegments(parseInviteTemplate(withBlocks), {
        inviteName,
        // The old name for {inviteName}; saved templates still use it.
        groupName: inviteName,
        password,
        inviteLink,
        // Saved templates use {siteUrl}; it now gives the personal link too.
        siteUrl: inviteLink,
        rsvpDeadline: formatRsvpDeadline(input.rsvpDeadline) ?? "(RSVP deadline not set)",
    });
}

export type InviteMessageFormat = "whatsapp" | "telegram" | "plain";

export function buildInviteMessage(input: InviteMessageInput, format: InviteMessageFormat = "whatsapp") {
    const segments = buildInviteSegments(input);
    if (format === "telegram") return toTelegramText(segments);
    if (format === "plain") return toPlainText(segments);
    return toWhatsAppText(segments);
}
