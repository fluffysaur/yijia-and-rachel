import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invitePasswordWords, normalizeInvitePassword } from "../invitePassword.js";
import { createSessionToken } from "../session.js";
import { cappedSupabase } from "../testing/cappedSupabase.js";

const db = vi.hoisted(() => ({ current: null }));

vi.mock("../supabase.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getServiceClient: () => db.current,
}));

const { default: handler } = await import("./invite-passwords.js");

function call(token) {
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
  return handler({ method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {} }, res).then(() => res);
}

describe("POST /api/admin/settings/invite-passwords", () => {
  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", "s".repeat(48));
    db.current = cappedSupabase({
      invite_groups: [
        { id: "g1", group_name: "Marcus Lee", invite_password: "old-rose-sage-1234" },
        { id: "g2", group_name: "Marcus Lee", invite_password: "old-gold-ivory-5678" },
        { id: "g3", group_name: "José Álvarez", invite_password: "old-dove-pearl-9012" },
        { id: "g4", group_name: "陈伟明", invite_password: "old-bloom-vow-3456" },
      ],
      invite_guests: [
        { id: "gu1", invite_group_id: "g1", name: "Marcus Lee", is_plus_one: false, sort_order: 0 },
        { id: "gu2", invite_group_id: "g2", name: "Marcus Lee", is_plus_one: false, sort_order: 0 },
        { id: "gu3", invite_group_id: "g3", name: "José Álvarez", is_plus_one: false, sort_order: 0 },
        { id: "gu4", invite_group_id: "g4", name: "陈伟明", is_plus_one: false, sort_order: 0 },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("regenerates all passwords using each main guest's name + word and keeps same-name invites distinct", async () => {
    const { token } = createSessionToken("admin");
    const res = await call(token);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ updated: 4 });

    const groups = db.current.tables.invite_groups;
    const passwords = groups.map((g) => g.invite_password);
    expect(new Set(passwords.map(normalizeInvitePassword)).size).toBe(4);

    expect(groups[0].invite_password).toMatch(/^marcus-lee-[a-z]+$/);
    expect(groups[1].invite_password).toMatch(/^marcus-lee-[a-z]+$/);
    expect(groups[0].invite_password).not.toBe(groups[1].invite_password);
    expect(groups[2].invite_password).toMatch(/^jose-alvarez-[a-z]+$/);
    expect(groups[3].invite_password).toMatch(/^guest-[a-z]+$/);

    for (const pw of passwords) {
      const word = pw.split("-").at(-1);
      expect(invitePasswordWords).toContain(word);
    }
  });
});
