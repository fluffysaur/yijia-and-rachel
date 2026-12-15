import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "./session.js";

const state = vi.hoisted(() => ({
  groups: [],
  guests: [],
}));

function makeSupabase() {
  return {
    from(table) {
      const filters = [];
      let op = "select";
      let payload = null;
      const builder = {
        select: () => builder,
        order: () => builder,
        range: () => builder,
        eq: (column, value) => {
          filters.push((row) => String(row[column]) === String(value));
          return builder;
        },
        update: (values) => {
          op = "update";
          payload = values;
          return builder;
        },
        upsert: async () => ({ error: null }),
        maybeSingle: async () => {
          const rows = (table === "invite_groups" ? state.groups : state.guests).filter((row) =>
            filters.every((fn) => fn(row)),
          );
          return { data: rows[0] ?? null, error: null };
        },
        single: async () => {
          const rows = (table === "invite_groups" ? state.groups : state.guests).filter((row) =>
            filters.every((fn) => fn(row)),
          );
          if (op === "update" && rows[0]) Object.assign(rows[0], payload);
          return { data: rows[0] ?? null, error: null };
        },
        then: (onFulfilled, onRejected) => {
          const rows = (table === "invite_groups" ? state.groups : state.guests).filter((row) =>
            filters.every((fn) => fn(row)),
          );
          return Promise.resolve({ data: rows, error: null }).then(onFulfilled, onRejected);
        },
      };
      return builder;
    },
  };
}

vi.mock("./supabase.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getServiceClient: () => makeSupabase(),
}));
vi.mock("./notionPush.js", () => ({ pushToNotionSafely: async () => null }));

const { default: updateInvite } = await import("../invites/[id].js");

function call(id, body, token) {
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
  return updateInvite(
    {
      method: "PUT",
      query: { id },
      body,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    },
    res,
  ).then(() => res);
}

describe("PUT /api/admin/invites/[id]", () => {
  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", "s".repeat(48));
    state.groups = [
      { id: "invite-1", group_name: "Marcus Lee", invite_password: ["marcus", "lee", "maple"].join("-") },
      { id: "invite-2", group_name: "Daniel Tan", invite_password: ["daniel", "tan", "oak"].join("-") },
    ];
    state.guests = [
      { id: "guest-1", invite_group_id: "invite-1", name: "Marcus Lee", sort_order: 0, is_plus_one: false },
      { id: "guest-2", invite_group_id: "invite-2", name: "Daniel Tan", sort_order: 0, is_plus_one: false },
    ];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("refuses a manually set password that matches another invite ignoring case, spaces, and hyphens", async () => {
    const { token } = createSessionToken("admin");

    for (const duplicate of ["Marcus Lee Maple", "marcusleemaple", "  MARCUS-lee maple  "]) {
      const res = await call("invite-2", { invitePassword: duplicate, guests: [], notes: "" }, token);
      expect(res.statusCode).toBe(409);
      expect(res.body.error).toMatch(/unique/i);
    }
    expect(state.groups[1].invite_password).toBe("daniel-tan-oak");
  });

  it("refuses passwords with no alphanumeric characters", async () => {
    const { token } = createSessionToken("admin");
    const res = await call("invite-2", { invitePassword: " --- ", guests: [], notes: "" }, token);
    expect(res.statusCode).toBe(400);
  });

  it("allows updating an invite's own password formatting and accepts distinct passwords", async () => {
    const { token } = createSessionToken("admin");

    const sameInviteRes = await call("invite-1", { invitePassword: "Marcus Lee Maple", guests: [], notes: "" }, token);
    expect(sameInviteRes.statusCode).toBe(200);
    expect(state.groups[0].invite_password).toBe("Marcus Lee Maple");

    const distinctRes = await call("invite-2", { invitePassword: "daniel-tan-river", guests: [], notes: "" }, token);
    expect(distinctRes.statusCode).toBe(200);
    expect(state.groups[1].invite_password).toBe("daniel-tan-river");
  });
});
