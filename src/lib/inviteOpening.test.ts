import { describe, expect, it } from "vitest";
import { demoContent } from "../content/wedding";
import type { InviteGroup, InviteGuest } from "../types/rsvp";
import type { EventDetails } from "../types/wedding";
import { buildAdminPreviewInvitation, buildInvitation } from "./inviteOpening";

const guest = (patch: Partial<InviteGuest>) => ({ isPlusOne: false, customName: null, ...patch }) as InviteGuest;

const inviteGroup = {
    id: "g-1",
    groupName: "Alex Lim",
    guests: [guest({ name: "Alex Lim" }), guest({ isPlusOne: true, slotType: "child", name: "Child" })],
} as InviteGroup;

const dinner = { ...demoContent.ceremony, id: "dinner", label: "Evening" } as EventDetails;
const content = { ceremony: demoContent.ceremony, dinner };
const lunchContent = { ceremony: demoContent.ceremony, dinner: null };

describe("buildInvitation", () => {
    it("addresses the envelope and lists only the lunch for a lunch invite", () => {
        expect(buildInvitation(lunchContent, "lunch", { inviteGroup, rsvp: null })).toEqual({
            groupKey: "g-1",
            addressee: "Alex Lim & family",
            events: [demoContent.ceremony],
            replied: false,
        });
    });

    it("adds the dinner for a dinner-level role", () => {
        expect(buildInvitation(content, "full", { inviteGroup, rsvp: null }).events).toEqual([demoContent.ceremony, dinner]);
    });

    it("keeps the dinner off a lunch role even if the content carries it", () => {
        expect(buildInvitation(content, "lunch", { inviteGroup, rsvp: null }).events).toEqual([demoContent.ceremony]);
    });

    it("counts an RSVP recorded on the site or from Notion as replied", () => {
        expect(buildInvitation(lunchContent, "lunch", { inviteGroup: { ...inviteGroup, hasSubmitted: true }, rsvp: null }).replied).toBe(
            true,
        );
    });
});

describe("buildAdminPreviewInvitation", () => {
    it("includes only ceremony when guests are church-invited only", () => {
        const row = {
            ...inviteGroup,
            guests: [guest({ name: "Alex Lim", churchInvited: true, dinnerInvited: false })],
            rsvp: null,
        };
        expect(buildAdminPreviewInvitation(content, row)).toEqual({
            groupKey: "g-1",
            addressee: "Alex Lim",
            events: [demoContent.ceremony],
            replied: false,
        });
    });

    it("includes both ceremony and dinner when guests are invited to both", () => {
        const row = {
            ...inviteGroup,
            guests: [
                guest({ name: "Alex Lim", churchInvited: true, dinnerInvited: false }),
                guest({ name: "Sam Lim", churchInvited: false, dinnerInvited: true }),
            ],
            rsvp: null,
        };
        expect(buildAdminPreviewInvitation(content, row).events).toEqual([demoContent.ceremony, dinner]);
    });

    it("includes only dinner when guests are dinner-invited only", () => {
        const row = {
            ...inviteGroup,
            guests: [guest({ name: "Alex Lim", churchInvited: false, dinnerInvited: true })],
            rsvp: null,
        };
        expect(buildAdminPreviewInvitation(content, row).events).toEqual([dinner]);
    });

    it("omits dinner if content has no dinner event", () => {
        const row = {
            ...inviteGroup,
            guests: [guest({ name: "Alex Lim", churchInvited: true, dinnerInvited: true })],
            rsvp: null,
        };
        expect(buildAdminPreviewInvitation(lunchContent, row).events).toEqual([demoContent.ceremony]);
    });

    it("returns an empty events list when neither event is assigned", () => {
        const row = {
            ...inviteGroup,
            guests: [guest({ name: "Alex Lim", churchInvited: false, dinnerInvited: false })],
            rsvp: null,
        };
        expect(buildAdminPreviewInvitation(content, row).events).toEqual([]);
    });

    it("marks replied true when rsvp exists or hasSubmitted is set", () => {
        const withHasSubmitted = {
            ...inviteGroup,
            hasSubmitted: true,
            guests: [guest({ name: "Alex Lim", churchInvited: true, dinnerInvited: false })],
            rsvp: null,
        };
        const withRsvp = {
            ...inviteGroup,
            hasSubmitted: false,
            guests: [guest({ name: "Alex Lim", churchInvited: true, dinnerInvited: false })],
            rsvp: { id: "r-1" } as never,
        };
        expect(buildAdminPreviewInvitation(content, withHasSubmitted).replied).toBe(true);
        expect(buildAdminPreviewInvitation(content, withRsvp).replied).toBe(true);
    });
});
