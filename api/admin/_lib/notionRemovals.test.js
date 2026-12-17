import { afterEach, describe, expect, it, vi } from "vitest";
import { restoreRemovedPages } from "../notion-sync.js";
import { archiveNotionPage, restoreNotionPage } from "./notionClient.js";

const config = { token: "test-token", dataSourceId: "test-source" };

function fakeSupabase() {
  const updates = [];
  return {
    updates,
    from: () => ({
      update: (values) => ({
        eq: async (column, id) => {
          updates.push({ values, column, id });
          return { error: null };
        },
      }),
    }),
  };
}

describe("restoring pages removed in Notion (issue #114)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("takes the page out of Notion's trash, the reverse of archiving", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ id: "gone" }) }));
    await restoreNotionPage(config, "gone", fetchImpl);
    await archiveNotionPage(config, "gone", fetchImpl);
    const bodies = fetchImpl.mock.calls.map(([url, init]) => [init.method, url.split("/v1/")[1], JSON.parse(init.body)]);
    expect(bodies).toEqual([
      ["PATCH", "pages/gone", { in_trash: false }],
      ["PATCH", "pages/gone", { in_trash: true }],
    ]);
  });

  it("restores each chosen page and records the edit time Notion gives it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ id: "gone", last_edited_time: "2026-12-05T00:00:00.000Z" }) })),
    );
    const supabase = fakeSupabase();
    const result = await restoreRemovedPages(supabase, config, [{ groupId: "g1", pageId: "gone", hostGuestId: "h1" }]);
    expect(result).toEqual({ restored: 1, failed: 0 });
    expect(supabase.updates).toEqual([
      { values: expect.objectContaining({ notion_last_edited_at: "2026-12-05T00:00:00.000Z" }), column: "id", id: "h1" },
    ]);
  });

  it("counts a failed restore so the invite stays in the review", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404, json: async () => ({ message: "not found" }) })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await restoreRemovedPages(fakeSupabase(), config, [{ groupId: "g1", pageId: "gone", hostGuestId: "h1" }]);
    expect(result).toEqual({ restored: 0, failed: 1 });
  });
});
