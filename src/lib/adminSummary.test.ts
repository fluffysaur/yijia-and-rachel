import { describe, expect, it } from "vitest";
import {
    arrivedPercent,
    buildAdminSummary,
    eventReplyRatio,
    eventResponseTally,
    inviteResponseTally,
    type SummaryRow,
} from "./adminSummary";

type Guest = SummaryRow["guests"][number];

const guest = (overrides: Partial<Guest> = {}): Guest => ({
    isPlusOne: false,
    churchInvited: true,
    dinnerInvited: true,
    churchAttending: false,
    dinnerAttending: false,
    dinnerMeal: "Standard (Chinese Banquet)",
    notionRsvpStatus: null,
    ...overrides,
});
const rsvp = { id: "r1" };

describe("buildAdminSummary", () => {
    it("counts replied and declined groups", () => {
        const summary = buildAdminSummary([
            { rsvp, guests: [guest({ churchAttending: true })] },
            { rsvp, guests: [guest(), guest()] },
            { rsvp: null, guests: [guest()] },
        ]);
        expect(summary.totalInviteGroups).toBe(3);
        expect(summary.repliedGroups).toBe(2);
        expect(summary.declinedGroups).toBe(1);
    });

    it("splits invited guests into attending, declined and awaiting per event", () => {
        const summary = buildAdminSummary([
            { rsvp, guests: [guest({ churchAttending: true, dinnerAttending: true }), guest({ churchAttending: true })] },
            { rsvp: null, guests: [guest({ dinnerInvited: false })] },
        ]);
        expect(summary.church).toEqual({ invited: 3, attending: 2, declined: 0, awaiting: 1 });
        expect(summary.dinner).toEqual({ invited: 2, attending: 1, declined: 1, awaiting: 0 });
    });

    it("never counts unused +1/kid slots as declined, and drops them once the group replied", () => {
        const summary = buildAdminSummary([
            { rsvp, guests: [guest({ churchAttending: true }), guest({ isPlusOne: true })] },
            { rsvp: null, guests: [guest(), guest({ isPlusOne: true })] },
        ]);
        expect(summary.church).toEqual({ invited: 4, attending: 1, declined: 0, awaiting: 2 });
        expect(eventReplyRatio(summary.church)).toBeCloseTo(1 / 3);
    });

    it("counts each Notion reply in a partly replied group", () => {
        const summary = buildAdminSummary([
            {
                rsvp: null,
                guests: [
                    guest({ notionRsvpStatus: "Dinner Only", dinnerAttending: true, dinnerMeal: "Halal" }),
                    guest({ notionRsvpStatus: "Not Attending" }),
                    guest(),
                ],
            },
        ]);
        expect(summary.repliedGroups).toBe(0);
        expect(summary.church).toEqual({ invited: 3, attending: 0, declined: 2, awaiting: 1 });
        expect(summary.dinner).toEqual({ invited: 3, attending: 1, declined: 1, awaiting: 1 });
        expect(summary.mealCounts.Halal).toBe(1);
    });

    it("tallies meals for known dinner attendees only", () => {
        const summary = buildAdminSummary([
            { rsvp, guests: [guest({ dinnerAttending: true, dinnerMeal: "Vegetarian" })] },
            { rsvp: null, guests: [guest({ dinnerAttending: true, dinnerMeal: "Vegetarian" })] },
        ]);
        expect(summary.mealCounts).toEqual({ "Standard (Chinese Banquet)": 0, Halal: 0, Vegetarian: 1 });
    });
});

describe("eventReplyRatio", () => {
    it("is 0 with nothing expected and 1 when everyone answered", () => {
        expect(eventReplyRatio({ invited: 0, attending: 0, declined: 0, awaiting: 0 })).toBe(0);
        expect(eventReplyRatio({ invited: 5, attending: 2, declined: 1, awaiting: 0 })).toBe(1);
    });
});

describe("arrivedPercent", () => {
    it("returns null when nobody is attending", () => {
        expect(arrivedPercent(0, 0)).toBeNull();
        expect(arrivedPercent(3, 0)).toBeNull();
    });

    it("rounds to a whole percent and does not cap above 100", () => {
        expect(arrivedPercent(42, 60)).toBe(70);
        expect(arrivedPercent(1, 3)).toBe(33);
        expect(arrivedPercent(63, 60)).toBe(105);
    });
});

describe("inviteResponseTally", () => {
    it("counts replied groups as responses and subtracts declined groups for coming", () => {
        expect(inviteResponseTally({ totalInviteGroups: 10, repliedGroups: 6, declinedGroups: 2 })).toEqual({
            responded: 6,
            total: 10,
            coming: 4,
            declined: 2,
        });
    });

    it("never reports a negative coming count", () => {
        expect(inviteResponseTally({ totalInviteGroups: 3, repliedGroups: 1, declinedGroups: 2 }).coming).toBe(0);
    });
});

describe("eventResponseTally", () => {
    it("counts attending plus declined as responses out of invited", () => {
        expect(eventResponseTally({ invited: 12, attending: 5, declined: 3, awaiting: 4 })).toEqual({
            responded: 8,
            total: 12,
            coming: 5,
            declined: 3,
        });
    });
});
