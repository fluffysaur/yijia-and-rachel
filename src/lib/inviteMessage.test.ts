import { describe, expect, it } from "vitest";
import { buildInviteMessage, defaultInviteMessageTemplates } from "./inviteMessage";
import type { InviteGroup } from "../types/rsvp";
import { demoDinnerEvent } from "../data/demo";

const baseInvite: InviteGroup = {
  id: "invite-1",
  groupName: "Tan Family",
  invitePassword: "rose-gold-1234",
  guests: [
    {
      id: "g-1",
      sortOrder: 0,
      name: "Daniel Tan",
      isPlusOne: false,
      customName: null,
      churchInvited: true,
      dinnerInvited: false,
      churchAttending: false,
      dinnerAttending: false,
      dinnerMeal: "Standard (Chinese Banquet)",
      dietaryPreference: "",
      remarks: "",
      churchCheckedIn: false,
      dinnerCheckedIn: false,
    },
    {
      id: "g-2",
      sortOrder: 1,
      name: "Grace Tan",
      isPlusOne: false,
      customName: null,
      churchInvited: true,
      dinnerInvited: false,
      churchAttending: false,
      dinnerAttending: false,
      dinnerMeal: "Standard (Chinese Banquet)",
      dietaryPreference: "",
      remarks: "",
      churchCheckedIn: false,
      dinnerCheckedIn: false,
    },
  ],
  notes: null,
};

describe("invite message generator", () => {
  it("omits dinner details for lunch-only groups", () => {
    const message = buildInviteMessage({
      invite: baseInvite,
      templates: defaultInviteMessageTemplates,
      siteUrl: "https://wedding.test",
      rsvpDeadline: "2027-05-01T10:00:00.000Z",
      dinnerEvent: demoDinnerEvent,
    });

    expect(message).toContain("Dear Tan Family");
    expect(message).toContain("Church Wedding Ceremony & Lunch Buffet");
    expect(message).not.toContain(demoDinnerEvent.title);
  });

  it("includes dinner details for dinner-invited groups", () => {
    const message = buildInviteMessage({
      invite: {
        ...baseInvite,
        guests: baseInvite.guests.map((g, i) => (i === 0 ? { ...g, dinnerInvited: true } : g)),
      },
      templates: defaultInviteMessageTemplates,
      siteUrl: "https://wedding.test",
      rsvpDeadline: "2027-05-01T10:00:00.000Z",
      dinnerEvent: demoDinnerEvent,
    });

    expect(message).toContain("Church Wedding Ceremony & Lunch Buffet");
    expect(message).toContain(demoDinnerEvent.title);
    expect(message).toContain(demoDinnerEvent.venueName);
  });

  it("shows Details TBC for dinner invitees when the session has no dinner event", () => {
    const message = buildInviteMessage({
      invite: {
        ...baseInvite,
        guests: baseInvite.guests.map((g, i) => (i === 0 ? { ...g, dinnerInvited: true } : g)),
      },
      templates: defaultInviteMessageTemplates,
      siteUrl: "https://wedding.test",
      rsvpDeadline: null,
      dinnerEvent: null,
    });

    expect(message).toContain("Details TBC");
  });

  it("replaces placeholders and uses TBC for missing deadline", () => {
    const message = buildInviteMessage({
      invite: baseInvite,
      templates: {
        lunchTemplate: "{inviteName}|{groupName}|{password}|{siteUrl}|{rsvpDeadline}|{lunchDetails}",
        dinnerTemplate: "{eventDetails}",
        saveTheDateTemplate: "{groupName}|{saveTheDateUrl}",
      },
      siteUrl: "https://wedding.test",
      rsvpDeadline: null,
    });

    expect(message).toContain("Tan Family|Tan Family|rose-gold-1234|https://wedding.test|TBC|Church Wedding Ceremony");
    expect(message).not.toContain("Name}");
  });

  it("generates save the date message with default siteUrl when saveTheDateUrl is not set", () => {
    const message = buildInviteMessage({
      invite: baseInvite,
      templates: defaultInviteMessageTemplates,
      siteUrl: "https://wedding.test",
      rsvpDeadline: null,
      messageType: "saveTheDate",
    });

    expect(message).toContain("Dear Tan Family, please save the date for Yi Jia & Rachel's wedding on 19 June 2027!");
    expect(message).toContain("https://wedding.test");
    expect(message).toContain("Formal invitation and RSVP details to follow.");
  });

  it("generates save the date message with custom saveTheDateUrl when provided", () => {
    const message = buildInviteMessage({
      invite: baseInvite,
      templates: {
        ...defaultInviteMessageTemplates,
        saveTheDateUrl: "https://custom-savethedate.link",
      },
      siteUrl: "https://wedding.test",
      rsvpDeadline: null,
      messageType: "saveTheDate",
    });

    expect(message).toContain("Dear Tan Family, please save the date");
    expect(message).toContain("https://custom-savethedate.link");
  });
});
