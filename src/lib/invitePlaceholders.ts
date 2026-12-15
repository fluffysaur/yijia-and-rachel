export type TemplatePlaceholder = { token: string; label: string };

export function getTemplatePlaceholders(eventToken: "{lunchDetails}" | "{eventDetails}"): TemplatePlaceholder[] {
    return [
        { token: "{inviteName}", label: "Invite name" },
        { token: "{rsvpDeadline}", label: "RSVP deadline" },
        { token: "{inviteLink}", label: "Invite link" },
        { token: "{password}", label: "Password" },
        { token: eventToken, label: "Event details" },
    ];
}
