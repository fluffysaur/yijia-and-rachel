import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pushToNotion } from "./notionPush.js";

// Minimal in-memory stand-in for the Supabase query builder calls notionPush makes.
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
                update: (values) => {
                    patch = values;
                    return builder;
                },
                not: (column, _op, value) => (filters.push((row) => row[column] !== value), builder),
                in: (column, values) => (filters.push((row) => values.includes(row[column])), builder),
                eq: (column, value) => (filters.push((row) => row[column] === value), builder),
                then(resolve) {
                    const matched = tables[table].filter((row) => filters.every((filter) => filter(row)));
                    const rows = window ? matched.slice(...window) : matched;
                    if (patch) rows.forEach((row) => Object.assign(row, patch));
                    resolve({ data: rows, error: null });
                },
            };
            return builder;
        },
    };
}

function notionPage(status, table = null) {
    return {
        properties: {
            RSVP: { status: status ? { name: status } : null },
            Notes: { rich_text: [] },
            Table: { select: table ? { name: table } : null },
        },
    };
}

function seed() {
    return fakeSupabase({
        invite_guests: [
            {
                id: "g1",
                invite_group_id: "answered",
                notion_page_id: "page-1",
                church_attending: true,
                dinner_attending: true,
                dietary_preference: "Halal",
                table_name: "Table 7",
                notion_sync_pending: false,
            },
            {
                id: "g2",
                invite_group_id: "answered",
                notion_page_id: "page-2",
                church_attending: false,
                dinner_attending: false,
                dietary_preference: "",
                notion_sync_pending: false,
            },
            {
                id: "slot",
                invite_group_id: "answered",
                notion_page_id: "page-1:plus_one:1",
                church_attending: true,
                dinner_attending: false,
                dietary_preference: "",
                notion_sync_pending: false,
            },
            {
                id: "g3",
                invite_group_id: "sent",
                notion_page_id: "page-3",
                church_attending: false,
                dinner_attending: false,
                dietary_preference: "",
                notion_sync_pending: false,
            },
        ],
        invite_groups: [
            { id: "answered", invited_at: "2026-11-01T00:00:00Z" },
            { id: "sent", invited_at: "2026-11-01T00:00:00Z" },
        ],
        rsvp_responses: [{ invite_group_id: "answered" }],
    });
}

describe("pushToNotion", () => {
    beforeEach(() => {
        vi.stubEnv("NOTION_TOKEN", "test-token");
        vi.stubEnv("NOTION_GUEST_DATA_SOURCE_ID", "test-source");
    });
    afterEach(() => vi.unstubAllEnvs());

    it("returns null when Notion is not configured", async () => {
        vi.stubEnv("NOTION_TOKEN", "");
        expect(await pushToNotion(seed(), { fetchImpl: vi.fn() })).toBeNull();
    });

    it("writes RSVP status for answered groups and Invited for invited ones, skipping unlinked slots", async () => {
        const supabase = seed();
        const writes = {};
        const fetchImpl = vi.fn(async (url, init) => {
            const pageId = url.split("/").pop();
            if (init.method === "PATCH") writes[pageId] = JSON.parse(init.body).properties;
            return { ok: true, json: async () => notionPage("Not Sent") };
        });

        const result = await pushToNotion(supabase, { fetchImpl });

        expect(result).toEqual({ updated: 3, unchanged: 0, deferred: 0, failed: 0, errors: [] });
        expect(writes["page-1"].RSVP.status.name).toBe("Attending Both");
        expect(writes["page-1"]["Dietary Restrictions"].multi_select).toEqual([{ name: "Halal" }]);
        expect(writes["page-2"].RSVP.status.name).toBe("Not Attending");
        expect(writes["page-3"]).toEqual({ RSVP: { status: { name: "Invited" } } });
        expect(writes["page-1"].Table).toBeUndefined();
        expect(Object.keys(writes)).not.toContain("page-1:plus_one:1");
        expect(supabase.tables.invite_guests.every((guest) => !guest.notion_sync_pending)).toBe(true);
    });

    it("replaces Save-The-Date with Invited and clears pending", async () => {
        const supabase = seed();
        const writes = {};
        const fetchImpl = vi.fn(async (url, init) => {
            if (init.method === "PATCH") writes[url.split("/").pop()] = JSON.parse(init.body).properties;
            return { ok: true, json: async () => notionPage("Save-The-Date") };
        });
        await pushToNotion(supabase, { guestIds: ["g3"], fetchImpl });
        expect(writes["page-3"]).toEqual({ RSVP: { status: { name: "Invited" } } });
        expect(supabase.tables.invite_guests.find((guest) => guest.id === "g3").notion_sync_pending).toBe(false);
    });

    it("retries a pending guest as Invited", async () => {
        const supabase = seed();
        supabase.tables.invite_guests.find((guest) => guest.id === "g3").notion_sync_pending = true;
        const writes = {};
        const fetchImpl = vi.fn(async (_url, init) => {
            if (init.method === "PATCH") writes.body = JSON.parse(init.body).properties;
            return { ok: true, json: async () => ({}) };
        });
        const pages = new Map([["page-3", notionPage("Save-The-Date")]]);
        const retry = await pushToNotion(supabase, { pendingOnly: true, pages, fetchImpl });
        expect(retry.updated).toBe(1);
        expect(writes.body).toEqual({ RSVP: { status: { name: "Invited" } } });
        expect(supabase.tables.invite_guests.find((guest) => guest.id === "g3").notion_sync_pending).toBe(false);
    });

    it("re-reads a cached page before writing Invited and skips the write if a Notion reply is now there", async () => {
        for (const reply of ["Attending Both", "Church Only", "Dinner Only", "Not Attending", "RSVPed", "Invited"]) {
            const supabase = seed();
            supabase.tables.invite_guests.find((guest) => guest.id === "g3").notion_sync_pending = true;
            const fetchImpl = vi.fn(async (_url, init) => {
                expect(init.method).toBe("GET");
                return { ok: true, json: async () => notionPage(reply) };
            });
            const pages = new Map([["page-3", notionPage("Save-The-Date")]]);

            const retry = await pushToNotion(supabase, { pendingOnly: true, pages, fetchImpl });

            expect(retry).toEqual({ updated: 0, unchanged: 1, deferred: 0, failed: 0, errors: [] });
            expect(fetchImpl).toHaveBeenCalledTimes(1);
            expect(supabase.tables.invite_guests.find((guest) => guest.id === "g3").notion_sync_pending).toBe(false);
        }
    });

    it("re-reads a cached page before writing Invited and still pushes non-RSVP edits when no conflict blocks them", async () => {
        const supabase = seed();
        const g3 = supabase.tables.invite_guests.find((guest) => guest.id === "g3");
        g3.notion_sync_pending = true;
        g3.table_name = "Table 7";
        const writes = [];
        const fetchImpl = vi.fn(async (_url, init) => {
            if (init.method === "PATCH") writes.push(JSON.parse(init.body).properties);
            return { ok: true, json: async () => notionPage("Attending Both", "Table 2") };
        });
        const pages = new Map([["page-3", notionPage("Save-The-Date", "Table 2")]]);

        const retry = await pushToNotion(supabase, { pendingOnly: true, includeTable: true, pages, fetchImpl });

        expect(retry).toEqual({ updated: 1, unchanged: 0, deferred: 0, failed: 0, errors: [] });
        expect(writes).toEqual([{ Table: { select: { name: "Table 7" } } }]);
        expect(g3.notion_sync_pending).toBe(false);
    });

    it("defers non-RSVP edits when re-reading before Invited reveals a newer Notion edit", async () => {
        const supabase = seed();
        const g3 = supabase.tables.invite_guests.find((guest) => guest.id === "g3");
        g3.notion_sync_pending = true;
        g3.table_name = "Table 7";
        g3.notion_last_edited_at = "2026-11-20T09:00:00.000Z";
        const fetchImpl = vi.fn(async (_url, init) => {
            expect(init.method).toBe("GET");
            return {
                ok: true,
                json: async () => ({
                    ...notionPage("Attending Both", "Table 2"),
                    last_edited_time: "2026-11-20T09:05:00.000Z",
                }),
            };
        });
        const pages = new Map([
            [
                "page-3",
                {
                    ...notionPage("Save-The-Date", "Table 2"),
                    last_edited_time: "2026-11-20T09:00:00.000Z",
                },
            ],
        ]);

        const retry = await pushToNotion(supabase, { pendingOnly: true, includeTable: true, pages, fetchImpl });

        expect(retry).toEqual({ updated: 0, unchanged: 0, deferred: 1, failed: 0, errors: [] });
        expect(g3.notion_sync_pending).toBe(true);
    });

    it("leaves a Notion reply untouched for an invited guest without a website RSVP", async () => {
        const supabase = seed();
        const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => notionPage("Dinner Only") }));
        const result = await pushToNotion(supabase, { guestIds: ["g3"], fetchImpl });
        expect(result.unchanged).toBe(1);
        expect(fetchImpl.mock.calls.every(([, init]) => init.method !== "PATCH")).toBe(true);
    });

    it("writes the table only when asked, for just the given guests", async () => {
        const supabase = seed();
        const writes = {};
        const fetchImpl = vi.fn(async (url, init) => {
            const pageId = url.split("/").pop();
            if (init.method === "PATCH") writes[pageId] = JSON.parse(init.body).properties;
            return { ok: true, json: async () => notionPage("Attending Both", "Table 2") };
        });

        const result = await pushToNotion(supabase, { guestIds: ["g1"], includeTable: true, fetchImpl });

        expect(result.updated).toBe(1);
        expect(Object.keys(writes)).toEqual(["page-1"]);
        expect(writes["page-1"].Table).toEqual({ select: { name: "Table 7" } });
    });

    it("leaves failed rows pending and retries only those with pendingOnly", async () => {
        const supabase = seed();
        const failing = vi.fn(async (url, init) => {
            if (url.endsWith("page-2") && init.method === "PATCH") {
                return { ok: false, status: 502, json: async () => ({ message: "bad gateway" }) };
            }
            return { ok: true, json: async () => notionPage("Invited") };
        });

        const first = await pushToNotion(supabase, { groupIds: ["answered"], fetchImpl: failing });
        expect(first.failed).toBe(1);
        expect(first.errors[0]).toContain("bad gateway");
        const pending = () => supabase.tables.invite_guests.filter((guest) => guest.notion_sync_pending).map((guest) => guest.id);
        expect(pending()).toEqual(["g2"]);

        const pages = new Map([["page-2", notionPage("Invited")]]);
        const ok = vi.fn(async () => ({ ok: true, json: async () => ({}) }));
        const retry = await pushToNotion(supabase, { pendingOnly: true, pages, fetchImpl: ok });
        expect(retry).toEqual({ updated: 1, unchanged: 0, deferred: 0, failed: 0, errors: [] });
        expect(ok).toHaveBeenCalledTimes(1);
        expect(pending()).toEqual([]);
    });

    it("writes the +1 slot's custom_name to Plus One Name only when asked", async () => {
        const supabase = seed();
        supabase.tables.invite_guests.find((guest) => guest.id === "slot").custom_name = "Sam Tan";
        const writes = {};
        const fetchImpl = vi.fn(async (url, init) => {
            if (init.method === "PATCH") writes[url.split("/").pop()] = JSON.parse(init.body).properties;
            return {
                ok: true,
                json: async () => ({
                    properties: { ...notionPage("Attending Both").properties, "Plus One Name": { rich_text: [] } },
                }),
            };
        });

        await pushToNotion(supabase, { guestIds: ["g1"], fetchImpl });
        expect(writes["page-1"]?.["Plus One Name"]).toBeUndefined();

        await pushToNotion(supabase, { guestIds: ["g1"], includePlusOneName: true, fetchImpl });
        expect(writes["page-1"]["Plus One Name"]).toEqual({
            rich_text: [{ type: "text", text: { content: "Sam Tan" } }],
        });
    });

    describe("Notion edits since last seen (issue #28)", () => {
        const seenAt = "2026-11-20T09:00:00.000Z";
        const pageAt = (editedAt) => ({ ...notionPage("Not Sent"), last_edited_time: editedAt });
        const guest = (supabase) => supabase.tables.invite_guests.find((row) => row.id === "g1");

        it("saves the edit time of its own write so the next push is not held back", async () => {
            const supabase = seed();
            guest(supabase).notion_last_edited_at = seenAt;
            let editedAt = seenAt;
            const fetchImpl = vi.fn(async (_url, init) => {
                if (init.method === "PATCH") editedAt = "2026-11-21T10:00:00.000Z";
                return { ok: true, json: async () => pageAt(editedAt) };
            });

            await pushToNotion(supabase, { guestIds: ["g1"], fetchImpl });
            expect(guest(supabase).notion_last_edited_at).toBe("2026-11-21T10:00:00.000Z");
            expect(guest(supabase).notion_last_synced_at).toEqual(expect.any(String));

            guest(supabase).dietary_preference = "Vegan";
            const again = await pushToNotion(supabase, { guestIds: ["g1"], fetchImpl });
            expect(again).toMatchObject({ updated: 1, deferred: 0 });
            expect(guest(supabase).notion_sync_pending).toBe(false);
        });

        it("holds back a write to a page edited in Notion since, leaving it pending for the sync review", async () => {
            const supabase = seed();
            guest(supabase).notion_last_edited_at = "2026-11-20T09:00:00+00:00";
            const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => pageAt("2026-11-21T09:00:00.000Z") }));

            const result = await pushToNotion(supabase, { guestIds: ["g1"], fetchImpl });

            expect(result).toMatchObject({ updated: 0, deferred: 1, failed: 0 });
            expect(fetchImpl.mock.calls.some(([, init]) => init.method === "PATCH")).toBe(false);
            expect(guest(supabase).notion_sync_pending).toBe(true);
            expect(guest(supabase).notion_last_edited_at).toBe("2026-11-20T09:00:00+00:00");
        });

        it("writes as before when no edit time has been stored yet", async () => {
            const supabase = seed();
            const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => pageAt("2026-11-21T09:00:00.000Z") }));
            expect(await pushToNotion(supabase, { guestIds: ["g1"], fetchImpl })).toMatchObject({ updated: 1, deferred: 0 });
        });
    });
});
