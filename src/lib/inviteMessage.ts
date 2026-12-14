import { siteContent } from "../content/wedding";
import { getInviteName, type InviteGroup, type InviteMessageTemplates } from "../types/rsvp";
import type { EventDetails } from "../types/wedding";

export const defaultInviteMessageTemplates: InviteMessageTemplates = {
  lunchTemplate: [
    "Dear {inviteName}, you are invited to our wedding ceremony and lunch!",
    "",
    "{lunchDetails}",
    "",
    "Please RSVP on our wedding site by {rsvpDeadline}:",
    "{siteUrl}",
    "",
    "Your wedding site password is: {password}",
    "",
    "Please reply here if you have any questions."
  ].join("\n"),
  dinnerTemplate: [
    "Dear {inviteName}, you are invited to our wedding ceremony, lunch, and dinner banquet!",
    "",
    "{eventDetails}",
    "",
    "Please RSVP on our wedding site by {rsvpDeadline}:",
    "{siteUrl}",
    "",
    "Your wedding site password is: {password}",
    "",
    "Please reply here if you have any questions."
  ].join("\n"),
  saveTheDateTemplate: [
    "Dear {inviteName}, please save the date for Yi Jia & Rachel's wedding on {weddingDate}!",
    "",
    "Save the date link:",
    "{saveTheDateUrl}",
    "",
    "Formal invitation and RSVP details to follow."
  ].join("\n"),
  saveTheDateUrl: ""
};

export function hasDinnerInvite(invite: Pick<InviteGroup, "guests">) {
  return invite.guests.some((guest) => guest.dinnerInvited);
}

function formatEventDetails(event: EventDetails | undefined) {
  if (!event) return "Details TBC";

  return [
    event.title,
    `${siteContent.couple.dateLabel}, ${event.startTime} - ${event.endTime}`,
    event.venueName,
    event.address
  ].join("\n");
}

export function formatRsvpDeadline(value: string | null) {
  if (!value) return "TBC";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "TBC";

  return new Intl.DateTimeFormat("en-SG", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  }).format(date);
}

export function buildInviteMessage(input: {
  invite: InviteGroup;
  templates: InviteMessageTemplates;
  siteUrl: string;
  rsvpDeadline: string | null;
  // From the signed-in session; dinner details are not bundled with the site.
  dinnerEvent?: EventDetails | null;
  messageType?: "invite" | "saveTheDate";
}) {
  const lunchDetails = formatEventDetails(siteContent.ceremony);
  const dinnerDetails = hasDinnerInvite(input.invite) ? formatEventDetails(input.dinnerEvent ?? undefined) : "";
  const eventDetails = [lunchDetails, dinnerDetails].filter(Boolean).join("\n\n");
  const isSaveTheDate = input.messageType === "saveTheDate";
  const template = isSaveTheDate
    ? input.templates.saveTheDateTemplate || defaultInviteMessageTemplates.saveTheDateTemplate
    : hasDinnerInvite(input.invite)
      ? input.templates.dinnerTemplate
      : input.templates.lunchTemplate;
  const saveTheDateUrl = input.templates.saveTheDateUrl?.trim() || input.siteUrl;
  const weddingDate = siteContent.couple.dateLabel;
  const inviteName = getInviteName(input.invite);
  const replacements: Record<string, string> = {
    inviteName,
    // The old name for {inviteName}; saved templates still use it.
    groupName: inviteName,
    password: input.invite.invitePassword?.trim() || "TBC",
    siteUrl: input.siteUrl,
    saveTheDateUrl,
    weddingDate,
    rsvpDeadline: formatRsvpDeadline(input.rsvpDeadline),
    lunchDetails,
    dinnerDetails,
    eventDetails
  };

  return Object.entries(replacements).reduce(
    (message, [key, value]) => message.replaceAll(`{${key}}`, value),
    template
  );
}
