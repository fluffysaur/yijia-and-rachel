import { describe, expect, it } from "vitest";
import { siteContent } from "../content/wedding";
import type { InviteGroup, InviteGuest } from "../types/rsvp";
import type { EventDetails } from "../types/wedding";
import type { AccessSession } from "./access";
import { buildInvitation } from "./inviteOpening";

const guest = (patch: Partial<InviteGuest>) => ({ isPlusOne: false, customName: null, ...patch }) as InviteGuest;

const inviteGroup = {
    id: "g-1",
    groupName: "Alex Lim",
    guests: [guest({ name: "Alex Lim" }), guest({ isPlusOne: true, slotType: "child", name: "Child" })],
} as InviteGroup;

const lunchSession: AccessSession = { role: "lunch", expiresAt: 1, token: "t", inviteGroupId: "g-1" };
const dinnerEvent = { ...siteContent.ceremony, id: "dinner", label: "Evening" } as EventDetails;

describe("buildInvitation", () => {
    it("addresses the envelope and lists only the lunch for a lunch invite", () => {
        expect(buildInvitation(lunchSession, { inviteGroup, rsvp: null })).toEqual({
            addressee: "Alex Lim & family",
            events: [siteContent.ceremony],
            replied: false,
        });
    });

    it("adds the dinner the session carries", () => {
        const invitation = buildInvitation({ ...lunchSession, role: "full", dinnerEvent }, { inviteGroup, rsvp: null });
        expect(invitation.events).toEqual([siteContent.ceremony, dinnerEvent]);
    });

    it("counts an RSVP recorded on the site or from Notion as replied", () => {
        expect(buildInvitation(lunchSession, { inviteGroup: { ...inviteGroup, hasSubmitted: true }, rsvp: null }).replied).toBe(
            true,
        );
    });
});
