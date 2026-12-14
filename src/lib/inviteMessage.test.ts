import { describe, expect, it } from "vitest";
import {
  buildInviteMessage,
  defaultInviteMessageTemplates,
  formatRsvpDeadline,
  getSendBlockers,
} from "./inviteMessage";
import type { InviteGroup } from "../types/rsvp";
import type { EventDetails } from "../types/wedding";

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

const dinnerEvent: EventDetails = {
  id: "dinner",
  title: "Dinner Banquet",
  date: "1 January 2030",
  startTime: "6:00 PM",
  endTime: "9:00 PM",
  venueName: "Example Hall",
  address: "1 Sample Road",
  attire: "",
  description: "",
  mapUrl: "",
  mapEmbedUrl: "",
};

const common = {
  dinnerEvent,
  siteUrl: "https://wedding.test",
  rsvpDeadline: "2027-05-01T10:00:00.000Z",
};

const dinnerInvite: InviteGroup = {
  ...baseInvite,
  guests: baseInvite.guests.map((g, i) => (i === 0 ? { ...g, dinnerInvited: true } : g)),
};

describe("invite message generator", () => {
  it("omits dinner details for lunch-only groups", () => {
    const message = buildInviteMessage({ invite: baseInvite, templates: defaultInviteMessageTemplates, ...common });

    expect(message).toContain("Dear Tan Family");
    expect(message).toContain("Church Wedding Ceremony & Lunch Buffet");
    expect(message).not.toContain("Dinner Banquet");
  });

  it("includes dinner details for dinner-invited groups", () => {
    const message = buildInviteMessage({ invite: dinnerInvite, templates: defaultInviteMessageTemplates, ...common });

    expect(message).toContain("Church Wedding Ceremony & Lunch Buffet");
    expect(message).toContain("Dinner Banquet");
    expect(message).toContain("Example Hall");
  });

  it("replaces placeholders; {groupName} equals {inviteName}", () => {
    const message = buildInviteMessage({
      invite: baseInvite,
      templates: {
        lunchTemplate: "{inviteName}|{groupName}|{password}|{siteUrl}|{rsvpDeadline}|{lunchDetails}",
        dinnerTemplate: "{eventDetails}",
      },
      ...common,
    });

    expect(message).toContain("Tan Family|Tan Family|rose-gold-1234|https://wedding.test|1 May 2027|");
    expect(message).toContain("Church Wedding Ceremony");
  });

  it("converts markup per app and leaves guest values unchanged", () => {
    const invite: InviteGroup = { ...baseInvite, groupName: "*Tan* _Co_", invitePassword: "a_b_c-$&-{password}" };
    const input = {
      invite,
      templates: { lunchTemplate: "*Hi* _{inviteName}_ `{password}` {siteUrl}", dinnerTemplate: "x" },
      ...common,
    };

    expect(buildInviteMessage(input)).toBe("*Hi* _*Tan* _Co__ `a_b_c-$&-{password}` https://wedding.test");
    expect(buildInviteMessage(input, "telegram")).toBe(
      "**Hi** __*Tan* _Co___ `a_b_c-$&-{password}` https://wedding.test",
    );
    expect(buildInviteMessage(input, "plain")).toBe("Hi *Tan* _Co_ a_b_c-$&-{password} https://wedding.test");
  });

  it("uses a per-message template override when given", () => {
    expect(buildInviteMessage({ invite: baseInvite, templates: defaultInviteMessageTemplates, template: "Hi {groupName}", ...common })).toBe(
      "Hi Tan Family",
    );
  });

  it("default templates have no save-the-date and no TBC", () => {
    for (const invite of [baseInvite, dinnerInvite]) {
      const message = buildInviteMessage({ invite, templates: defaultInviteMessageTemplates, ...common });
      expect(message).not.toMatch(/TBC|save the date|\{/i);
      expect(message).toContain("rose-gold-1234");
      expect(message).toContain("1 May 2027");
    }
  });
});

describe("RSVP deadline", () => {
  it("is a Singapore date regardless of the machine time zone", () => {
    expect(formatRsvpDeadline("2027-04-30T16:30:00Z")).toBe("1 May 2027");
    expect(formatRsvpDeadline("2027-04-30T15:30:00Z")).toBe("30 April 2027");
  });

  it("is null when missing or invalid", () => {
    expect(formatRsvpDeadline(null)).toBeNull();
    expect(formatRsvpDeadline("nonsense")).toBeNull();
  });
});

describe("getSendBlockers", () => {
  it("is empty when deadline and password are set", () => {
    expect(getSendBlockers({ invite: baseInvite, rsvpDeadline: common.rsvpDeadline })).toEqual([]);
  });

  it("blocks a missing or invalid deadline", () => {
    expect(getSendBlockers({ invite: baseInvite, rsvpDeadline: null }).map((b) => b.code)).toEqual(["deadline"]);
    expect(getSendBlockers({ invite: baseInvite, rsvpDeadline: "nope" }).map((b) => b.code)).toEqual(["deadline"]);
  });

  it("blocks a dinner guest when dinner details are missing", () => {
    const blockers = getSendBlockers({ invite: dinnerInvite, rsvpDeadline: common.rsvpDeadline });
    expect(blockers.map((b) => b.code)).toEqual(["dinnerEvent"]);
    expect(getSendBlockers({ invite: dinnerInvite, rsvpDeadline: common.rsvpDeadline, dinnerEvent })).toEqual([]);
    expect(getSendBlockers({ invite: baseInvite, rsvpDeadline: common.rsvpDeadline })).toEqual([]);
  });

  it("blocks a missing password", () => {
    const invite = { ...baseInvite, invitePassword: "  " };
    expect(getSendBlockers({ invite, rsvpDeadline: common.rsvpDeadline }).map((b) => b.code)).toEqual(["password"]);
  });
});
