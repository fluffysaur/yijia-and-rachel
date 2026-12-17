import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cappedSupabase } from "./testing/cappedSupabase.js";
import { createSessionToken } from "./session.js";

const state = vi.hoisted(() => ({ db: null, push: null, pushes: [], notionReads: 0 }));

vi.mock("./supabase.js", async (importOriginal) => ({ ...(await importOriginal()), getServiceClient: () => state.db }));
vi.mock("./notionClient.js", async (importOriginal) => ({
  ...(await importOriginal()),
  readNotionConfig: () => ({ token: "test-token", dataSourceId: "test-source" }),
  fetchNotionGuestPages: async () => {
    state.notionReads += 1;
    return [];
  },
}));
vi.mock("./notionPush.js", () => ({
  pushToNotionSafely: async (_supabase, options) => {
    state.pushes.push(options);
    return state.push();
  },
}));

const { default: handler } = await import("../notion-sync.js");

async function put(role = "admin") {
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
  const headers = { authorization: `Bearer ${createSessionToken(role, "g1").token}` };
  await handler({ method: "PUT", query: {}, headers }, res);
  return res;
}

describe("PUT /api/admin/notion-sync (Update Notion)", () => {
  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", "s".repeat(48));
    state.pushes = [];
    state.notionReads = 0;
    state.db = cappedSupabase({
      invite_guests: [
        { id: "a", invite_group_id: "g1", notion_sync_pending: true },
        { id: "b", invite_group_id: "g2", notion_sync_pending: true },
      ],
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("sends everything waiting without reading Notion's guest list", async () => {
    state.push = () => {
      state.db.tables.invite_guests.forEach((guest) => (guest.notion_sync_pending = false));
      return { updated: 2, deferred: 0, failed: 0, errors: [] };
    };
    const res = await put();
    expect(res.body).toEqual({ waiting: 0, needsReview: 0, failed: false });
    expect(state.pushes).toEqual([
      { pendingOnly: true, includeTable: true, includePlusOneName: true, includeStructure: true },
    ]);
    expect(state.notionReads).toBe(0);
  });

  it("reports what is still waiting when Notion refuses a change or an invite needs review", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.push = () => ({ updated: 0, deferred: 1, failed: 1, errors: ["boom"] });
    expect((await put()).body).toEqual({ waiting: 2, needsReview: 1, failed: true });
  });

  it("is for admins only", async () => {
    const res = await put("full");
    expect(res.statusCode).toBeGreaterThanOrEqual(401);
    expect(state.pushes).toEqual([]);
  });
});
