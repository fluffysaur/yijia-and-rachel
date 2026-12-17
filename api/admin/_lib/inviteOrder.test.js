import { describe, expect, it } from "vitest";
import { cleanCategory, placeInCategory } from "./inviteOrder.js";

const rows = [
  { id: "a", sort_order: 0 },
  { id: "b", sort_order: 1 },
  { id: "c", sort_order: 2 },
];

describe("placeInCategory", () => {
  it("inserting in the middle renumbers only the rows after it", () => {
    expect(placeInCategory([...rows, { id: "new", sort_order: 0 }], "new", 1)).toEqual([
      { id: "new", sort_order: 1 },
      { id: "b", sort_order: 2 },
      { id: "c", sort_order: 3 },
    ]);
  });

  it("appends when no position is given and changes nothing for an invite already last", () => {
    expect(placeInCategory([...rows, { id: "new", sort_order: 3 }], "new")).toEqual([]);
  });

  it("moving up shifts only the rows in between", () => {
    expect(placeInCategory(rows, "c", 1)).toEqual([
      { id: "c", sort_order: 1 },
      { id: "b", sort_order: 2 },
    ]);
  });

  it("closes up gaps and clamps the position", () => {
    expect(placeInCategory([{ id: "a", sort_order: 5 }, { id: "b", sort_order: 9 }], "b", 99)).toEqual([
      { id: "a", sort_order: 0 },
      { id: "b", sort_order: 1 },
    ]);
  });
});

describe("cleanCategory", () => {
  it("trims, strips commas and maps blank to no category", () => {
    expect(cleanCategory("  Family, Friends ")).toBe("Family Friends");
    expect(cleanCategory("   ")).toBeNull();
    expect(cleanCategory(null)).toBeNull();
  });
});
