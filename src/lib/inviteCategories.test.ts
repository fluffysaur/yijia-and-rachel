import { describe, expect, it } from "vitest";
import type { AdminInviteRow } from "../components/admin/types";
import type { AdminSummary, InviteGuest, RsvpResponse } from "../types/rsvp";
import {
    categoryExists,
    categoryFilterLabel,
    categoryStats,
    isSameCategoryFilter,
    matchesCategory,
    movedMessage,
    summaryLine,
} from "./inviteCategories";

const guest = { id: "g", churchAttending: false, dinnerAttending: false, notionRsvpStatus: null } as unknown as InviteGuest;
const rsvp = { id: "r" } as RsvpResponse;

function row(id: string, category: string | null, options: Partial<AdminInviteRow> = {}): AdminInviteRow {
    return { id, groupName: id, category, sortOrder: 0, invitedAt: "2026-11-01", guests: [guest], rsvp: null, ...options };
}

const rows = [
    row("a", "Family", { rsvp }),
    row("b", "Family"),
    row("c", "Friends", { rsvp }),
    row("d", null, { invitedAt: null }),
];

describe("categoryStats", () => {
    it("counts invites and replies per category, with No category last", () => {
        expect(categoryStats(rows)).toEqual([
            { category: "Family", label: "Family", count: 2, replied: 1 },
            { category: "Friends", label: "Friends", count: 1, replied: 1 },
            { category: null, label: "No category", count: 1, replied: 0 },
        ]);
    });
});

describe("category filter", () => {
    it("matches everything for null and one category otherwise", () => {
        expect(rows.filter((item) => matchesCategory(item, null))).toHaveLength(4);
        expect(rows.filter((item) => matchesCategory(item, { category: "Family" })).map((item) => item.id)).toEqual(["a", "b"]);
        expect(rows.filter((item) => matchesCategory(item, { category: null })).map((item) => item.id)).toEqual(["d"]);
    });

    it("knows when the chosen category is gone", () => {
        const stats = categoryStats(rows);
        expect(categoryExists(stats, { category: "Friends" })).toBe(true);
        expect(categoryExists(stats, { category: "Colleagues" })).toBe(false);
        expect(categoryExists(stats, null)).toBe(true);
    });

    it("compares filters and names the selected category", () => {
        const stats = categoryStats(rows);
        expect(isSameCategoryFilter(null, null)).toBe(true);
        expect(isSameCategoryFilter(null, { category: null })).toBe(false);
        expect(isSameCategoryFilter({ category: null }, { category: null })).toBe(true);
        expect(categoryFilterLabel(stats, { category: null })).toBe("No category");
        expect(categoryFilterLabel(stats, null)).toBeNull();
    });
});

describe("summaryLine", () => {
    it("takes the replied and coming counts from the summary and counts invites not yet sent", () => {
        const summary = {
            totalInviteGroups: 4,
            repliedGroups: 2,
            declinedGroups: 0,
            church: { invited: 4, attending: 3, declined: 0, awaiting: 1 },
            dinner: { invited: 4, attending: 2, declined: 0, awaiting: 2 },
            mealCounts: {},
            nameFixes: 2,
        } as unknown as AdminSummary;
        expect(summaryLine(summary, rows)).toEqual({ replied: 2, total: 4, church: 3, dinner: 2, notInvited: 1, nameFixes: 2 });
    });
});

describe("movedMessage", () => {
    it("names the invite and the category", () => {
        expect(movedMessage("Alice & Bob", "Family")).toBe("Moved Alice & Bob to Family");
    });
});
