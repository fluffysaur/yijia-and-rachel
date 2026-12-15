import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { maxFailuresPerWindow } from "./rateLimit.js";
import { verifySessionToken } from "./session.js";

const state = vi.hoisted(() => ({ failures: 0, inserted: 0, invites: [], dinnerGuests: [] }));

// Minimal chainable stand-in for the Supabase query builder used by login and rate limiting.
function query(table) {
  const ops = [];
  const resolve = () => {
    if (table === "login_attempts") {
      if (ops.includes("insert")) {
        state.inserted += 1;
        return { error: null };
      }
      return { count: state.failures, error: null };
    }
    if (table === "invite_groups") return { data: state.invites, error: null };
    if (table === "invite_guests") return { data: state.dinnerGuests, error: null };
    return { data: null, error: null };
  };
  const builder = {
    select: () => builder,
    eq: () => builder,
    gte: () => builder,
    lt: () => builder,
    order: () => builder,
    range: () => builder,
    limit: () => builder,
    delete: () => {
      ops.push("delete");
      return builder;
    },
    insert: () => {
      ops.push("insert");
      return builder;
    },
    maybeSingle: async () => resolve(),
    then: (onFulfilled, onRejected) => Promise.resolve(resolve()).then(onFulfilled, onRejected),
  };
  return builder;
}

vi.mock("./supabase.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getServiceClient: () => ({ from: (table) => query(table) }),
}));

const { default: login } = await import("../../auth/login.js");

function call(password, headers = {}, extraBody = {}) {
  const res = {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    },
  };
  return login({ method: "POST", body: { password, ...extraBody }, headers: { "x-forwarded-for": "203.0.113.7", ...headers } }, res).then(
    () => res,
  );
}

describe("POST /api/auth/login", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_PASSWORD", "correct-admin-password");
    vi.stubEnv("SESSION_SECRET", "s".repeat(48));
    Object.assign(state, { failures: 0, inserted: 0, invites: [], dinnerGuests: [] });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("refuses to sign anyone in when ADMIN_PASSWORD is unset", async () => {
    vi.stubEnv("ADMIN_PASSWORD", "");
    const res = await call("admin");
    expect(res.statusCode).toBe(500);
    expect(res.body.token).toBeUndefined();
  });

  it("refuses to sign anyone in when SESSION_SECRET is missing or short", async () => {
    vi.stubEnv("SESSION_SECRET", "too-short");
    const res = await call("correct-admin-password");
    expect(res.statusCode).toBe(500);
  });

  it("signs in the admin with a verifiable token", async () => {
    const res = await call("correct-admin-password");
    expect(res.statusCode).toBe(200);
    expect(verifySessionToken(res.body.token)).toMatchObject({ role: "admin", inviteGroupId: null });
  });

  it("rejects the retired shared guest passwords", async () => {
    for (const password of ["dinner", "church", "admin"]) {
      const res = await call(password);
      expect(res.statusCode).toBe(401);
    }
    expect(state.inserted).toBe(3);
  });

  it("keeps the admin password as an exact match", async () => {
    vi.stubEnv("ADMIN_PASSWORD", "Correct-Admin-Pass");
    expect((await call("Correct-Admin-Pass")).statusCode).toBe(200);
    for (const wrong of ["correct-admin-pass", "Correct Admin Pass", "correctadminpass"]) {
      const res = await call(wrong);
      expect(res.statusCode).toBe(401);
    }
    expect(state.inserted).toBe(3);
  });

  it("derives the role from the invite", async () => {
    state.invites = [{ id: "invite-1", invite_password: "marcus-lee-maple" }];
    state.dinnerGuests = [{ id: "guest-1" }];
    const full = await call("marcus-lee-maple");
    expect(verifySessionToken(full.body.token)).toMatchObject({ role: "full", inviteGroupId: "invite-1" });

    state.dinnerGuests = [];
    const lunch = await call("marcus-lee-maple");
    expect(verifySessionToken(lunch.body.token)).toMatchObject({ role: "lunch", inviteGroupId: "invite-1" });
  });

  it("matches invite passwords ignoring case, spaces, and hyphens, including legacy passwords", async () => {
    state.invites = [
      { id: "invite-1", invite_password: "marcus-lee-maple" },
      { id: "invite-2", invite_password: "rose-sage-lake-1234" },
    ];
    state.dinnerGuests = [];

    for (const variant of ["Marcus Lee Maple", "marcusleemaple", "  MARCUS - lee   MAPLE  "]) {
      const res = await call(variant);
      expect(res.statusCode).toBe(200);
      expect(verifySessionToken(res.body.token)).toMatchObject({ role: "lunch", inviteGroupId: "invite-1" });
    }

    for (const legacyVariant of ["rose-sage-lake-1234", "Rose Sage Lake 1234", "rosesagelake1234"]) {
      const res = await call(legacyVariant);
      expect(res.statusCode).toBe(200);
      expect(verifySessionToken(res.body.token)).toMatchObject({ role: "lunch", inviteGroupId: "invite-2" });
    }

    const blankPunctuation = await call("---");
    expect(blankPunctuation.statusCode).toBe(401);
    expect(state.inserted).toBe(1);
  });

  it("sends dinner details only to dinner invitees and admins", async () => {
    const admin = await call("correct-admin-password");
    expect(admin.body.dinnerEvent).toMatchObject({ id: "dinner" });

    state.invites = [{ id: "invite-1", invite_password: "marcus-lee-maple" }];
    state.dinnerGuests = [{ id: "guest-1" }];
    const full = await call("marcus-lee-maple");
    expect(full.body.dinnerEvent).toMatchObject({ id: "dinner" });

    state.dinnerGuests = [];
    const lunch = await call("marcus-lee-maple");
    expect(lunch.body).not.toHaveProperty("dinnerEvent");
    // Nothing from the dinner event may appear anywhere in a lunch response.
    const serialized = JSON.stringify(lunch.body);
    for (const value of Object.values(full.body.dinnerEvent).filter((field) => String(field).length > 8)) {
      expect(serialized.includes(String(value))).toBe(false);
    }
  });

  it("never signs in the admin from an invite link", async () => {
    const res = await call("correct-admin-password", {}, { via: "link" });
    expect(res.statusCode).toBe(401);
    expect(res.body.token).toBeUndefined();
    expect(state.inserted).toBe(1);
  });

  it("signs a guest in from an invite link", async () => {
    state.invites = [{ id: "invite-1", invite_password: "marcus-lee-maple" }];
    const res = await call("marcus-lee-maple", {}, { via: "link" });
    expect(res.statusCode).toBe(200);
    expect(verifySessionToken(res.body.token)).toMatchObject({ role: "lunch", inviteGroupId: "invite-1" });
  });

  it("locks out an IP after too many failures, even for the right password", async () => {
    state.failures = maxFailuresPerWindow;
    const res = await call("correct-admin-password");
    expect(res.statusCode).toBe(429);
    expect(res.headers["Retry-After"]).toBe("900");
  });
});
