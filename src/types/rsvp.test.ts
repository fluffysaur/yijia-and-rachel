import { describe, expect, it } from "vitest";
import { demoInviteGroups } from "../data/demo";
import { getInviteName, type InviteGuest } from "./rsvp";

const base = demoInviteGroups[0].guests[0];
const host: InviteGuest = { ...base, name: "Alex" };
const plusOne = (customName: string | null): InviteGuest => ({
  ...base,
  name: "Plus One",
  isPlusOne: true,
  slotType: "plus_one",
  customName,
});
const child = (customName: string | null = null): InviteGuest => ({
  ...base,
  name: "Child",
  isPlusOne: true,
  slotType: "child",
  customName,
});
const nameOf = (...slots: InviteGuest[]) => getInviteName({ groupName: "Alex", guests: [host, ...slots] });

describe("getInviteName", () => {
  it("uses the main guest alone when there is no +1 or the +1 has no name", () => {
    expect(nameOf()).toBe("Alex");
    expect(nameOf(plusOne(null))).toBe("Alex");
    expect(nameOf(plusOne("  "))).toBe("Alex");
  });

  it("adds a named +1", () => {
    expect(nameOf(plusOne("Sam"))).toBe("Alex & Sam");
  });

  it("shows kids as family, even once they are named", () => {
    expect(nameOf(child())).toBe("Alex & family");
    expect(nameOf(plusOne(null), child("Kim"))).toBe("Alex & family");
    expect(nameOf(plusOne("Sam"), child(), child())).toBe("Alex, Sam & family");
  });

  it("treats a slot without a slot type as a +1", () => {
    expect(nameOf({ ...plusOne("Sam"), slotType: undefined })).toBe("Alex & Sam");
  });
});
