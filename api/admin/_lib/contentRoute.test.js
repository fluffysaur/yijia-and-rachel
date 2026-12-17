import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "./session.js";
import { readSeedSections } from "../../../scripts/siteContentSeed.mjs";

const state = vi.hoisted(() => ({ rows: [], readError: null, requestedKeys: null }));

vi.mock("@supabase/supabase-js", () => ({
    createClient: () => ({
        from: () => ({
            select: () => ({
                in: async (_column, keys) => {
                    state.requestedKeys = keys;
                    return {
                        data: state.readError ? null : state.rows.filter((row) => keys.includes(row.key)),
                        error: state.readError,
                    };
                },
            }),
        }),
    }),
}));

const { default: handler } = await import("../../content.js");

const updatedAt = "2026-12-17T08:30:00.123456+00:00";

function seedRows() {
    return Object.entries(readSeedSections()).map(([key, value]) => ({
        key,
        value,
        updated_at: updatedAt,
        updated_by: key === "hero" ? "Rachel" : null,
    }));
}

function call(method = "GET", role = "full", authorization) {
    const header = authorization ?? (role ? `Bearer ${createSessionToken(role, role === "admin" ? null : "invite-1").token}` : "");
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
    return handler({ method, headers: header ? { authorization: header } : {} }, res).then(() => res);
}

describe("GET /api/content", () => {
    beforeEach(() => {
        vi.stubEnv("SESSION_SECRET", "s".repeat(48));
        vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.test");
        vi.stubEnv("SUPABASE_SECRET_KEY", "test-value");
        Object.assign(state, { rows: seedRows(), readError: null, requestedKeys: null });
        vi.spyOn(console, "error").mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
    });

    it("answers 401 without a valid session", async () => {
        expect((await call("GET", null)).statusCode).toBe(401);
        expect((await call("GET", "full", "Bearer not-a-real-session")).statusCode).toBe(401);
    });

    it("answers 405 to anything but GET and PUT", async () => {
        for (const method of ["POST", "DELETE"]) {
            const res = await call(method);
            expect(res.statusCode).toBe(405);
            expect(res.headers.Allow).toBe("GET, PUT");
        }
    });

    it("sends every section but dinner to a lunch guest, and never reads the dinner row", async () => {
        const res = await call("GET", "lunch");
        expect(res.statusCode).toBe(200);
        expect(Object.keys(res.body.sections).sort()).toEqual(["ceremony", "contact", "faq", "hero", "qa", "story"]);
        expect(state.requestedKeys).not.toContain("dinner");
        expect(JSON.stringify(res.body)).not.toContain(readSeedSections().dinner.venueName);
    });

    it("sends the dinner section to full guests and admins", async () => {
        for (const role of ["full", "admin"]) {
            const res = await call("GET", role);
            expect(res.statusCode).toBe(200);
            expect(Object.keys(res.body.sections)).toHaveLength(7);
            expect(res.body.sections.dinner.value).toEqual(readSeedSections().dinner);
        }
    });

    it("passes updatedAt through verbatim with the editor", async () => {
        const { sections } = (await call()).body;
        expect(sections.hero).toEqual({ value: readSeedSections().hero, updatedAt, updatedBy: "Rachel" });
        expect(sections.story.updatedAt).toBe(updatedAt);
        expect(sections.story.updatedBy).toBeNull();
    });

    it("is never cached by a shared cache", async () => {
        expect((await call()).headers["Cache-Control"]).toBe("private, no-store");
    });

    it("answers 500 when the read fails, never defaults", async () => {
        state.readError = new Error("db down");
        const res = await call();
        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({ error: "Unable to load the site content." });
    });

    it("answers 500 when a section is missing", async () => {
        state.rows = state.rows.filter((row) => row.key !== "faq");
        expect((await call()).statusCode).toBe(500);
    });

    it("answers 500 when a section is malformed", async () => {
        state.rows = state.rows.map((row) => (row.key === "hero" ? { ...row, value: { headline: 3 } } : row));
        expect((await call()).statusCode).toBe(500);
    });

    it("does not need the dinner row for a lunch guest", async () => {
        state.rows = state.rows.filter((row) => row.key !== "dinner");
        expect((await call("GET", "lunch")).statusCode).toBe(200);
        expect((await call("GET", "full")).statusCode).toBe(500);
    });
});
