import { describe, expect, it } from "vitest";
import { planColumns, planPageUpdates } from "./notionPlusOneMigration.js";

function page(id, { church = null, dinner = null, churchBox, dinnerBox } = {}) {
  return {
    id,
    properties: {
      "Church +1s": { type: "number", number: church },
      "Dinner +1s": { type: "number", number: dinner },
      ...(churchBox === undefined ? {} : { "Church +1": { type: "checkbox", checkbox: churchBox } }),
      ...(dinnerBox === undefined ? {} : { "Dinner +1": { type: "checkbox", checkbox: dinnerBox } }),
    },
  };
}

describe("planColumns", () => {
  it("adds only the missing columns", () => {
    const plan = planColumns({ properties: { "Church +1": { type: "checkbox" } } });
    expect(plan).toEqual({ add: { "Dinner +1": { checkbox: {} }, "Plus One Name": { rich_text: {} } }, conflicts: [] });
  });

  it("reports a column that exists with the wrong type", () => {
    expect(planColumns({ properties: { "Plus One Name": { type: "number" } } }).conflicts).toEqual([
      "Plus One Name (is number, needs rich_text)",
    ]);
  });
});

describe("planPageUpdates", () => {
  it("ticks a count of 1, skips 2+, and leaves 0 or already-ticked rows alone", () => {
    const { updates, counts } = planPageUpdates([
      page("one", { church: 1, dinner: 1 }),
      page("church-only", { church: 1 }),
      page("many", { church: 1, dinner: 3 }),
      page("none"),
      page("done", { church: 1, churchBox: true }),
    ]);
    expect(updates).toEqual([
      { pageId: "one", properties: { "Church +1": { checkbox: true }, "Dinner +1": { checkbox: true } } },
      { pageId: "church-only", properties: { "Church +1": { checkbox: true } } },
    ]);
    expect(counts).toEqual({ rows: 5, toTick: 2, skippedMultiple: 1, unchanged: 2 });
  });
});
