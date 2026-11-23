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
});
