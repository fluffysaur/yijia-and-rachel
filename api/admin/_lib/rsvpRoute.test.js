import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "./session.js";
import { createDistinctPasswords } from "./settings/invite-passwords.js";

const calls = vi.hoisted(() => ({ rpc: [], reads: [] }));

function query(table) {
  const builder = {
    select: () => builder,
    order: () => builder,
    eq: (column, value) => {
      calls.reads.push({ table, column, value });
      return builder;
    },
    maybeSingle: async () =>
      table === "invite_groups"
        ? { data: { id: "invite-1", group_name: "Group", invite_password: "secret", notes: "admin only" }, error: null }
        : { data: null, error: null },
    then: (onFulfilled) =>
      Promise.resolve({
        data: [{ id: "guest-1", name: "Guest", remarks: "admin only", table_name: "Table 9", dinner_invited: true }],
        error: null,
      }).then(onFulfilled),
  };
  return builder;
}

vi.mock("./supabase.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getServiceClient: () => ({
    from: (table) => query(table),
    rpc: async (name, args) => {
      calls.rpc.push({ name, args });
      return { error: null };
    },
  }),
}));
vi.mock("./notionPush.js", () => ({ pushToNotionSafely: async () => null }));

const { default: rsvp } = await import("../../rsvp/index.js");

function call({ method = "GET", token, body } = {}) {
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
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  return rsvp({ method, headers, body }, res).then(() => res);
}

describe("/api/rsvp", () => {
  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", "s".repeat(48));
    calls.rpc = [];
    calls.reads = [];
  });

  afterEach(() => vi.unstubAllEnvs());

  it("requires a signed session", async () => {
    expect((await call()).statusCode).toBe(401);
    expect((await call({ token: "forged.token" })).statusCode).toBe(401);
  });

  it("refuses sessions without an invite", async () => {
    const { token } = createSessionToken("admin");
    expect((await call({ token })).statusCode).toBe(403);
  });

  it("returns only the session's invite, without admin-only fields", async () => {
    const { token } = createSessionToken("full", "invite-1");
    const res = await call({ token });

    expect(res.statusCode).toBe(200);
    expect(calls.reads.every((read) => read.value === "invite-1")).toBe(true);
    expect(res.body.inviteGroup).toMatchObject({ id: "invite-1", invitePassword: null, notes: null });
    expect(res.body.inviteGroup.guests[0]).toMatchObject({ remarks: "", tableName: null });
  });

  it("submits for the session's invite and ignores any invite id in the body", async () => {
    const { token } = createSessionToken("full", "invite-1");
    await call({
      method: "POST",
      token,
      body: { inviteGroupId: "someone-else", responderName: "Guest", generalNotes: "", guests: [] },
    });

    expect(calls.rpc).toHaveLength(1);
    expect(calls.rpc[0].args.payload.invite_group_id).toBe("invite-1");
  });
});

describe("createDistinctPasswords", () => {
  it("never hands two invites the same password", () => {
    const sequence = ["a", "a", "b", "b", "c"];
    expect(createDistinctPasswords(3, () => sequence.shift())).toEqual(["a", "b", "c"]);
  });
});
