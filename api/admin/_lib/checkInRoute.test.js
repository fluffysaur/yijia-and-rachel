import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "./session.js";

function query(table) {
    const builder = {
        select: () => builder,
        order: () => builder,
        eq: () => builder,
        maybeSingle: async () =>
            table === "invite_groups"
                ? {
                      data: {
                          id: "invite-1",
                          group_name: "Group",
                          invite_password: "secret",
                          notes: "admin only",
                          notion_group_key: "group:secret",
                      },
                      error: null,
                  }
                : { data: null, error: null },
        then: (onFulfilled) =>
            Promise.resolve({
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
            }).then(onFulfilled),
    };
    return builder;
}

vi.mock("./supabase.js", async (importOriginal) => ({
    ...(await importOriginal()),
    getServiceClient: () => ({ from: (table) => query(table) }),
}));

const { default: checkIn } = await import("../../check-in.js");

function call({ token, query: q = {} } = {}) {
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
    const headers = token ? { authorization: `Bearer ${token}` } : {};
    return checkIn({ method: "GET", headers, query: q }, res).then(() => res);
}

describe("GET /api/check-in", () => {
    beforeEach(() => vi.stubEnv("SESSION_SECRET", "s".repeat(48)));
    afterEach(() => vi.unstubAllEnvs());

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
        expect(JSON.stringify(res.body)).not.toMatch(/admin only|secret|notion-page-1|Table 9/);
        expect(res.body.attendees).toHaveLength(1);
    });
});
