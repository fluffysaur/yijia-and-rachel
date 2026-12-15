import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { maxFailuresPerWindow } from "./rateLimit.js";
import { createSessionToken } from "./session.js";

const state = vi.hoisted(() => ({
    failures: 0,
    insertedFailures: 0,
    inviteGroup: null,
    inviteGroupQueries: 0,
}));

const defaultInviteGroup = {
    id: "invite-1",
    group_name: "Group",
    invite_password: "secret",
    notes: "admin only",
    notion_group_key: "group:secret",
};

function query(table) {
    const ops = [];
    const filters = {};
    const resolve = () => {
        if (table === "login_attempts") {
            if (ops.includes("insert")) {
                state.insertedFailures += 1;
                return { error: null };
            }
            return { count: state.failures, error: null };
        }
        if (table === "invite_groups") {
            state.inviteGroupQueries += 1;
            if (ops.includes("select")) {
                if (filters.invite_password !== undefined && state.inviteGroup?.invite_password !== filters.invite_password) {
                    return { data: null, error: null };
                }
                if (filters.id !== undefined && state.inviteGroup?.id !== filters.id) {
                    return { data: null, error: null };
                }
                return { data: state.inviteGroup, error: null };
            }
            return { data: null, error: null };
        }
        if (table === "invite_guests") {
            return {
                data: [
                    {
                        id: "guest-1",
                        name: "Guest",
                        remarks: "admin only",
                        table_name: "Table 9",
                        notion_page_id: "notion-page-1",
                        dinner_invited: true,
                    },
                ],
                error: null,
            };
        }
        return { data: null, error: null };
    };

    const builder = {
        select: () => {
            ops.push("select");
            return builder;
        },
        insert: () => {
            ops.push("insert");
            return builder;
        },
        update: () => {
            ops.push("update");
            return builder;
        },
        delete: () => {
            ops.push("delete");
            return builder;
        },
        order: () => builder,
        eq: (column, value) => {
            filters[column] = value;
            return builder;
        },
        in: () => builder,
        gte: () => builder,
        lt: () => builder,
        maybeSingle: async () => resolve(),
        then: (onFulfilled, onRejected) => Promise.resolve(resolve()).then(onFulfilled, onRejected),
    };
    return builder;
}

vi.mock("./supabase.js", async (importOriginal) => ({
    ...(await importOriginal()),
    getServiceClient: () => ({ from: (table) => query(table) }),
}));

const { default: checkIn } = await import("../../check-in.js");

function call({ method = "GET", token, query: q = {}, body, headers: extraHeaders = {} } = {}) {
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
    const headers = {
        "x-forwarded-for": "203.0.113.10",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...extraHeaders,
    };
    return checkIn({ method, headers, query: q, body }, res).then(() => res);
}

describe("/api/check-in", () => {
    beforeEach(() => {
        vi.stubEnv("SESSION_SECRET", "s".repeat(48));
        Object.assign(state, {
            failures: 0,
            insertedFailures: 0,
            inviteGroup: defaultInviteGroup,
            inviteGroupQueries: 0,
        });
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("returns the invite without admin notes, remarks, table or Notion ids for authenticated GET", async () => {
        const { token } = createSessionToken("full", "invite-1");
        const res = await call({ method: "GET", token, query: { eventType: "dinner" } });

        expect(res.statusCode).toBe(200);
        expect(res.body.inviteGroup).toMatchObject({
            id: "invite-1",
            invitePassword: null,
            notes: null,
            notionGroupKey: null,
        });
        expect(res.body.inviteGroup.guests[0]).toMatchObject({
            remarks: "",
            notionPageId: null,
            tableName: null,
        });
        expect(JSON.stringify(res.body)).not.toMatch(/admin only|secret|notion-page-1|Table 9/);
        expect(res.body.attendees).toHaveLength(1);
    });

    it("rejects invitePassword in the query string on GET and POST", async () => {
        const { token } = createSessionToken("full", "invite-1");

        const getRes = await call({ method: "GET", query: { invitePassword: "secret" } });
        expect(getRes.statusCode).toBe(400);

        const getWithTokenRes = await call({ method: "GET", token, query: { invitePassword: "secret" } });
        expect(getWithTokenRes.statusCode).toBe(400);

        const postQueryRes = await call({
            method: "POST",
            query: { invitePassword: "secret" },
            body: { invitePassword: "secret" },
        });
        expect(postQueryRes.statusCode).toBe(400);

        expect(state.inviteGroupQueries).toBe(0);
    });

    it("authenticates check-in lookup via POST body without sending the password in the URL", async () => {
        const res = await call({
            method: "POST",
            body: { invitePassword: "secret", eventType: "dinner" },
        });

        expect(res.statusCode).toBe(200);
        expect(res.body.inviteGroup).toMatchObject({
            id: "invite-1",
            invitePassword: null,
            notes: null,
            notionGroupKey: null,
        });
        expect(res.body.eventType).toBe("dinner");
        expect(res.body.attendees).toHaveLength(1);
        expect(JSON.stringify(res.body)).not.toMatch(/admin only|secret|notion-page-1|Table 9/);
    });

    it("records a failed attempt when POST lookup receives an invalid password", async () => {
        const res = await call({
            method: "POST",
            body: { invitePassword: "wrong-password" },
        });

        expect(res.statusCode).toBe(401);
        expect(state.insertedFailures).toBe(1);
    });

    it("enforces rate limiting on POST check-in lookup", async () => {
        state.failures = maxFailuresPerWindow;

        const res = await call({
            method: "POST",
            body: { invitePassword: "secret" },
        });

        expect(res.statusCode).toBe(429);
        expect(res.headers["Retry-After"]).toBe("900");
        expect(state.inviteGroupQueries).toBe(0);
    });

    it("rejects PUT without a matching session or password, and succeeds with a valid session", async () => {
        const unauthRes = await call({
            method: "PUT",
            body: {
                inviteGroupId: "invite-1",
                eventType: "dinner",
                checkedInGuestIds: ["guest-1"],
            },
        });
        expect(unauthRes.statusCode).toBe(403);

        const { token } = createSessionToken("full", "invite-1");
        const authRes = await call({
            method: "PUT",
            token,
            body: {
                inviteGroupId: "invite-1",
                eventType: "dinner",
                checkedInGuestIds: ["guest-1"],
            },
        });
        expect(authRes.statusCode).toBe(200);
        expect(authRes.body).toEqual({ ok: true });
    });
});
