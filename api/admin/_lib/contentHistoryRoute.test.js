import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "./session.js";
import { prepareTextSectionForSave } from "./siteContent.js";

const db = vi.hoisted(() => ({ rows: [], error: null, lastKey: null }));

vi.mock("@supabase/supabase-js", () => ({
    createClient: () => ({
        from: () => ({
            select: () => {
                const query = {
                    eq: (_column, value) => ((db.lastKey = value), query),
                    order: () => query,
                    limit: async () => ({
                        data: db.error ? null : db.rows.filter((row) => row.key === db.lastKey),
                        error: db.error,
                    }),
                };
                return query;
            },
        }),
    }),
}));

const { default: handler } = await import("../../content.js");

function get(query, role = "admin") {
    const token = createSessionToken(role, role === "admin" ? null : "invite-1").token;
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
    return handler({ method: "GET", query, headers: { authorization: `Bearer ${token}` } }, res).then(() => res);
}

describe("GET /api/content?history=", () => {
    beforeEach(() => {
        vi.stubEnv("SESSION_SECRET", "s".repeat(48));
        vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.test");
        vi.stubEnv("SUPABASE_SECRET_KEY", "test-value");
        db.error = null;
        db.rows = [
            { key: "hero", id: 2, before: { headline: "B", body: "" }, after: { headline: "C", body: "" }, saved_by: "Rachel", saved_at: "2026-12-17T10:00:00Z" },
            { key: "hero", id: 1, before: { headline: "A", body: "" }, after: { headline: "B", body: "" }, saved_by: null, saved_at: "2026-12-17T09:00:00Z" },
        ];
        vi.spyOn(console, "error").mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
    });

    it("lists versions newest first with the original text from the oldest save", async () => {
        const res = await get({ history: "hero" });
        expect(res.statusCode).toBe(200);
        expect(res.body.versions.map((version) => version.value.headline)).toEqual(["C", "B"]);
        expect(res.body.versions[0].savedBy).toBe("Rachel");
        expect(res.body.original).toEqual({ headline: "A", body: "" });
    });

    it("has no original when the section was never saved", async () => {
        db.rows = [];
        const res = await get({ history: "faq" });
        expect(res.body).toEqual({ versions: [], original: null });
    });

    it("rejects guests, unknown sections and database failures", async () => {
        expect((await get({ history: "hero" }, "full")).statusCode).toBe(403);
        expect((await get({ history: "nope" })).statusCode).toBe(400);
        db.error = new Error("down");
        expect((await get({ history: "hero" })).statusCode).toBe(500);
    });
});

describe("prepareTextSectionForSave", () => {
    it("trims, drops empty story paragraphs and rejects blank required fields", () => {
        expect(prepareTextSectionForSave("story", { title: " T ", paragraphs: [" a ", "  ", "b"] })).toEqual({
            ok: true,
            value: { title: "T", paragraphs: ["a", "b"] },
        });
        expect(prepareTextSectionForSave("hero", { headline: " ", body: "x" }).ok).toBe(false);
        expect(prepareTextSectionForSave("faq", { items: [{ question: "Q", answer: " " }] }).ok).toBe(false);
        expect(prepareTextSectionForSave("qa", { items: [] })).toEqual({ ok: true, value: { items: [] } });
        expect(prepareTextSectionForSave("contact", { title: "Hi", body: " b " }).value).toEqual({ title: "Hi", body: "b" });
        expect(prepareTextSectionForSave("contact", { body: " note " }).value).toEqual({ body: "note" });
    });
});
