import { describe, expect, it } from "vitest";
import { demoContent } from "../content/wedding";
import type { InviteGroup, InviteGuest } from "../types/rsvp";
import type { EventDetails } from "../types/wedding";
import { buildInvitation } from "./inviteOpening";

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
