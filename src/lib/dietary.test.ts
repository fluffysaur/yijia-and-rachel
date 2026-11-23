import { describe, expect, it } from "vitest";
import { formatDietaryPreference, parseDietaryPreference } from "./dietary";

describe("dietary preference text", () => {
    it("round-trips chips and other text", () => {
        const text = formatDietaryPreference(["Halal", "Vegan"], " no shellfish ");
        expect(text).toBe("Vegan, Halal; no shellfish");
        expect(parseDietaryPreference(text)).toEqual({ chips: ["Vegan", "Halal"], other: "no shellfish" });
    });

    it("formats chips only, other only, and nothing", () => {
        expect(formatDietaryPreference(["Kosher"], "")).toBe("Kosher");
        expect(formatDietaryPreference([], "no pork")).toBe("no pork");
        expect(formatDietaryPreference([], "  ")).toBe("");
    });

    it("keeps legacy free text as other", () => {
        expect(parseDietaryPreference("no pork please")).toEqual({ chips: [], other: "no pork please" });
    });
});
