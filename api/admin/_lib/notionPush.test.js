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

    it("writes RSVP status for answered groups and Sent for invited ones, skipping unlinked slots", async () => {
        const supabase = seed();
        const writes = {};
        const fetchImpl = vi.fn(async (url, init) => {
            const pageId = url.split("/").pop();
            if (init.method === "PATCH") writes[pageId] = JSON.parse(init.body).properties;
            return { ok: true, json: async () => notionPage("Not Sent") };
        });

        const result = await pushToNotion(supabase, { fetchImpl });

        expect(result).toEqual({ updated: 3, unchanged: 0, failed: 0, errors: [] });
        expect(writes["page-1"].RSVP.status.name).toBe("Attending Both");
        expect(writes["page-1"]["Dietary Restrictions"].multi_select).toEqual([{ name: "Halal" }]);
        expect(writes["page-2"].RSVP.status.name).toBe("Not Attending");
        expect(writes["page-3"]).toEqual({ RSVP: { status: { name: "Sent" } } });
        expect(writes["page-1"].Table).toBeUndefined();
        expect(Object.keys(writes)).not.toContain("page-1:plus_one:1");
        expect(supabase.tables.invite_guests.every((guest) => !guest.notion_sync_pending)).toBe(true);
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
            return { ok: true, json: async () => notionPage("Sent") };
        });

        const first = await pushToNotion(supabase, { groupIds: ["answered"], fetchImpl: failing });
        expect(first.failed).toBe(1);
        expect(first.errors[0]).toContain("bad gateway");
        const pending = () => supabase.tables.invite_guests.filter((guest) => guest.notion_sync_pending).map((guest) => guest.id);
        expect(pending()).toEqual(["g2"]);

        const pages = new Map([["page-2", notionPage("Sent")]]);
        const ok = vi.fn(async () => ({ ok: true, json: async () => ({}) }));
        const retry = await pushToNotion(supabase, { pendingOnly: true, pages, fetchImpl: ok });
        expect(retry).toEqual({ updated: 1, unchanged: 0, failed: 0, errors: [] });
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
});
