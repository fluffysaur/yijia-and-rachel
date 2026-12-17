import { describe, expect, it } from "vitest";
import {
  buildInviteMessage,
  defaultInviteMessageTemplates,
  formatRsvpDeadline,
  getSendBlockers,
} from "./inviteMessage";
import type { InviteGroup } from "../types/rsvp";
import { demoDinnerEvent as dinnerEvent } from "../data/demo";
import { demoContent } from "../content/wedding";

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

const ceremony = demoContent.ceremony;

const common = {
  ceremony,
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
    expect(message).not.toContain(dinnerEvent.title);
  });

  it("includes dinner details for dinner-invited groups", () => {
    const message = buildInviteMessage({ invite: dinnerInvite, templates: defaultInviteMessageTemplates, ...common });

    expect(message).toContain("Church Wedding Ceremony & Lunch Buffet");
    expect(message).toContain(dinnerEvent.title);
    expect(message).toContain(dinnerEvent.venueName);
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

    expect(message).toContain(
      "Tan Family|Tan Family|rose-gold-1234|https://wedding.test/invite#rose-gold-1234|1 May 2027|",
    );
    expect(message).toContain("Church Wedding Ceremony");
  });

  it("converts markup per app and leaves guest values unchanged", () => {
    const sampleCode = ["a_b_c", "$&", "{password}"].join("-");
    const invite: InviteGroup = { ...baseInvite, groupName: "*Tan* _Co_", invitePassword: sampleCode };
    const input = {
      invite,
      templates: { lunchTemplate: "*Hi* _{inviteName}_ `{password}` {siteUrl}", dinnerTemplate: "x" },
      ...common,
    };

    const link = "https://wedding.test/invite#a_b_c-%24%26-%7Bpassword%7D";
    expect(buildInviteMessage(input)).toBe(`*Hi* _*Tan* _Co__ \`a_b_c-$&-{password}\` ${link}`);
    expect(buildInviteMessage(input, "telegram")).toBe(`**Hi** __*Tan* _Co___ \`a_b_c-$&-{password}\` ${link}`);
    expect(buildInviteMessage(input, "plain")).toBe(`Hi *Tan* _Co_ a_b_c-$&-{password} ${link}`);
  });

  it("gives each guest their personal link through {inviteLink} and {siteUrl}", () => {
    const message = buildInviteMessage({
      invite: { ...baseInvite, invitePassword: " daniel-tan-maple " },
      templates: { lunchTemplate: "{inviteLink} {siteUrl}", dinnerTemplate: "x" },
      ...common,
      siteUrl: "https://wedding.test/",
    });

    expect(message).toBe("https://wedding.test/invite#daniel-tan-maple https://wedding.test/invite#daniel-tan-maple");
  });

  it("default templates lead with the personal link and keep the password as a fallback", () => {
    for (const invite of [baseInvite, dinnerInvite]) {
      const message = buildInviteMessage({ invite, templates: defaultInviteMessageTemplates, ...common });
      expect(message).toContain("https://wedding.test/invite#rose-gold-1234");
      expect(message).toContain("enter the password `rose-gold-1234`");
      expect(message.indexOf("/invite#")).toBeLessThan(message.indexOf("enter the password"));
    }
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
    expect(getSendBlockers({ invite: baseInvite, rsvpDeadline: common.rsvpDeadline, ceremony })).toEqual([]);
  });

  it("blocks a missing or invalid deadline", () => {
    expect(getSendBlockers({ invite: baseInvite, rsvpDeadline: null, ceremony }).map((b) => b.code)).toEqual(["deadline"]);
    expect(getSendBlockers({ invite: baseInvite, rsvpDeadline: "nope", ceremony }).map((b) => b.code)).toEqual(["deadline"]);
  });

  it("blocks every guest while the wedding details have not loaded", () => {
    expect(getSendBlockers({ invite: baseInvite, rsvpDeadline: common.rsvpDeadline }).map((b) => b.code)).toEqual(["details"]);
  });

  it("blocks a dinner guest when dinner details are missing", () => {
    const blockers = getSendBlockers({ invite: dinnerInvite, rsvpDeadline: common.rsvpDeadline, ceremony });
    expect(blockers.map((b) => b.code)).toEqual(["dinnerEvent"]);
    expect(getSendBlockers({ invite: dinnerInvite, rsvpDeadline: common.rsvpDeadline, ceremony, dinnerEvent })).toEqual([]);
    expect(getSendBlockers({ invite: baseInvite, rsvpDeadline: common.rsvpDeadline, ceremony })).toEqual([]);
  });

  it("blocks a missing password", () => {
    const invite = { ...baseInvite, invitePassword: "  " };
    expect(getSendBlockers({ invite, rsvpDeadline: common.rsvpDeadline, ceremony }).map((b) => b.code)).toEqual(["password"]);
  });
});
