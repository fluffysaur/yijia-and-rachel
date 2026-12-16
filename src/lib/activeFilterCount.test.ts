import { describe, expect, it } from "vitest";
import { countActiveFilters } from "./activeFilterCount";

describe("countActiveFilters", () => {
    it("is zero when every filter is all", () => {
        expect(countActiveFilters({ rsvp: "all", checkIn: "all", dietary: "all", meal: "all" })).toBe(0);
    });

    it("counts only the filters that are narrowed", () => {
        expect(countActiveFilters({ rsvp: "pending", checkIn: "all", dietary: "present", meal: "all" })).toBe(2);
    });
});
