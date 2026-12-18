import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cappedSupabase } from "./testing/cappedSupabase.js";
import { createSessionToken } from "./session.js";

const state = vi.hoisted(() => ({ db: null, marks: [] }));

vi.mock("./supabase.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getServiceClient: () => state.db,
}));
vi.mock("./notionPush.js", () => ({
  archiveGroupPages: async () => null,
  markNotionPending: async (_supabase, options) => {
    if (options.groupIds.length) state.marks.push(options);
    return options.groupIds.length > 0;
  },
}));

const { default: rsvp } = await import("../../rsvp/index.js");
const { default: inviteById } = await import("../invites/[id].js");

function call(handler, req) {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    setHeader() {},
  };
  return handler(req, res).then(() => res);
}

const guestRow = (id, group, name, extra = {}) => ({
  id,
  invite_group_id: group,
  name,
  sort_order: 0,
  is_plus_one: false,
  slot_type: "guest",
  ...extra,
});

describe("guest name fix suggestions", () => {
  let guestToken;
  const suggest = (body, token = guestToken) =>
    call(rsvp, { method: "PATCH", headers: { authorization: `Bearer ${token}` }, body });
  const stored = (id) => state.db.tables.invite_guests.find((row) => row.id === id);

  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", "s".repeat(48));
    guestToken = createSessionToken("full", "a").token;
    state.marks = [];
    state.db = cappedSupabase({
      invite_groups: [
        { id: "a", group_name: "Daniel Tan", invite_password: "daniel-tan-maple", category: "Family", sort_order: 0 },
        { id: "b", group_name: "Marcus Lee", invite_password: "marcus-lee-pearl", category: "Family", sort_order: 1 },
      ],
      invite_guests: [
        guestRow("ga1", "a", "Daniel Tan"),
        guestRow("ga2", "a", "Plus One", { sort_order: 1, is_plus_one: true, slot_type: "plus_one" }),
        guestRow("gb1", "b", "Marcus Lee"),
      ],
      rsvp_responses: [],
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  describe("guest side (PATCH /api/rsvp)", () => {
    it("saves the suggestion beside the official name and returns the refreshed invite", async () => {
      const res = await suggest({ guestId: "ga1", suggestedName: "  Daniel  Tan Wei " });
      expect(res.statusCode).toBe(200);
      expect(stored("ga1")).toMatchObject({ name: "Daniel Tan", suggested_name: "Daniel Tan Wei" });
      expect(stored("ga1").suggested_name_at).toEqual(expect.any(String));
      expect(res.body.inviteGroup.guests[0]).toMatchObject({ name: "Daniel Tan", suggestedName: "Daniel Tan Wei" });
      expect(state.marks).toEqual([]);
    });

    it("lets a newer suggestion replace the older one without ever changing the name", async () => {
      await suggest({ guestId: "ga1", suggestedName: "Daniel Wei Tan" });
      await suggest({ guestId: "ga1", suggestedName: "Dan Tan" });
      expect(stored("ga1")).toMatchObject({ name: "Daniel Tan", suggested_name: "Dan Tan" });
    });

    it("rejects a guest from another invite", async () => {
      const res = await suggest({ guestId: "gb1", suggestedName: "Marcus Lee Jr" });
      expect(res.statusCode).toBe(404);
      expect(stored("gb1").suggested_name).toBeUndefined();
    });

    it("rejects +1 and child slots, whose names guests already edit", async () => {
      const res = await suggest({ guestId: "ga2", suggestedName: "Sam" });
      expect(res.statusCode).toBe(404);
      expect(stored("ga2").suggested_name).toBeUndefined();
    });

    it("rejects an empty or unchanged name with the friendly messages", async () => {
      const empty = await suggest({ guestId: "ga1", suggestedName: "   " });
      expect(empty.statusCode).toBe(400);
      expect(empty.body.error).toBe("Type the name as it should read.");
      const same = await suggest({ guestId: "ga1", suggestedName: " daniel  TAN " });
      expect(same.statusCode).toBe(400);
      expect(same.body.error).toBe("That's how we have it already.");
      expect(stored("ga1").suggested_name).toBeUndefined();
    });

    it("needs a guest session", async () => {
      expect((await call(rsvp, { method: "PATCH", headers: {}, body: { guestId: "ga1", suggestedName: "X" } })).statusCode).toBe(401);
      const admin = createSessionToken("admin").token;
      expect((await suggest({ guestId: "ga1", suggestedName: "X" }, admin)).statusCode).toBe(403);
    });
  });

  describe("admin side (PUT /api/admin/invites/[id])", () => {
    const put = (body) =>
      call(inviteById, {
        method: "PUT",
        query: { id: "a" },
        body: { invitePassword: "daniel-tan-maple", guests: [], ...body },
        headers: { authorization: `Bearer ${createSessionToken("admin").token}` },
      });

    beforeEach(() => {
      Object.assign(stored("ga1"), { suggested_name: "Daniel Wei Tan", suggested_name_at: "2026-12-19T00:00:00Z" });
    });

    it("accepts the (edited) name, clears the tag and flags the invite for Notion", async () => {
      const res = await put({ acceptNameFixes: [{ guestId: "ga1", name: " Daniel  Wei Tan " }] });
      expect(res.statusCode).toBe(200);
      expect(stored("ga1")).toMatchObject({ name: "Daniel Wei Tan", suggested_name: null, suggested_name_at: null });
      expect(res.body.invite.guests[0]).toMatchObject({ name: "Daniel Wei Tan", suggestedName: null });
      expect(res.body.invite.groupName).toBe("Daniel Wei Tan");
      expect(res.body.notionPending).toBe(true);
      expect(state.marks).toContainEqual({ groupIds: ["a"] });
    });

    it("never accepts a fix onto another invite's guest or a +1 slot", async () => {
      await put({ acceptNameFixes: [{ guestId: "gb1", name: "Hacked" }, { guestId: "ga2", name: "Hacked" }] });
      expect(stored("gb1").name).toBe("Marcus Lee");
      expect(stored("ga2").name).toBe("Plus One");
    });

    it("dismisses quietly: clears only the tag and does not flag Notion", async () => {
      const res = await put({ dismissNameFixGuestIds: ["ga1"] });
      expect(res.statusCode).toBe(200);
      expect(stored("ga1")).toMatchObject({ name: "Daniel Tan", suggested_name: null, suggested_name_at: null });
      expect(res.body.invite.guests[0].suggestedName).toBeNull();
      expect(state.marks).toEqual([]);
    });

    it("leaves a suggestion alone when an unrelated edit is saved", async () => {
      await put({ notes: "Seat near the aisle" });
      expect(stored("ga1").suggested_name).toBe("Daniel Wei Tan");
    });

    it("needs an admin session", async () => {
      const res = await call(inviteById, {
        method: "PUT",
        query: { id: "a" },
        body: { dismissNameFixGuestIds: ["ga1"] },
        headers: { authorization: `Bearer ${guestToken}` },
      });
      expect(res.statusCode).toBeGreaterThanOrEqual(401);
      expect(stored("ga1").suggested_name).toBe("Daniel Wei Tan");
    });
  });
});
