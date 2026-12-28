import { describe, expect, it } from "vitest";
import type { InviteGuest, RsvpResponse } from "../types/rsvp";
import { getInviteStatus, getTableStatus } from "./inviteStatus";

const guest = (overrides: Partial<InviteGuest> = {}) =>
    ({ churchAttending: false, dinnerAttending: false, notionRsvpStatus: null, ...overrides }) as InviteGuest;
const rsvp = { id: "r1" } as RsvpResponse;

describe("getInviteStatus", () => {
    it("is RSVPed when an RSVP has someone attending", () => {
        expect(getInviteStatus({ rsvp, invitedAt: null, guests: [guest({ dinnerAttending: true }), guest()] })).toBe("rsvped");
    });

    it("is Declined when an RSVP has nobody attending", () => {
        expect(getInviteStatus({ rsvp, invitedAt: null, guests: [guest({ notionRsvpStatus: "Not Attending" })] })).toBe(
            "declined",
        );
    });

    it("is Partially replied when only some guests replied in Notion", () => {
        expect(
            getInviteStatus({ rsvp: null, invitedAt: "2026-11-01", guests: [guest({ notionRsvpStatus: "Not Attending" }), guest()] }),
        ).toBe("partial");
    });

    it("is Partially replied while a request waits and nobody is confirmed, then Declined if it is turned down", () => {
        const status = (dinnerRequest: InviteGuest["dinnerRequest"]) => getInviteStatus({ rsvp, invitedAt: null, guests: [guest({ dinnerRequest })] });
        expect(status("requested")).toBe("partial");
        expect(status("declined")).toBe("declined");
    });

    it("falls back to Invited and Not invited", () => {
        expect(getInviteStatus({ rsvp: null, invitedAt: "2026-11-01", guests: [guest()] })).toBe("invited");
        expect(getInviteStatus({ rsvp: null, invitedAt: null, guests: [guest()] })).toBe("notInvited");
    });
});

describe("getTableStatus", () => {
    it("folds the five statuses into replied, waiting and not invited", () => {
        expect(getTableStatus({ rsvp, invitedAt: null, guests: [guest({ dinnerAttending: true })] })).toBe("replied");
        expect(getTableStatus({ rsvp, invitedAt: null, guests: [guest()] })).toBe("replied");
        expect(getTableStatus({ rsvp: null, invitedAt: "2026-11-01", guests: [guest({ notionRsvpStatus: "Attending" })] })).toBe(
            "replied",
        );
        expect(getTableStatus({ rsvp: null, invitedAt: "2026-11-01", guests: [guest()] })).toBe("waiting");
        expect(getTableStatus({ rsvp: null, invitedAt: null, guests: [guest()] })).toBe("notInvited");
    });
});
