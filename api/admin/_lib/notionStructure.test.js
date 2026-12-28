import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { archiveNotionPage, notionTiming } from "./notionClient.js";
import { archiveGroupPages, markNotionPending, pushToNotion } from "./notionPush.js";
import { buildKidsNamesUpdate, buildStructureUpdate, desiredStructure } from "./notionWriteback.js";

// In-memory stand-in for the Supabase calls the push makes (select, update, in, eq, is, not).
function fakeSupabase(tables) {
  return {
    tables,
    from(table) {
      const filters = [];
      let patch = null;
      let window = null;
      const builder = {
        select: () => builder,
        order: () => builder,
        range: (from, to) => ((window = [from, to + 1]), builder),
        update: (values) => ((patch = values), builder),
        upsert: (values) => {
          const stored = tables[table].find((row) => row.key === values.key);
          if (stored) Object.assign(stored, values);
          else tables[table].push({ ...values });
          return builder;
        },
        not: (column, _op, value) => (filters.push((row) => row[column] !== value), builder),
        is: (column, value) => (filters.push((row) => (row[column] ?? null) === value), builder),
        in: (column, values) => (filters.push((row) => values.includes(row[column])), builder),
        eq: (column, value) => (filters.push((row) => row[column] === value), builder),
        then(resolve) {
          const matched = tables[table].filter((row) => filters.every((filter) => filter(row)));
          const rows = window ? matched.slice(...window) : matched;
          if (patch) rows.forEach((row) => Object.assign(row, patch));
          // Copies, like a real response: later writes must not change rows already read.
          resolve({ data: rows.map((row) => ({ ...row })), error: null });
        },
      };
      return builder;
    },
  };
}

function notionPage(id, props = {}, edited = "2026-12-01T00:00:00.000Z") {
  return {
    id,
    object: "page",
    last_edited_time: edited,
    properties: {
      "Guest Name": { title: [{ plain_text: props.name ?? "" }] },
      Category: { select: props.category ? { name: props.category } : null },
      Sort: props.sort === undefined ? undefined : { number: props.sort },
      Church: { checkbox: props.church ?? false },
      Dinner: { checkbox: props.dinner ?? false },
      "Church +1": { checkbox: false },
      "Dinner +1": { checkbox: false },
      "Church Kids": { number: 0 },
      "Dinner Kids": { number: 0 },
      RSVP: { status: { name: "Not Sent" } },
      Notes: { rich_text: [] },
      Table: { select: null },
    },
  };
}

function seed() {
  return fakeSupabase({
    site_settings: [{ key: "guest_list_cutover_at", value: "2026-12-01T00:00:00Z" }],
    invite_groups: [
      { id: "g1", group_name: "Sample Host", category: "Family", sort_order: 1, invited_at: null, notion_group_key: "solo:p1" },
      { id: "g2", group_name: "Another Host", category: "Family", sort_order: 0, invited_at: null, notion_group_key: null },
    ],
    invite_guests: [
      { id: "h1", invite_group_id: "g1", name: "Sample Host", is_plus_one: false, slot_type: "guest", sort_order: 0, church_invited: true, dinner_invited: true, notion_page_id: "p1", notion_sync_pending: false },
      { id: "s1", invite_group_id: "g1", name: "Plus One", is_plus_one: true, slot_type: "plus_one", sort_order: 1, church_invited: true, dinner_invited: true, notion_page_id: null, notion_sync_pending: false },
      { id: "h2", invite_group_id: "g2", name: "Another Host", is_plus_one: false, slot_type: "guest", sort_order: 0, church_invited: true, dinner_invited: false, notion_page_id: null, notion_sync_pending: true },
    ],
    rsvp_responses: [],
  });
}

function notionApi({ pages = {}, failOn = null } = {}) {
  const calls = [];
  const fetchImpl = vi.fn(async (url, init) => {
    const method = init.method;
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method, url, body });
    if (failOn && failOn({ method, url, body })) return { ok: false, status: 500, json: async () => ({ message: "boom" }) };
    if (url.endsWith(`/data_sources/test-source`) && method === "GET") return { ok: true, json: async () => ({ properties: { Sort: {} } }) };
    if (url.endsWith("/pages") && method === "POST") return { ok: true, json: async () => notionPage("new-page", {}, "2026-12-02T00:00:00.000Z") };
    const id = url.split("/").pop();
    if (method === "GET") return { ok: true, json: async () => pages[id] ?? notionPage(id) };
    return { ok: true, json: async () => ({ id, last_edited_time: "2026-12-03T00:00:00.000Z" }) };
  });
  return { fetchImpl, calls };
}

describe("structure push (issue #91)", () => {
  beforeEach(() => {
    vi.stubEnv("NOTION_TOKEN", "test-token");
    vi.stubEnv("NOTION_GUEST_DATA_SOURCE_ID", "test-source");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("adds the Kids Names column when missing and writes the kids' names, new children included", async () => {
    const supabase = seed();
    const kid = (id, order, name, key) => ({ id, invite_group_id: "g1", name: "Child", custom_name: name, is_plus_one: true, slot_type: "child", sort_order: order, church_invited: true, dinner_invited: false, notion_page_id: key, notion_sync_pending: false });
    supabase.tables.invite_guests.push(kid("k2", 3, "Lexi", null), kid("k1", 2, "Millie", "p1:child:1"));
    const { fetchImpl, calls } = notionApi();
    const result = await pushToNotion(supabase, { groupIds: ["g1"], includePlusOneName: true, includeStructure: true, gapMs: 0, fetchImpl });
    expect(result).toMatchObject({ updated: 1, failed: 0 });
    const patches = calls.filter((call) => call.method === "PATCH");
    expect(patches[0]).toMatchObject({ url: expect.stringContaining("data_sources"), body: { properties: { "Kids Names": { rich_text: {} } } } });
    expect(patches[1].body.properties["Kids Names"].rich_text[0].text.content).toBe("Millie, Lexi");
    expect(patches[1].body.properties["Church Kids"]).toEqual({ number: 2 });
  });

  it("keeps requests from a general link, and the guest's mobile number, out of Notion (issue #172)", async () => {
    const supabase = seed();
    const mobile = "+6580000000";
    const asked = { church_invited: false, dinner_invited: false, church_attending: false, dinner_attending: false, dinner_request: "requested" };
    supabase.tables.invite_groups.forEach((group) => (group.mobile = mobile));
    // g1: the +1 and one child have only asked; the other child is confirmed for lunch.
    Object.assign(supabase.tables.invite_guests[1], { ...asked, custom_name: "Asked Adult", notion_page_id: "p1:plus_one:1" });
    const kid = (id, order, name, values) => ({ id, invite_group_id: "g1", name: "Child", custom_name: name, is_plus_one: true, slot_type: "child", sort_order: order, notion_page_id: null, ...values });
    supabase.tables.invite_guests.push(
      kid("k1", 2, "Asked Child", asked),
      kid("k2", 3, "Coming Child", { ...asked, church_invited: true, church_attending: true }),
    );
    // g2: a new invite whose main guest has only asked.
    Object.assign(supabase.tables.invite_guests[2], asked);
    supabase.tables.rsvp_responses.push({ id: "r1", invite_group_id: "g1" }, { id: "r2", invite_group_id: "g2" });

    const { fetchImpl, calls } = notionApi();
    const push = () => pushToNotion(supabase, { groupIds: ["g1", "g2"], includePlusOneName: true, includeStructure: true, gapMs: 0, fetchImpl });
    expect(await push()).toMatchObject({ updated: 1, failed: 0 });
    expect(await markNotionPending(supabase, { groupIds: ["g2"] })).toBe(false);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    const written = calls.find((call) => call.method === "PATCH" && call.url.endsWith("/pages/p1")).body.properties;
    expect(written["Church Kids"]).toEqual({ number: 1 });
    expect(written["Dinner Kids"]).toBeUndefined();
    expect(written["Kids Names"].rich_text[0].text.content).toBe("Coming Child");
    expect(JSON.stringify(calls)).not.toContain("Asked");

    // Once approved, the invite gets its page like any other. The number still never leaves the website.
    Object.assign(supabase.tables.invite_guests[2], { dinner_invited: true, dinner_attending: true, dinner_request: null });
    expect(await markNotionPending(supabase, { groupIds: ["g2"] })).toBe(true);
    await push();
    expect(calls.filter((call) => call.method === "POST" && call.url.endsWith("/pages"))).toHaveLength(1);
    expect(JSON.stringify(calls)).not.toContain("80000000");
  });

  it("leaves Notion's Kids Names alone when the website has none or the same names", () => {
    const page = { properties: { "Kids Names": { rich_text: [{ plain_text: "Lexi, Millie" }] } } };
    expect(buildKidsNamesUpdate([null, ""], page)).toBeNull();
    expect(buildKidsNamesUpdate(undefined, page)).toBeNull();
    expect(buildKidsNamesUpdate(["Millie", "Lexi"], page)).toBeNull();
    expect(buildKidsNamesUpdate(["Millie"], page)).not.toBeNull();
  });

  it("describes an invite from website rows and diffs it against a page", () => {
    const supabase = seed();
    const desired = desiredStructure(supabase.tables.invite_groups[0], supabase.tables.invite_guests.slice(0, 2));
    expect(desired).toMatchObject({ name: "Sample Host", category: "Family", sort: 1, church: true, churchPlusOnes: 1, churchKids: 0 });
    expect(buildStructureUpdate(desired, notionPage("p1", { name: "Sample Host", category: "Family", sort: 1, church: true, dinner: true })))
      .toEqual({ "Church +1": { checkbox: true }, "Dinner +1": { checkbox: true } });
  });

  it("writes only the changed Sort for an existing invite and clears pending", async () => {
    const supabase = seed();
    const { fetchImpl, calls } = notionApi({
      pages: { p1: { ...notionPage("p1", { name: "Sample Host", category: "Family", sort: 5, church: true, dinner: true }), properties: { ...notionPage("p1", { name: "Sample Host", category: "Family", sort: 5, church: true, dinner: true }).properties, "Church +1": { checkbox: true }, "Dinner +1": { checkbox: true } } } },
    });
    const result = await pushToNotion(supabase, { groupIds: ["g1"], includeStructure: true, gapMs: 0, fetchImpl });
    expect(result).toMatchObject({ updated: 1, failed: 0 });
    const patch = calls.find((call) => call.method === "PATCH" && call.url.endsWith("/pages/p1"));
    expect(patch.body.properties).toEqual({ Sort: { number: 1 } });
    expect(supabase.tables.invite_guests.find((guest) => guest.id === "h1").notion_sync_pending).toBe(false);
  });

  it("lowers the Notion +1 and kids counts and renumbers slot keys after a slot is removed", async () => {
    const supabase = seed();
    const guests = supabase.tables.invite_guests;
    // Host p1 had a +1 and two kids; the first kid was removed on the website.
    guests.splice(1, 1);
    guests.push(
      { id: "k2", invite_group_id: "g1", name: "Child", is_plus_one: true, slot_type: "child", sort_order: 3, church_invited: true, dinner_invited: false, notion_page_id: "p1:child:2" },
    );
    const stale = notionPage("p1", { name: "Sample Host", category: "Family", sort: 1, church: true, dinner: true });
    stale.properties["Church +1"] = { checkbox: true };
    stale.properties["Dinner +1"] = { checkbox: true };
    stale.properties["Church Kids"] = { number: 2 };
    const { fetchImpl, calls } = notionApi({ pages: { p1: stale } });
    const result = await pushToNotion(supabase, { groupIds: ["g1"], includeStructure: true, gapMs: 0, fetchImpl });
    expect(result.failed).toBe(0);
    const patch = calls.find((call) => call.method === "PATCH" && call.url.endsWith("/pages/p1"));
    expect(patch.body.properties).toEqual({
      "Church +1": { checkbox: false },
      "Dinner +1": { checkbox: false },
      "Church Kids": { number: 1 },
    });
    expect(guests.find((guest) => guest.id === "k2").notion_page_id).toBe("p1:child:1");
  });

  describe("when Notion was edited since the website last saw the page (issue #114)", () => {
    const stalePage = (props = {}) => {
      const page = notionPage("p1", { name: "Sample Host", category: "Family", sort: 1, church: true, dinner: true, ...props });
      page.properties["Church +1"] = { checkbox: true };
      page.properties["Dinner +1"] = { checkbox: true };
      return page;
    };
    const seenBefore = (supabase) => {
      supabase.tables.invite_guests.find((guest) => guest.id === "h1").notion_last_edited_at = "2026-11-30T00:00:00.000Z";
    };

    it("writes nothing, not even the structure, keeps the invite pending and marks it Notion changed", async () => {
      const supabase = seed();
      seenBefore(supabase);
      const { fetchImpl, calls } = notionApi({ pages: { p1: stalePage({ name: "Renamed In Notion" }) } });
      const result = await pushToNotion(supabase, { groupIds: ["g1"], includeStructure: true, gapMs: 0, fetchImpl });
      expect(result).toMatchObject({ updated: 0, deferred: 1, failed: 0 });
      expect(calls.some((call) => call.method === "PATCH" && call.url.endsWith("/pages/p1"))).toBe(false);
      expect(supabase.tables.invite_guests.find((guest) => guest.id === "h1").notion_sync_pending).toBe(true);
      const marker = supabase.tables.site_settings.find((row) => row.key === "notion_changed_groups");
      expect(JSON.parse(marker.value)).toEqual(["g1"]);
    });

    it("still pushes a Sort-only difference: the website's order always wins", async () => {
      const supabase = seed();
      seenBefore(supabase);
      const { fetchImpl, calls } = notionApi({ pages: { p1: stalePage({ sort: 9 }) } });
      const result = await pushToNotion(supabase, { groupIds: ["g1"], includeStructure: true, gapMs: 0, fetchImpl });
      expect(result).toMatchObject({ updated: 1, deferred: 0 });
      const patch = calls.find((call) => call.method === "PATCH" && call.url.endsWith("/pages/p1"));
      expect(patch.body.properties).toEqual({ Sort: { number: 1 } });
    });

    it("clears the marker once the push goes through", async () => {
      const supabase = seed();
      supabase.tables.site_settings.push({ key: "notion_changed_groups", value: JSON.stringify(["g1"]) });
      const { fetchImpl } = notionApi({ pages: { p1: stalePage({ sort: 9 }) } });
      await pushToNotion(supabase, { groupIds: ["g1"], includeStructure: true, gapMs: 0, fetchImpl });
      const marker = supabase.tables.site_settings.find((row) => row.key === "notion_changed_groups");
      expect(JSON.parse(marker.value)).toEqual([]);
    });
  });

  it("creates a page for a website-only invite, links it, and keys its slots for the next sync", async () => {
    const supabase = seed();
    supabase.tables.invite_guests.push({ id: "s2", invite_group_id: "g2", name: "Plus One", is_plus_one: true, slot_type: "plus_one", sort_order: 1, church_invited: true, dinner_invited: false, notion_page_id: null });
    const { fetchImpl, calls } = notionApi();
    const result = await pushToNotion(supabase, { groupIds: ["g2"], includeStructure: true, gapMs: 0, fetchImpl });
    expect(result.failed).toBe(0);
    const create = calls.find((call) => call.method === "POST" && call.url.endsWith("/pages"));
    expect(create.body.parent).toEqual({ type: "data_source_id", data_source_id: "test-source" });
    expect(create.body.properties.Category).toEqual({ select: { name: "Family" } });
    expect(create.body.properties.Sort).toEqual({ number: 0 });
    expect(create.body.properties["Guest Name"].title[0].text.content).toBe("Another Host");
    const guests = supabase.tables.invite_guests;
    expect(guests.find((guest) => guest.id === "h2")).toMatchObject({ notion_page_id: "new-page", notion_sync_pending: false });
    expect(guests.find((guest) => guest.id === "s2").notion_page_id).toBe("new-page:plus_one:1");
    expect(supabase.tables.invite_groups[1].notion_group_key).toBe("solo:new-page");
  });

  it("leaves the invite pending and reports the error when Notion fails", async () => {
    const supabase = seed();
    const { fetchImpl } = notionApi({ failOn: ({ method, url }) => method === "PATCH" && url.endsWith("/pages/p1") });
    const result = await pushToNotion(supabase, { groupIds: ["g1"], includeStructure: true, gapMs: 0, fetchImpl });
    expect(result.failed).toBe(1);
    expect(result.errors[0]).toMatch(/boom/);
    expect(supabase.tables.invite_guests.find((guest) => guest.id === "h1").notion_sync_pending).toBe(true);
  });

  it("adds the Sort column to Notion when it is missing", async () => {
    const supabase = seed();
    const { fetchImpl, calls } = notionApi();
    const original = fetchImpl.getMockImplementation();
    fetchImpl.mockImplementation(async (url, init) =>
      url.endsWith("/data_sources/test-source") && init.method === "GET"
        ? (calls.push({ method: "GET", url }), { ok: true, json: async () => ({ properties: {} }) })
        : original(url, init),
    );
    await pushToNotion(supabase, { groupIds: ["g1"], includeStructure: true, gapMs: 0, fetchImpl });
    const patch = calls.find((call) => call.method === "PATCH" && call.url.endsWith("/data_sources/test-source"));
    expect(patch.body.properties).toEqual({ Sort: { number: { format: "number" } } });
  });

  it("does nothing structural before the cutover", async () => {
    const supabase = seed();
    supabase.tables.site_settings.length = 0;
    const { fetchImpl, calls } = notionApi();
    await pushToNotion(supabase, { groupIds: ["g1"], includeStructure: true, gapMs: 0, fetchImpl });
    expect(calls.some((call) => call.url.includes("data_sources"))).toBe(false);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("throttles writes and stops at the time budget, leaving the rest pending", async () => {
    const supabase = seed();
    const sleep = vi.spyOn(notionTiming, "sleep").mockResolvedValue();
    const { fetchImpl } = notionApi();
    const result = await pushToNotion(supabase, { groupIds: ["g1", "g2"], includeStructure: true, gapMs: 340, fetchImpl });
    expect(sleep).toHaveBeenCalledWith(340);
    expect(result.remaining).toBeUndefined();

    const slow = seed();
    const budgeted = await pushToNotion(slow, { groupIds: ["g1", "g2"], includeStructure: true, gapMs: 0, budgetMs: -1, fetchImpl });
    expect(budgeted.remaining).toBe(2);
    expect(slow.tables.invite_guests.filter((guest) => guest.notion_sync_pending).map((guest) => guest.id).sort()).toEqual(["h1", "h2"]);
    sleep.mockRestore();
  });
});

describe("waiting for Update Notion", () => {
  beforeEach(() => {
    vi.stubEnv("NOTION_TOKEN", "test-token");
    vi.stubEnv("NOTION_GUEST_DATA_SOURCE_ID", "test-source");
  });
  afterEach(() => vi.unstubAllEnvs());

  const guestOf = (supabase, id) => supabase.tables.invite_guests.find((guest) => guest.id === id);

  it("flags only the saved invite's main guest and stamps it as edited", async () => {
    const supabase = seed();
    guestOf(supabase, "h2").notion_sync_pending = false;
    expect(await markNotionPending(supabase, { groupIds: ["g1"] })).toBe(true);
    expect(guestOf(supabase, "h1")).toMatchObject({ notion_sync_pending: true, updated_at: expect.any(String) });
    expect(guestOf(supabase, "s1").notion_sync_pending).not.toBe(true);
    expect(guestOf(supabase, "h2").notion_sync_pending).not.toBe(true);
  });

  it("does not make a renumbered invite look newly edited", async () => {
    const supabase = seed();
    const before = guestOf(supabase, "h1").updated_at;
    await markNotionPending(supabase, { groupIds: ["g1"], touch: false });
    expect(guestOf(supabase, "h1").notion_sync_pending).toBe(true);
    expect(guestOf(supabase, "h1").updated_at).toBe(before);
  });

  it("keeps an edit waiting when it was saved while the update was running", async () => {
    const supabase = seed();
    guestOf(supabase, "h1").updated_at = "2026-12-01T00:00:00Z";
    const { fetchImpl: real } = notionApi();
    const fetchImpl = vi.fn(async (...args) => {
      guestOf(supabase, "h1").updated_at = "2026-12-01T00:00:05Z";
      return real(...args);
    });
    const result = await pushToNotion(supabase, { groupIds: ["g1"], includeStructure: true, gapMs: 0, fetchImpl });
    expect(result.failed).toBe(0);
    expect(guestOf(supabase, "h1").notion_sync_pending).toBe(true);
  });
});

describe("archiveGroupPages", () => {
  beforeEach(() => {
    vi.stubEnv("NOTION_TOKEN", "test-token");
    vi.stubEnv("NOTION_GUEST_DATA_SOURCE_ID", "test-source");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("moves the host page to the trash once, never deleting", async () => {
    const supabase = seed();
    supabase.tables.invite_guests[1].notion_page_id = "p1:plus_one:1";
    const { fetchImpl, calls } = notionApi();
    const result = await archiveGroupPages(supabase, ["g1"], { gapMs: 0, fetchImpl });
    expect(result).toEqual({ archived: 1, failed: 0, errors: [] });
    expect(calls).toEqual([{ method: "PATCH", url: "https://api.notion.com/v1/pages/p1", body: { in_trash: true } }]);
  });

  it("reports a failed archive so the caller keeps the invite", async () => {
    const supabase = seed();
    const { fetchImpl } = notionApi({ failOn: () => true });
    expect(await archiveGroupPages(supabase, ["g1"], { gapMs: 0, fetchImpl })).toMatchObject({ failed: 1 });
  });

  it("is a no-op for an invite with no Notion page", async () => {
    const { fetchImpl } = notionApi();
    expect(await archiveGroupPages(seed(), ["g2"], { gapMs: 0, fetchImpl })).toEqual({ archived: 0, failed: 0, errors: [] });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("Notion rate limits", () => {
  it("waits for Retry-After and retries a 429", async () => {
    const sleep = vi.spyOn(notionTiming, "sleep").mockResolvedValue();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429, headers: { get: () => "2" }, json: async () => ({ message: "slow down" }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ id: "p1" }) });
    await archiveNotionPage({ token: "t", dataSourceId: "d" }, "p1", fetchImpl);
    expect(sleep).toHaveBeenCalledWith(2000);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    sleep.mockRestore();
  });
});
