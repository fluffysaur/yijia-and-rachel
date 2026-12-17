import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "./session.js";
import { readSeedSections } from "../../../scripts/siteContentSeed.mjs";

// A tiny in-memory site_content / site_content_history with just the query shapes the save uses.
const db = vi.hoisted(() => ({ rows: new Map(), history: [], historyError: null, raceOnUpdate: null }));

vi.mock("@supabase/supabase-js", () => ({
    createClient: () => ({
        from: (table) => {
            if (table === "site_content_history") {
                return {
                    insert: async (record) => {
                        if (db.historyError) return { error: db.historyError };
                        db.history.push(record);
                        return { error: null };
                    },
                };
            }
            return {
                select: () => {
                    const filters = {};
                    const query = {
                        eq: (column, value) => ((filters[column] = value), query),
                        maybeSingle: async () => ({ data: structuredClone(db.rows.get(filters.key) ?? null), error: null }),
                        in: async (_column, keys) => ({ data: [...db.rows.values()].filter((row) => keys.includes(row.key)), error: null }),
                    };
                    return query;
                },
                update: (patch) => {
                    const filters = {};
                    const query = {
                        eq: (column, value) => ((filters[column] = value), query),
                        select: async () => {
                            db.raceOnUpdate?.();
                            const row = db.rows.get(filters.key);
                            if (!row || row.updated_at !== filters.updated_at) return { data: [], error: null };
                            Object.assign(row, patch);
                            return { data: [row], error: null };
                        },
                    };
                    return query;
                },
            };
        },
    }),
}));

const { default: handler } = await import("../../content.js");

const seededAt = "2026-12-17T08:30:00.123456+00:00";

function reset() {
    db.rows = new Map(
        Object.entries(readSeedSections()).map(([key, value]) => [
            key,
            { key, value, updated_at: seededAt, updated_by: key === "ceremony" ? "Rachel" : null },
        ]),
    );
    db.history = [];
    db.historyError = null;
    db.raceOnUpdate = null;
}

function put(body, role = "admin") {
    const token = createSessionToken(role, role === "admin" ? null : "invite-1").token;
    const res = {
        statusCode: 200,
        body: null,
        headers: {},
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        },
        setHeader(name, value) {
            this.headers[name] = value;
        },
    };
    return handler({ method: "PUT", headers: { authorization: `Bearer ${token}` }, body }, res).then(() => res);
}

const ceremony = () => structuredClone(db.rows.get("ceremony").value);

describe("PUT /api/content", () => {
    beforeEach(() => {
        vi.stubEnv("SESSION_SECRET", "s".repeat(48));
        vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.test");
        vi.stubEnv("SUPABASE_SECRET_KEY", "test-value");
        reset();
        vi.spyOn(console, "error").mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
    });

    it("rejects guests", async () => {
        const res = await put({ key: "ceremony", value: ceremony(), updatedAt: seededAt }, "full");
        expect(res.statusCode).toBe(403);
        expect(db.history).toHaveLength(0);
    });

    it("saves an event, publishes it and writes a before/after snapshot", async () => {
        const before = ceremony();
        const value = { ...before, title: "Wedding Ceremony", endTime: "3:30 PM" };
        const res = await put({ key: "ceremony", value, updatedAt: seededAt, savedBy: "  Yi Jia  " });

        expect(res.statusCode).toBe(200);
        expect(res.body.section.value.title).toBe("Wedding Ceremony");
        expect(res.body.section.updatedBy).toBe("Yi Jia");
        expect(res.body.section.updatedAt).not.toBe(seededAt);
        expect(db.rows.get("ceremony").value.endTime).toBe("3:30 PM");
        expect(db.history).toEqual([
            expect.objectContaining({ key: "ceremony", before, saved_by: "Yi Jia", after: expect.objectContaining({ title: "Wedding Ceremony" }) }),
        ]);
    });

    it("rebuilds the map links from the venue and keeps an exact link as the Directions link", async () => {
        const base = { ...ceremony(), venueName: "Demo Hall", address: "1 Example St", mapUrl: "" };
        const derived = await put({ key: "ceremony", value: base, updatedAt: seededAt });
        expect(derived.body.section.value.mapUrl).toBe("https://www.google.com/maps/search/?api=1&query=Demo%20Hall%2C%201%20Example%20St");
        expect(derived.body.section.value.mapEmbedUrl).toBe("https://maps.google.com/maps?q=Demo%20Hall%2C%201%20Example%20St&output=embed");

        const exact = await put({
            key: "ceremony",
            value: { ...base, mapUrl: "https://maps.app.goo.gl/AbCdEf123" },
            updatedAt: derived.body.section.updatedAt,
        });
        expect(exact.body.section.value.mapUrl).toBe("https://maps.app.goo.gl/AbCdEf123");

        // Saving again with the stored (exact) link keeps it; saving with the derived search link counts as no exact link.
        const again = await put({ key: "ceremony", value: exact.body.section.value, updatedAt: exact.body.section.updatedAt });
        expect(again.body.section.value.mapUrl).toBe("https://maps.app.goo.gl/AbCdEf123");
    });

    it.each([
        ["a non-Google link", { mapUrl: "https://example.com/venue" }, /Google Maps link/],
        ["a lookalike host", { mapUrl: "https://google.com.evil.test/maps/x" }, /Google Maps link/],
        ["an end before the start", { startTime: "2:00 PM", endTime: "1:00 PM" }, /after the start/],
        ["an end equal to the start", { startTime: "2:00 PM", endTime: "2:00 PM" }, /after the start/],
        ["a bad date", { date: "2027-02-30" }, /valid date/],
        ["a bad time", { startTime: "25:00" }, /start and end time/],
        ["a blank venue", { venueName: "  " }, /venueName/],
    ])("rejects %s", async (_name, patch, message) => {
        const res = await put({ key: "ceremony", value: { ...ceremony(), ...patch }, updatedAt: seededAt });
        expect(res.statusCode).toBe(400);
        expect(res.body.error).toMatch(message);
        expect(db.history).toHaveLength(0);
        expect(db.rows.get("ceremony").updated_at).toBe(seededAt);
    });

    it("rejects an unknown section and a missing last-saved time", async () => {
        expect((await put({ key: "nope", value: {}, updatedAt: seededAt })).statusCode).toBe(400);
        expect((await put({ key: "ceremony", value: ceremony() })).statusCode).toBe(400);
    });

    it("rejects a stale save with who saved, how long ago and the current value", async () => {
        const row = db.rows.get("ceremony");
        row.updated_at = new Date(Date.now() - 5 * 60_000).toISOString();
        const res = await put({ key: "ceremony", value: { ...ceremony(), title: "Mine" }, updatedAt: seededAt });

        expect(res.statusCode).toBe(409);
        expect(res.body.error).toMatch(/^Rachel saved Ceremony 5 min ago/);
        expect(res.body.current.updatedBy).toBe("Rachel");
        expect(row.value.title).not.toBe("Mine");
        expect(db.history).toHaveLength(0);
    });

    it("rejects a save that loses a race between the read and the update", async () => {
        db.raceOnUpdate = () => {
            db.rows.get("ceremony").updated_at = new Date().toISOString();
            db.raceOnUpdate = null;
        };
        const res = await put({ key: "ceremony", value: { ...ceremony(), title: "Mine" }, updatedAt: seededAt });
        expect(res.statusCode).toBe(409);
        expect(db.history).toHaveLength(0);
    });

    it("keeps the save and reports it when the history row fails", async () => {
        db.historyError = new Error("history down");
        const res = await put({ key: "dinner", value: { ...db.rows.get("dinner").value, rsvpNote: "Updated note" }, updatedAt: seededAt });
        expect(res.statusCode).toBe(200);
        expect(res.body.historyRecorded).toBe(false);
        expect(db.rows.get("dinner").value.rsvpNote).toBe("Updated note");
    });
});
