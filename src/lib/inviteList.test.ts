import { describe, expect, it } from "vitest";
import type { InviteGroup, InviteGuest } from "../types/rsvp";
import {
    applyMove,
    cleanCategoryInput,
    currentPosition,
    groupByCategory,
    inviteSummary,
    isMixedInvite,
    listCategories,
    positionFor,
    slotHasReply,
    stepTarget,
} from "./inviteList";

function guest(id: string, options: Partial<InviteGuest> = {}): InviteGuest {
    return {
        id,
        sortOrder: 0,
        name: id,
        isPlusOne: false,
        customName: null,
        churchInvited: true,
        dinnerInvited: true,
        churchAttending: false,
        dinnerAttending: false,
        dinnerMeal: "Standard (Chinese Banquet)",
        dietaryPreference: "",
        remarks: "",
        churchCheckedIn: false,
        dinnerCheckedIn: false,
        ...options,
    };
}

function invite(id: string, category: string | null, sortOrder: number, guests = [guest(id)]): InviteGroup {
    return { id, groupName: id, category, sortOrder, guests };
}

const rows = [
    invite("d", null, 0),
    invite("b", "Friends", 1),
    invite("a", "Family", 0),
    invite("c", "Friends", 0),
    invite("e", "Family", 1),
];

describe("inviteList", () => {
    it("groups by category alphabetically, keeps manual order and puts no category last", () => {
        const sections = groupByCategory(rows);
        expect(sections.map((section) => section.label)).toEqual(["Family", "Friends", "No category"]);
        expect(sections.map((section) => section.rows.map((row) => row.id))).toEqual([["a", "e"], ["c", "b"], ["d"]]);
    });

    it("keeps an empty category visible until it has invites", () => {
        expect(groupByCategory(rows, ["Colleagues"]).map((section) => section.label)).toEqual([
            "Colleagues",
            "Family",
            "Friends",
            "No category",
        ]);
    });

    it("lists real categories only for autocomplete", () => {
        expect(listCategories(rows)).toEqual(["Family", "Friends"]);
    });

    it("cleans category input like the server and treats empty as none", () => {
        expect(cleanCategoryInput("  Work,  friends ")).toBe("Work friends");
        expect(cleanCategoryInput("   ")).toBeNull();
    });

    it("computes the drop position among the target category's other invites", () => {
        expect(positionFor(rows, "a", "Friends", "b")).toBe(1);
        expect(positionFor(rows, "a", "Friends", null)).toBe(2);
        expect(positionFor(rows, "c", "Friends", "b")).toBe(0);
        expect(positionFor(rows, "c", "Friends", "c")).toBe(currentPosition(rows, "c"));
    });

    it("moves an invite into another category and renumbers only that category", () => {
        const moved = applyMove(rows, "a", "Friends", 1);
        const friends = groupByCategory(moved).find((section) => section.category === "Friends");
        expect(friends?.rows.map((row) => row.id)).toEqual(["c", "a", "b"]);
        expect(moved.find((row) => row.id === "e")?.sortOrder).toBe(1);
    });

    it("files an invite under no category when dropped there", () => {
        const moved = applyMove(rows, "a", null, 0);
        expect(moved.find((row) => row.id === "a")).toMatchObject({ category: null, sortOrder: 0 });
        expect(moved.find((row) => row.id === "d")?.sortOrder).toBe(1);
    });

    it("steps one place within a category and across a category edge", () => {
        expect(stepTarget(rows, "a", 1)).toEqual({ category: "Family", position: 1 });
        expect(stepTarget(rows, "e", -1)).toEqual({ category: "Family", position: 0 });
        expect(stepTarget(rows, "e", 1)).toEqual({ category: "Friends", position: 0 });
        expect(stepTarget(rows, "c", -1)).toEqual({ category: "Family", position: 2 });
        expect(stepTarget(rows, "d", 1)).toBeNull();
    });

    it("does not step out of a category when told to stay within it", () => {
        expect(stepTarget(rows, "a", 1, true)).toEqual({ category: "Family", position: 1 });
        expect(stepTarget(rows, "e", 1, true)).toBeNull();
        expect(stepTarget(rows, "c", -1, true)).toBeNull();
    });

    it("reports where an invite sits in its own category so a move can be undone", () => {
        expect(currentPosition(rows, "a")).toBe(0);
        expect(currentPosition(rows, "e")).toBe(1);
        expect(currentPosition(rows, "b")).toBe(1);
        expect(currentPosition(rows, "missing")).toBe(0);
        // Moving "e" to the end of Friends and then back to where it was restores its category and place.
        const moved = applyMove(rows, "e", "Friends", positionFor(rows, "e", "Friends", null));
        const restored = applyMove(moved, "e", "Family", currentPosition(rows, "e"));
        expect(groupByCategory(restored).map((section) => section.rows.map((row) => row.id))).toEqual([
            ["a", "e"],
            ["c", "b"],
            ["d"],
        ]);
    });

    it("summarises guests and children without separators other than commas", () => {
        const family = invite("f", null, 0, [
            guest("f"),
            guest("f2", { isPlusOne: true, slotType: "plus_one" }),
            guest("f3", { isPlusOne: true, slotType: "child" }),
            guest("f4", { isPlusOne: true, slotType: "child" }),
        ]);
        expect(inviteSummary(family)).toBe("4 guests, 2 children");
        expect(inviteSummary(invite("solo", null, 0))).toBe("1 guest");
        expect(inviteSummary({ guests: [guest("x"), guest("y", { slotType: "child", isPlusOne: true })] })).toBe(
            "2 guests, 1 child",
        );
    });

    it("marks an invite whose people are invited to different events", () => {
        expect(isMixedInvite(invite("m", null, 0, [guest("m"), guest("n", { dinnerInvited: false })]))).toBe(true);
        expect(isMixedInvite(invite("m", null, 0, [guest("m"), guest("n")]))).toBe(false);
    });

    it("treats a slot as replied when it attends, has a name, a meal or dietary data", () => {
        const empty = guest("s", { isPlusOne: true, slotType: "plus_one", churchInvited: true });
        expect(slotHasReply(empty)).toBe(false);
        expect(slotHasReply({ ...empty, churchAttending: true })).toBe(true);
        expect(slotHasReply({ ...empty, dinnerAttending: true })).toBe(true);
        expect(slotHasReply({ ...empty, customName: "Sam" })).toBe(true);
        expect(slotHasReply({ ...empty, dinnerMeal: "Halal" })).toBe(true);
        expect(slotHasReply({ ...empty, dietaryPreference: "No nuts" })).toBe(true);
    });
});
