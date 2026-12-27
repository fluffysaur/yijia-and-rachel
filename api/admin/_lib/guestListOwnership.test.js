// Issue #90: field ownership, and the one-time cutover that seeds category and order from Notion.
import { describe, expect, it, vi } from "vitest";
import { applyDiff, loadExisting, readCutover } from "../notion-sync.js";
import { fetchNotionGuestPages, guestListSorts } from "./notionClient.js";
import {
  CUTOVER_SETTING_KEY,
  NOTION_OWNED_FIELDS,
  SITE_OWNED_FIELDS,
  keepSiteFields,
  ownerOf,
  siteWinsAfterCutover,
} from "./guestListOwnership.js";
import { buildPlannedGroups, diffNotionSync, parseNotionPage } from "./notionSync.js";
import { cappedSupabase } from "./testing/cappedSupabase.js";

// Placeholder guests only: the repo is public.
function row(pageId, name, overrides = {}) {
  return {
    pageId,
    name,
    church: true,
    dinner: false,
    churchPlusOnes: 0,
    dinnerPlusOnes: 0,
    churchKids: 0,
    dinnerKids: 0,
    tableName: null,
    category: null,
    ...overrides,
  };
}

// Notion order: Family (A, B), Friends (C).
const notionRows = [
  row("pa", "Guest A", { category: "Family" }),
  row("pb", "Guest B", { category: "Family" }),
  row("pc", "Guest C", { category: "Friends" }),
];

function emptyDb() {
  return cappedSupabase({ invite_groups: [], invite_guests: [], rsvp_responses: [], site_settings: [] });
}

async function sync(supabase, rows = notionRows) {
  const planned = buildPlannedGroups(rows);
  const cutover = await readCutover(supabase);
  const diff = diffNotionSync(planned, await loadExisting(supabase), { cutover });
  const applied = await applyDiff(supabase, { diff, planned });
  return { diff, applied };
}

describe("ownership map", () => {
  it("lists no field as both site-owned and Notion-owned", () => {
    const overlap = Object.keys(SITE_OWNED_FIELDS).filter((field) => field in NOTION_OWNED_FIELDS);
    expect(overlap).toEqual([]);
  });

  it("labels every entry with its owner and a Notion column", () => {
    for (const entry of Object.values(SITE_OWNED_FIELDS)) {
      expect(entry).toMatchObject({ owner: "site", notionProperty: expect.any(String) });
    }
    for (const entry of Object.values(NOTION_OWNED_FIELDS)) expect(entry.owner).toBe("notion");
  });

  it("covers the site-owned fields from the issue", () => {
    expect(Object.keys(SITE_OWNED_FIELDS)).toEqual(
      expect.arrayContaining(["groupName", "guestName", "churchInvited", "dinnerInvited", "plusOneSlots", "kidSlots", "sentState", "rsvp", "dietary", "table", "category", "sortOrder"]),
    );
  });

  it("answers ownerOf and siteWinsAfterCutover", () => {
    expect(ownerOf("category")).toBe("site");
    expect(ownerOf("otherColumns")).toBe("notion");
    expect(ownerOf("somethingUnknown")).toBe("notion");
    expect(siteWinsAfterCutover("table")).toBe(true);
    expect(siteWinsAfterCutover("otherColumns")).toBe(false);
  });

  it("keeps the website's values for site-owned keys unless an admin took Notion's", () => {
    const fields = { name: "New", tableName: "T9", churchInvited: false, rsvp: { x: 1 }, notionPageId: "p1" };
    const current = { name: "Old", tableName: "T1", churchInvited: true };
    expect(keepSiteFields("guest", fields, current)).toMatchObject({
      name: "Old",
      tableName: "T1",
      churchInvited: true,
      notionPageId: "p1",
    });
    expect(keepSiteFields("guest", fields, current)).not.toHaveProperty("rsvp");
    expect(keepSiteFields("guest", fields, current, ["tableName"]).tableName).toBe("T9");
  });
});

describe("Notion query order", () => {
  it("sends Category then created time as explicit sorts on every page request", async () => {
    const bodies = [];
    const fetchImpl = vi.fn(async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      const first = bodies.length === 1;
      return {
        ok: true,
        json: async () => ({ results: [], has_more: first, next_cursor: first ? "c1" : null }),
      };
    });
    await fetchNotionGuestPages({ token: "t", dataSourceId: "d" }, fetchImpl);
    expect(bodies).toHaveLength(2);
    for (const body of bodies) expect(body.sorts).toEqual(guestListSorts);
    expect(guestListSorts).toEqual([
      { property: "Category", direction: "ascending" },
      { timestamp: "created_time", direction: "ascending" },
    ]);
  });

  it("reads the Category select and numbers groups within their category", () => {
    const page = (id, category) => ({
      id,
      properties: {
        "Guest Name": { type: "title", title: [{ plain_text: `Guest ${id}` }] },
        Church: { type: "checkbox", checkbox: true },
        Category: { type: "select", select: category ? { name: category } : null },
      },
    });
    const rows = [page("1", "Family"), page("2", "Family"), page("3", null), page("4", "Friends"), page("5", null)].map(parseNotionPage);
    expect(rows.map((entry) => entry.category)).toEqual(["Family", "Family", null, "Friends", null]);
    const { groups } = buildPlannedGroups(rows);
    expect(groups.map((group) => [group.category, group.sortOrder])).toEqual([
      ["Family", 0],
      ["Family", 1],
      [null, 0],
      ["Friends", 0],
      [null, 1],
    ]);
  });

  it("keeps rows with an empty Category as null with their own order, after named ones, and counts them", () => {
    const rows = [row("pa", "Guest A", { category: "Family" }), row("pb", "Guest B", { category: "Friends" }), row("pc", "Guest C"), row("pd", "Guest D")];
    const planned = buildPlannedGroups(rows);
    expect(planned.groups.map((group) => [group.category, group.sortOrder])).toEqual([
      ["Family", 0],
      ["Friends", 0],
      [null, 0],
      [null, 1],
    ]);
    expect(diffNotionSync(planned, []).uncategorisedCount).toBe(2);
    // After the cutover only new rows count, and only those with an empty Notion Category.
    expect(diffNotionSync(planned, [], { cutover: true }).uncategorisedCount).toBe(2);
  });
});

describe("seed mode (no cutover row)", () => {
  it("puts category and order on group creates and writes them with the cutover row", async () => {
    const supabase = emptyDb();
    expect(await readCutover(supabase)).toBe(false);
    const { diff, applied } = await sync(supabase);

    expect(diff.groupCreates.map((create) => [create.category, create.sortOrder])).toEqual([
      ["Family", 0],
      ["Family", 1],
      ["Friends", 0],
    ]);
    const stored = supabase.tables.invite_groups.map((group) => [group.group_name, group.category, group.sort_order]);
    expect(stored).toEqual([
      ["Guest A", "Family", 0],
      ["Guest B", "Family", 1],
      ["Guest C", "Friends", 0],
    ]);
    expect(supabase.tables.site_settings).toEqual([expect.objectContaining({ key: CUTOVER_SETTING_KEY })]);
    expect(applied.categorySeeded).toBe(true);
    expect(await readCutover(supabase)).toBe(true);
  });

  it("seeds category and order onto existing groups that lack them", async () => {
    const supabase = emptyDb();
    await sync(supabase);
    supabase.tables.site_settings = [];
    for (const group of supabase.tables.invite_groups) Object.assign(group, { category: null, sort_order: 0 });

    const { diff } = await sync(supabase);
    expect(diff.groupUpdates.map((update) => [update.category, update.sortOrder])).toEqual([
      ["Family", 0],
      ["Family", 1],
      ["Friends", 0],
    ]);
    expect(supabase.tables.invite_groups.map((group) => [group.category, group.sort_order])).toEqual([
      ["Family", 0],
      ["Family", 1],
      ["Friends", 0],
    ]);
  });
});

describe("after the cutover", () => {
  async function cutOverDb() {
    const supabase = emptyDb();
    await sync(supabase);
    return supabase;
  }

  it("does not reseed category or order from Notion", async () => {
    const supabase = await cutOverDb();
    const [a, b] = supabase.tables.invite_groups;
    // The admin re-ordered on the website: B before A, and recategorised A.
    Object.assign(a, { category: "Friends", sort_order: 5 });
    Object.assign(b, { sort_order: 0 });

    const { diff, applied } = await sync(supabase);
    expect(diff.cutover).toBe(true);
    expect(diff.groupUpdates).toEqual([]);
    expect(applied.categorySeeded).toBe(false);
    expect(supabase.tables.invite_groups.map((group) => [group.category, group.sort_order])).toEqual([
      ["Friends", 5],
      ["Family", 0],
      ["Friends", 0],
    ]);
    expect(supabase.tables.site_settings).toHaveLength(1);
  });

  it("gives a new Notion row its category, placed last, without touching existing invites", async () => {
    const supabase = await cutOverDb();
    // The website moved B out of Notion's category, so Family's last place is the website's, not Notion's.
    Object.assign(supabase.tables.invite_groups[1], { category: "Friends", sort_order: 1 });
    const { diff } = await sync(supabase, [
      ...notionRows,
      row("pd", "Guest D", { category: "Family" }),
      row("pe", "Guest E", { category: "Friends" }),
      row("pf", "Guest F", { category: "Colleagues" }),
      row("pg", "Guest G", { category: "Colleagues" }),
      row("ph", "Guest H"),
    ]);

    expect(diff.uncategorisedCount).toBe(1);
    expect(diff.groupUpdates).toEqual([]);
    expect(supabase.tables.invite_groups.map((group) => [group.group_name, group.category, group.sort_order])).toEqual([
      ["Guest A", "Family", 0],
      ["Guest B", "Friends", 1],
      ["Guest C", "Friends", 0],
      ["Guest D", "Family", 1],
      ["Guest E", "Friends", 2],
      ["Guest F", "Colleagues", 0],
      ["Guest G", "Colleagues", 1],
      ["Guest H", null, 0],
    ]);
  });

  it("does not overwrite site-owned fields from Notion", async () => {
    const supabase = await cutOverDb();
    const group = supabase.tables.invite_groups[0];
    group.group_name = "Renamed On Site";
    const guest = supabase.tables.invite_guests.find((entry) => entry.invite_group_id === group.id);
    Object.assign(guest, { name: "Renamed On Site", church_invited: false, dinner_invited: true, table_name: "Table 9" });

    const changed = [
      row("pa", "Guest A Edited", { category: "Family", church: true, dinner: false, tableName: "Table 1", churchPlusOnes: 1 }),
      notionRows[1],
      notionRows[2],
    ];
    const { diff } = await sync(supabase, changed);

    expect(diff.groupUpdates).toEqual([]);
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.guestInserts).toEqual([]);
    expect(diff.guestDeletes).toEqual([]);
    expect(supabase.tables.invite_groups[0].group_name).toBe("Renamed On Site");
    expect(guest).toMatchObject({ name: "Renamed On Site", church_invited: false, dinner_invited: true, table_name: "Table 9" });
  });

  it("writes a category the admin took from Notion in the review, never an order (issues #93, #114)", async () => {
    const supabase = emptyDb();
    const seeded = notionRows.map((entry) => ({ ...entry, lastEditedTime: "2026-11-20T09:00:00.000Z" }));
    await sync(supabase, seeded);
    const edited = seeded.map((entry) =>
      entry.pageId === "pa"
        ? { ...entry, category: "Friends", sortValue: 4, lastEditedTime: "2026-11-21T09:00:00.000Z" }
        : entry,
    );
    const guestA = supabase.tables.invite_guests.find((guest) => guest.notion_page_id === "pa");

    const planned = buildPlannedGroups(edited);
    const review = diffNotionSync(planned, await loadExisting(supabase), { cutover: true });
    expect(review.conflicts).toEqual([
      expect.objectContaining({ guestId: guestA.id, preferred: "notion", fields: [expect.objectContaining({ field: "category" })] }),
    ]);
    expect(review.sortWritebacks).toEqual([guestA.id]);

    const chosen = diffNotionSync(planned, await loadExisting(supabase), {
      cutover: true,
      conflictChoices: { [guestA.id]: "notion" },
    });
    await applyDiff(supabase, { diff: chosen, planned });
    expect(supabase.tables.invite_groups[0]).toMatchObject({ category: "Friends", sort_order: 0 });
    expect(supabase.tables.invite_groups[1]).toMatchObject({ category: "Family", sort_order: 1 });
  });

  it("keeps website-only groups and links Notion-only plumbing", async () => {
    const supabase = await cutOverDb();
    supabase.tables.invite_groups.push({ id: "site-only", group_name: "Website Only", notion_group_key: null, sort_order: 0 });
    const { diff } = await sync(supabase);
    expect(diff.groupDeletes).toEqual([]);
    expect(supabase.tables.invite_groups.some((group) => group.id === "site-only")).toBe(true);
  });

  describe("a Notion-linked group whose Notion row disappeared", () => {
    const planned = buildPlannedGroups([row("pa", "Guest A")]);
    const existingGroup = (id, key, hasRsvp) => ({
      id,
      groupName: id,
      notionGroupKey: key,
      hasRsvp,
      guests: [],
    });
    const existing = [existingGroup("g-a", "solo:pa", false), existingGroup("g-gone", "solo:gone", true)];

    it("is ignored after the cutover: nothing deleted, nothing flagged", () => {
      const diff = diffNotionSync(planned, existing, { cutover: true });
      expect(diff.groupDeletes).toEqual([]);
      expect(diff.flaggedCount).toBe(0);
    });

    it("is still deleted before the cutover", () => {
      const diff = diffNotionSync(planned, existing, { cutover: false });
      expect(diff.groupDeletes).toEqual([expect.objectContaining({ id: "g-gone", flagged: true })]);
      expect(diff.flaggedCount).toBe(1);
    });
  });

  it("still creates an invite for a new Notion row", async () => {
    const supabase = await cutOverDb();
    const { diff } = await sync(supabase, [...notionRows, row("pd", "Guest D", { category: "Family" })]);
    expect(diff.groupCreates).toEqual([expect.objectContaining({ groupName: "Guest D", category: "Family" })]);
  });

  it("lets an explicit Notion choice in the conflict review through", () => {
    const planned = buildPlannedGroups([row("pa", "Guest A", { tableName: "Table 1" })]);
    planned.groups[0].guests[0].notionEditedAt = "2026-11-02T00:00:00.000Z";
    const existing = [
      {
        id: "g1",
        groupName: "Guest A",
        notionGroupKey: "solo:pa",
        hasRsvp: false,
        guests: [
          {
            id: "x1",
            name: "Guest A",
            isPlusOne: false,
            slotType: "guest",
            notionPageId: "pa",
            churchInvited: true,
            dinnerInvited: false,
            sortOrder: 0,
            tableName: "Table 9",
            notionSyncPending: true,
            notionLastEditedAt: "2026-11-01T00:00:00.000Z",
            updatedAt: "2026-11-01T12:00:00.000Z",
          },
        ],
      },
    ];
    const kept = diffNotionSync(planned, existing, { cutover: true });
    expect(kept.conflicts).toHaveLength(1);
    const taken = diffNotionSync(planned, existing, { cutover: true, conflictChoices: { x1: "notion" } });
    expect(taken.guestUpdates[0].fields.tableName).toBe("Table 1");
  });
});
