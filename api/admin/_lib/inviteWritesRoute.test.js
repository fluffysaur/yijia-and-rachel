import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cappedSupabase } from "./testing/cappedSupabase.js";
import { createSessionToken } from "./session.js";

const state = vi.hoisted(() => ({ db: null, archive: null, marks: [] }));

vi.mock("./supabase.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getServiceClient: () => state.db,
  createUniqueInvitePasswords: async () => ["daniel-tan-maple"],
}));
vi.mock("./notionPush.js", () => ({
  archiveGroupPages: async () => state.archive,
  markNotionPending: async (_supabase, options) => {
    if (options.groupIds.length) state.marks.push(options);
    return options.groupIds.length > 0;
  },
}));

const { default: invitesRoot } = await import("../invites/index.js");
const { default: inviteById } = await import("../invites/[id].js");

function call(handler, method, query, body, token) {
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
  return handler({ method, query, body, headers: { authorization: `Bearer ${token}` } }, res).then(() => res);
}

const ALPHA_CODE = "alpha-one";
const BETA_CODE = "beta-two";
const groupRow = (id, name, order, code) => ({
    id,
    group_name: name,
    category: "Family",
    sort_order: order,
    invite_password: code,
});

describe("invite writes wait for the next Notion update", () => {
  let token;
  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", "s".repeat(48));
    token = createSessionToken("admin").token;
    state.marks = [];
    state.archive = { archived: 1, failed: 0, errors: [] };
    state.db = cappedSupabase({
        invite_groups: [
          groupRow("a", "Alpha", 0, ALPHA_CODE),
          groupRow("b", "Beta", 1, BETA_CODE),
        ],
        invite_guests: [
          { id: "ga", invite_group_id: "a", name: "Alpha", sort_order: 0, is_plus_one: false },
          { id: "gb", invite_group_id: "b", name: "Beta", sort_order: 0, is_plus_one: false },
        ],
        rsvp_responses: [],
      });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("creates an invite in the middle of a category, renumbering only that category, and flags it", async () => {
    const res = await call(invitesRoot, "POST", {}, {
      groupName: "Daniel Tan",
      category: "Family",
      position: 1,
      guests: [{ name: "Daniel Tan", slotType: "guest", churchInvited: true, dinnerInvited: true }],
    }, token);
    expect(res.statusCode).toBe(201);
    const groups = state.db.tables.invite_groups;
    const order = Object.fromEntries(groups.map((group) => [group.group_name, group.sort_order]));
    expect(order).toEqual({ Alpha: 0, "Daniel Tan": 1, Beta: 2 });
    // Alpha keeps its number, so only the new invite and the renumbered Beta wait for Notion.
    expect(state.marks).toEqual([
      { groupIds: ["b"], touch: false },
      { groupIds: [groups.find((group) => group.group_name === "Daniel Tan").id] },
    ]);
    expect(res.body.notionPending).toBe(true);
    expect(state.db.tables.invite_guests.find((guest) => guest.name === "Daniel Tan").notion_sync_pending).toBe(true);
  });

  it("moves an invite within its category via PUT position and flags only the changed invites", async () => {
    const res = await call(inviteById, "PUT", { id: "b" }, { invitePassword: BETA_CODE, position: 0, guests: [] }, token);
    expect(res.statusCode).toBe(200);
    expect(state.db.tables.invite_groups.map((group) => [group.id, group.sort_order])).toEqual([["a", 1], ["b", 0]]);
    expect(state.marks).toEqual([{ groupIds: ["a"], touch: false }, { groupIds: ["b"] }]);
  });

  it("archives the Notion page before deleting, and keeps the invite when archiving fails", async () => {
    state.archive = { archived: 0, failed: 1, errors: ["boom"] };
    const failed = await call(inviteById, "DELETE", { id: "a" }, null, token);
    expect(failed.statusCode).toBe(502);
    expect(state.db.tables.invite_groups).toHaveLength(2);

    state.archive = { archived: 1, failed: 0, errors: [] };
    const ok = await call(inviteById, "DELETE", { id: "a" }, null, token);
    expect(ok.statusCode).toBe(200);
    expect(state.db.tables.invite_groups.map((group) => group.id)).toEqual(["b"]);
  });

  it("creates an invite for church only unless told otherwise", async () => {
    const res = await call(invitesRoot, "POST", {}, { groupName: "Daniel Tan", category: null, guests: [{ name: "Daniel Tan" }] }, token);
    expect(res.statusCode).toBe(201);
    const host = state.db.tables.invite_guests.find((guest) => guest.name === "Daniel Tan");
    expect(host).toMatchObject({ church_invited: true, dinner_invited: false });
  });

  it("saves the name typed for a new child", async () => {
    const addGuests = [{ slotType: "child", churchInvited: true, dinnerInvited: false, customName: " Millie " }];
    const res = await call(inviteById, "PUT", { id: "a" }, { invitePassword: ALPHA_CODE, guests: [], addGuests }, token);
    expect(res.statusCode).toBe(200);
    expect(state.db.tables.invite_guests.find((guest) => guest.slot_type === "child")).toMatchObject({ name: "Child", custom_name: "Millie" });
  });

  it("removes only +1 and child slots of that invite, never a main guest, and flags the invite", async () => {
    state.db.tables.invite_guests.push(
      { id: "ga-plus", invite_group_id: "a", name: "Plus One", sort_order: 1, is_plus_one: true, slot_type: "plus_one", church_invited: true, dinner_invited: true },
      { id: "ga-kid", invite_group_id: "a", name: "Child", sort_order: 2, is_plus_one: true, slot_type: "child", church_invited: true, dinner_invited: false },
      { id: "gb-plus", invite_group_id: "b", name: "Plus One", sort_order: 1, is_plus_one: true, slot_type: "plus_one", church_invited: true, dinner_invited: true },
    );
    const res = await call(
      inviteById,
      "PUT",
      { id: "a" },
      { invitePassword: ALPHA_CODE, guests: [], removeGuestIds: ["ga-plus", "ga", "gb-plus"] },
      token,
    );
    expect(res.statusCode).toBe(200);
    const left = state.db.tables.invite_guests.map((guest) => guest.id).sort();
    expect(left).toEqual(["ga", "ga-kid", "gb", "gb-plus"]);
    expect(res.body.invite.guests.map((guest) => guest.id)).toEqual(["ga", "ga-kid"]);
    expect(state.marks).toEqual([{ groupIds: ["a"] }]);
  });
});
