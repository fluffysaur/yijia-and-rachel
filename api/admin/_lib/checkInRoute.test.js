import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { maxFailuresPerWindow } from "./rateLimit.js";
import { createSessionToken } from "./session.js";

const state = vi.hoisted(() => ({
    failures: 0,
    insertedFailures: 0,
    inviteGroup: null,
    inviteGroupQueries: 0,
    updatedGuests: [],
}));

const defaultInviteGroup = {
    id: "invite-1",
    group_name: "Marcus Lee",
    invite_password: ["marcus", "lee", "maple"].join("-"),
    notes: "admin only",
    notion_group_key: "group:secret",
};

const guestRows = [
    {
        id: "guest-1",
        invite_group_id: "invite-1",
        name: "Marcus Lee",
        remarks: "admin only",
        table_name: "Table 9",
        notion_page_id: "notion-page-1",
        church_invited: true,
        dinner_invited: true,
    },
];

function query(table) {
    const ops = [];
    const filters = [];
    let updatePayload = null;

    const matchInvite = () => {
        if (!state.inviteGroup) return false;
        return filters.every((fn) => fn(state.inviteGroup));
    };

    const resolveMany = () => {
        if (table === "login_attempts") {
            if (ops.includes("insert")) {
                state.insertedFailures += 1;
                return { error: null };
            }
            return { count: state.failures, error: null };
        }
        if (table === "invite_groups") {
            state.inviteGroupQueries += 1;
            return { data: matchInvite() ? [state.inviteGroup] : [], error: null };
        }
        if (table === "invite_guests") {
            if (ops.includes("update")) {
                state.updatedGuests.push(updatePayload);
                return { error: null };
            }
            return { data: guestRows, error: null };
        }
        return { data: [], error: null };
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
        update: (payload) => {
            ops.push("update");
            updatePayload = payload;
            return builder;
        },
        delete: () => {
            ops.push("delete");
            return builder;
        },
        order: () => builder,
        range: () => builder,
        eq: (column, value) => {
            filters.push((row) => row[column] === value);
            return builder;
        },
        in: () => builder,
        gte: () => builder,
        lt: () => builder,
        maybeSingle: async () => {
            if (table === "invite_groups") {
                state.inviteGroupQueries += 1;
                return { data: matchInvite() ? state.inviteGroup : null, error: null };
            }
            return { data: null, error: null };
        },
        then: (onFulfilled, onRejected) => Promise.resolve(resolveMany()).then(onFulfilled, onRejected),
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
            updatedGuests: [],
        });
        vi.spyOn(console, "error").mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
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
        expect(JSON.stringify(res.body)).not.toMatch(/admin only|marcus-lee-maple|notion-page-1|Table 9/);
        expect(res.body.attendees).toHaveLength(1);
    });

    it("rejects invitePassword in the query string on GET and POST", async () => {
        const { token } = createSessionToken("full", "invite-1");
        const pw = defaultInviteGroup.invite_password;

        const getRes = await call({ method: "GET", query: { invitePassword: pw } });
        expect(getRes.statusCode).toBe(400);

        const getWithTokenRes = await call({ method: "GET", token, query: { invitePassword: pw } });
        expect(getWithTokenRes.statusCode).toBe(400);

        const postQueryRes = await call({
            method: "POST",
            query: { invitePassword: pw },
            body: { invitePassword: pw },
        });
        expect(postQueryRes.statusCode).toBe(400);

        expect(state.inviteGroupQueries).toBe(0);
    });

    it("authenticates check-in lookup via POST body ignoring case, spaces, and hyphens", async () => {
        for (const variant of ["Marcus Lee Maple", "marcusleemaple", defaultInviteGroup.invite_password]) {
            const res = await call({
                method: "POST",
                body: { invitePassword: variant, eventType: "dinner" },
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
            expect(JSON.stringify(res.body)).not.toMatch(/admin only|marcus-lee-maple|notion-page-1|Table 9/);
        }
    });

    it("records a failed attempt when POST lookup receives an invalid password", async () => {
        const res = await call({
            method: "POST",
            body: { invitePassword: "wrong-password" },
        });

        expect(res.statusCode).toBe(401);
        expect(state.insertedFailures).toBe(1);
    });

    it("enforces rate limiting on POST and PUT check-in password attempts", async () => {
        state.failures = maxFailuresPerWindow;

        const postRes = await call({
            method: "POST",
            body: { invitePassword: "Marcus Lee Maple" },
        });

        expect(postRes.statusCode).toBe(429);
        expect(postRes.headers["Retry-After"]).toBe("900");
        expect(state.inviteGroupQueries).toBe(0);

        const putRes = await call({
            method: "PUT",
            body: {
                inviteGroupId: "invite-1",
                eventType: "ceremony",
                checkedInGuestIds: [],
                invitePassword: "Marcus Lee Maple",
            },
        });
        expect(putRes.statusCode).toBe(429);
    });

    it("authorizes PUT check-in via invitePassword ignoring case, spaces, and hyphens", async () => {
        const res = await call({
            method: "PUT",
            body: {
                inviteGroupId: "invite-1",
                eventType: "ceremony",
                checkedInGuestIds: ["guest-1"],
                invitePassword: "Marcus Lee Maple",
            },
        });
        expect(res.statusCode).toBe(200);
        expect(res.body).toEqual({ ok: true });
        expect(state.updatedGuests).toHaveLength(1);

        const bad = await call({
            method: "PUT",
            body: {
                inviteGroupId: "invite-1",
                eventType: "ceremony",
                checkedInGuestIds: ["guest-1"],
                invitePassword: "wrong-password",
            },
        });
        expect(bad.statusCode).toBe(403);
        expect(state.insertedFailures).toBe(1);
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
