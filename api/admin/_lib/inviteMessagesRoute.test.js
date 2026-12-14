import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "./session.js";

const state = vi.hoisted(() => ({ rows: [], readError: null, upserted: null }));

vi.mock("@supabase/supabase-js", () => ({
    createClient: () => ({
        from: () => ({
            select: () => ({
                in: async () => ({ data: state.readError ? null : state.rows, error: state.readError }),
            }),
            upsert: async (rows) => {
                state.upserted = rows;
                return { error: null };
            },
        }),
    }),
}));

const { default: handler } = await import("./settings/invite-messages.js");

function call(method, body) {
    const { token } = createSessionToken("admin");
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
    return handler({ method, body, headers: { authorization: `Bearer ${token}` } }, res).then(() => res);
}

describe("/api/admin/settings/invite-messages", () => {
    beforeEach(() => {
        vi.stubEnv("SESSION_SECRET", "s".repeat(48));
        vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.test");
        vi.stubEnv("SUPABASE_SECRET_KEY", "test-key");
        Object.assign(state, { rows: [], readError: null, upserted: null });
    });
    afterEach(() => vi.unstubAllEnvs());

    it("returns null for templates that were never saved", async () => {
        state.rows = [{ key: "invite_template_lunch", value: "Saved lunch" }];
        const res = await call("GET");
        expect(res.statusCode).toBe(200);
        expect(res.body).toEqual({ lunchTemplate: "Saved lunch", dinnerTemplate: null });
    });

    it("answers 500 when the read fails, never defaults", async () => {
        state.readError = new Error("db down");
        const res = await call("GET");
        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({ error: "db down" });
    });

    it("saves only the two template keys", async () => {
        const res = await call("PUT", { lunchTemplate: " L ", dinnerTemplate: "D", saveTheDateTemplate: "old" });
        expect(res.statusCode).toBe(200);
        expect(res.body).toEqual({ lunchTemplate: "L", dinnerTemplate: "D" });
        expect(state.upserted.map((row) => row.key)).toEqual(["invite_template_lunch", "invite_template_dinner"]);
    });

    it("rejects an empty template with 400", async () => {
        const res = await call("PUT", { lunchTemplate: "L", dinnerTemplate: "  " });
        expect(res.statusCode).toBe(400);
        expect(state.upserted).toBeNull();
    });
});
