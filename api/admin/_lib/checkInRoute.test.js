import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { maxFailuresPerWindow } from "./rateLimit.js";
import { createSessionToken } from "./session.js";

const state = vi.hoisted(() => ({ failures: 0, inserted: 0, updatedGuests: [] }));

const inviteRow = {
    id: "invite-1",
    group_name: "Marcus Lee",
    invite_password: "marcus-lee-maple",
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
    const filters = [];
    const ops = [];
    let updatePayload = null;
    const matchInvite = () => filters.every((fn) => fn(inviteRow));

    const resolveMany = () => {
        if (table === "login_attempts") {
            if (ops.includes("insert")) {
                state.inserted += 1;
                return { error: null };
            }
            return { count: state.failures, error: null };
        }
        if (table === "invite_groups") {
            return { data: matchInvite() ? [inviteRow] : [], error: null };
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
        select: () => builder,
        order: () => builder,
        range: () => builder,
        gte: () => builder,
        lt: () => builder,
        eq: (column, value) => {
            filters.push((row) => row[column] === value);
            return builder;
        },
        in: () => builder,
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
        maybeSingle: async () => {
            if (table === "invite_groups") {
                return { data: matchInvite() ? inviteRow : null, error: null };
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

function call({ method = "GET", token, query: q = {}, body } = {}) {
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
    const headers = token ? { authorization: `Bearer ${token}`, "x-forwarded-for": "203.0.113.8" } : { "x-forwarded-for": "203.0.113.8" };
    return checkIn({ method, headers, query: q, body }, res).then(() => res);
}

describe("/api/check-in", () => {
    beforeEach(() => {
        vi.stubEnv("SESSION_SECRET", "s".repeat(48));
        Object.assign(state, { failures: 0, inserted: 0, updatedGuests: [] });
        vi.spyOn(console, "error").mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
    });

    it("returns the invite without admin notes, remarks, table or Notion ids", async () => {
        const { token } = createSessionToken("full", "invite-1");
        const res = await call({ token, query: { eventType: "dinner" } });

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

    it("looks up check-in state by invitePassword ignoring case, spaces, and hyphens", async () => {
        for (const variant of ["Marcus Lee Maple", "marcusleemaple", "marcus-lee-maple"]) {
            const res = await call({ query: { invitePassword: variant, eventType: "ceremony" } });
            expect(res.statusCode).toBe(200);
            expect(res.body.inviteGroup.id).toBe("invite-1");
        }

        const bad = await call({ query: { invitePassword: "wrong-password", eventType: "ceremony" } });
        expect(bad.statusCode).toBe(401);
        expect(state.inserted).toBe(1);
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
        expect(state.inserted).toBe(1);
    });

    it("enforces the rate limit on check-in password attempts", async () => {
        state.failures = maxFailuresPerWindow;
        const getRes = await call({ query: { invitePassword: "Marcus Lee Maple" } });
        expect(getRes.statusCode).toBe(429);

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
});
