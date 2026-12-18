import { describe, expect, it } from "vitest";
import { buildAdminSummary as buildClientSummary } from "../../../src/lib/adminSummary";
import { buildAdminSummary } from "./adminSummary.js";

const guest = (overrides = {}) => ({
  isPlusOne: false,
  churchInvited: true,
  dinnerInvited: true,
  churchAttending: false,
  dinnerAttending: false,
  dinnerMeal: "Standard (Chinese Banquet)",
  notionRsvpStatus: null,
  suggestedName: null,
  ...overrides,
});

describe("server admin summary", () => {
  it("matches the client summary", () => {
    const rows = [
      { rsvp: { id: "a" }, guests: [guest({ churchAttending: true, dinnerAttending: true, dinnerMeal: "Halal" }), guest({ isPlusOne: true })] },
      { rsvp: { id: "b" }, guests: [guest(), guest({ dinnerInvited: false })] },
      { rsvp: null, guests: [guest({ notionRsvpStatus: "Church Only", churchAttending: true }), guest(), guest({ isPlusOne: true })] },
      { rsvp: null, guests: [guest({ dinnerInvited: false })] },
    ];
    expect(buildAdminSummary(rows)).toEqual(buildClientSummary(rows));
  });

  it("counts guests with a name fix waiting, the same on both sides", () => {
    const rows = [
      { rsvp: null, guests: [guest({ suggestedName: "Daniel Wei Tan" }), guest({ isPlusOne: true })] },
      { rsvp: { id: "a" }, guests: [guest({ suggestedName: "Marcus Lee Jun Hao" }), guest({ suggestedName: "Sam" })] },
      { rsvp: null, guests: [guest()] },
    ];
    expect(buildAdminSummary(rows).nameFixes).toBe(3);
    expect(buildClientSummary(rows).nameFixes).toBe(3);
  });
});
