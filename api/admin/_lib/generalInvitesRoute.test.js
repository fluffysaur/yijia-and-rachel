import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAdminSummary } from "./adminSummary.js";
import { maxFailuresPerWindow } from "./rateLimit.js";
import { createSessionToken, verifySessionToken } from "./session.js";
import { cappedSupabase } from "./testing/cappedSupabase.js";
import { saveGeneralReplyRpc } from "./testing/generalReplyRpc.js";

const state = vi.hoisted(() => ({ db: null, attempts: 0, limits: [], payloads: [], beforeSave: null, missing: false, saveError: null }));

const missingTable = { code: "PGRST205", message: "Could not find the table" };

// The whole Supabase client, so every route and helper runs as it does live.
vi.mock("@supabase/supabase-js", () => ({
    createClient: () => ({
        from(table) {
            if (table === "login_attempts") return attempts();
            if (state.missing && table === "general_invites") return failing();
            return state.db.from(table);
        },
        async rpc(name, { payload }) {
            state.payloads.push(payload);
            if (name !== "save_general_reply") return { data: null, error: null };
            if (state.saveError) return { data: null, error: state.saveError };
            const before = state.beforeSave;
            state.beforeSave = null;
            before?.();
            return { data: saveGeneralReplyRpc(state.db, payload), error: null };
        },
    }),
}));

function attempts() {
    let ip = null;
    let inserting = false;
    const builder = {
        select: () => builder,
        gte: () => builder,
        lt: () => builder,
        delete: () => builder,
        eq: (_column, value) => ((ip = value), builder),
        insert: (row) => ((inserting = true), state.limits.push(row.ip), builder),
        then: (resolve) => resolve(inserting ? { error: null } : { count: ip?.startsWith("reply:") ? state.attempts : 0, error: null }),
    };
    return builder;
}

function failing() {
    const builder = new Proxy({}, {
        get: (_target, key) => (key === "then" ? (resolve) => resolve({ data: null, error: missingTable }) : () => builder),
    });
    return builder;
}

const { default: login } = await import("../../auth/login.js");
const { default: rsvp } = await import("../../rsvp/index.js");
const { default: settings } = await import("../settings/[name].js");
const { default: inviteById } = await import("../invites/[id].js");
const { default: summaryRoute } = await import("../summary.js");
const { default: checkIn } = await import("../../check-in.js");

function call(handler, { method = "GET", body, token, query = {} } = {}) {
    const res = {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            // Through JSON, as the browser receives it.
            this.body = JSON.parse(JSON.stringify(payload));
            return this;
        },
        setHeader() {},
    };
    const headers = { "x-forwarded-for": "203.0.113.7", ...(token ? { authorization: `Bearer ${token}` } : {}) };
    return handler({ method, body, query, headers }, res).then(() => res);
}

const CODE = "k7mq-x2vd-9hrt-p4wc";
const PERSONAL = "marcus-lee-maple";
const key = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const admin = () => createSessionToken("admin").token;
const linkGuest = () => createSessionToken("full", null, "link-1").token;
const links = (options) => call(settings, { ...options, query: { name: "general-invites" }, token: admin() });
const adult = (name, overrides = {}) => ({ kind: "adult", name, churchAttending: true, dinnerAttending: true, ...overrides });
const child = (name, age, overrides = {}) => adult(name, { kind: "child", age, ...overrides });
const send = (n, people, extra = {}) =>
    call(rsvp, { method: "POST", token: linkGuest(), body: { submissionKey: key(n), coming: true, people, ...extra } });
const edit = (token, body) => call(rsvp, { method: "POST", token, body });
const guestsOf = (inviteId) => state.db.tables.invite_guests.filter((guest) => guest.invite_group_id === inviteId);
const group = (inviteId) => state.db.tables.invite_groups.find((row) => row.id === inviteId);
const setLink = (values) => Object.assign(state.db.tables.general_invites[0], values, { updated_at: new Date().toISOString() + Math.random() });
const kept = (guest) => ({
    guestId: guest.id,
    name: guest.customName ?? guest.name,
    churchAttending: guest.churchAttending || guest.churchRequest === "requested",
    dinnerAttending: guest.dinnerAttending || guest.dinnerRequest === "requested",
});

beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", "s".repeat(48));
    vi.stubEnv("ADMIN_PASSWORD", "correct-admin-word");
    vi.stubEnv("VITE_SUPABASE_URL", "http://localhost");
    vi.stubEnv("SUPABASE_SECRET_KEY", "test");
    vi.stubEnv("NOTION_TOKEN", "");
    Object.assign(state, { attempts: 0, limits: [], payloads: [], beforeSave: null, missing: false, saveError: null });
    state.db = cappedSupabase({
        general_invites: [
            {
                id: "link-1", name: "Private label", code: CODE, category: "Friends", includes_dinner: true, extra_adults: 1,
                church_children: "welcome", dinner_children: "ask", church_seat_limit: null, dinner_seat_limit: null,
                message: "Private message", closed_at: null, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
            },
        ],
        invite_groups: [
            { id: "personal", group_name: "Marcus Lee", invite_password: PERSONAL, category: "Friends", sort_order: 0 },
        ],
        invite_guests: [
            {
                id: "personal-1", invite_group_id: "personal", name: "Marcus Lee", sort_order: 0, is_plus_one: false, slot_type: "guest",
                church_invited: true, dinner_invited: false, church_attending: false, dinner_attending: false,
            },
        ],
        rsvp_responses: [],
        site_settings: [],
    });
});
afterEach(() => vi.unstubAllEnvs());

describe("signing in with a general link", () => {
    const signIn = (word, token) => call(login, { method: "POST", token, body: { password: word, via: "link" } });

    it("signs a guest in to the link without an invite, ignoring case and hyphens", async () => {
        for (const typed of [CODE, CODE.toUpperCase().replaceAll("-", " ")]) {
            const res = await signIn(typed);
            expect(res.statusCode).toBe(200);
            expect(verifySessionToken(res.body.token)).toMatchObject({ role: "full", inviteGroupId: null, generalInviteId: "link-1" });
        }
        setLink({ includes_dinner: false });
        expect((await signIn(CODE)).body.role).toBe("lunch");
    });

    it("counts a wrong code as a failed sign-in", async () => {
        expect((await signIn("k7mq-x2vd-9hrt-p4wd")).statusCode).toBe(401);
        expect(state.limits).toEqual(["203.0.113.7"]);
    });

    it("still signs in personal invites, and refuses unknown codes, before the migration has run", async () => {
        state.missing = true;
        const personal = await signIn(PERSONAL);
        expect(verifySessionToken(personal.body.token)).toMatchObject({ role: "lunch", inviteGroupId: "personal" });
        expect(personal.body).not.toHaveProperty("generalInviteId");
        expect((await signIn(CODE)).statusCode).toBe(401);
        const saved = await call(rsvp, { token: personal.body.token });
        expect(saved.statusCode).toBe(200);
        expect(saved.body).not.toHaveProperty("generalInvite");
        const replied = await edit(personal.body.token, { responderName: "Marcus Lee", guests: [] });
        expect(replied.statusCode).toBe(200);
        expect(state.payloads).toEqual([{ invite_group_id: "personal", responder_name: "Marcus Lee", general_notes: "", guests: [] }]);
        expect((await call(summaryRoute, { token: admin() })).statusCode).toBe(200);
        expect((await links()).statusCode).toBe(503);
    });

    it("reopens the reply on the device that sent it, and only there", async () => {
        const { body } = await send(1, [adult("Daniel Tan")]);
        const again = await signIn(CODE, body.session.token);
        expect(again.body.inviteGroupId).toBe(body.inviteGroup.id);
        const other = await signIn(CODE, createSessionToken("lunch", "personal").token);
        expect(other.body).toMatchObject({ inviteGroupId: null, generalInviteId: "link-1" });
    });
});

describe("replying to a general link", () => {
    it("shows the rules but never the couple's own label, category or message", async () => {
        setLink({ dinner_seat_limit: 5 });
        const res = await call(rsvp, { token: linkGuest() });
        expect(res.body.generalInvite).toEqual({
            id: "link-1", includesDinner: true, extraAdults: 1, churchChildren: "welcome", dinnerChildren: "ask",
            seatsLeft: { church: null, dinner: 5 }, closed: false, deadlinePassed: false,
        });
    });

    it("creates the invite, its people and its personal password, then signs the guest in to it", async () => {
        const res = await send(1, [adult("Daniel Tan"), adult("Grace Lim", { dinnerMeal: "Vegetarian" }), child("Noah Tan", 6)], {
            mobile: "8000 0000",
            generalNotes: " See you ",
        });
        expect(res.statusCode).toBe(201);
        const { session, invitePassword, inviteGroup, alreadySaved, generalInvite } = res.body;
        expect(alreadySaved).toBe(false);
        expect(verifySessionToken(session.token)).toMatchObject({ role: "full", inviteGroupId: inviteGroup.id });
        expect(invitePassword).toMatch(/^daniel-tan-\d{4}$/);
        expect(generalInvite.id).toBe("link-1");
        expect(JSON.stringify(inviteGroup)).not.toContain("80000000");
        expect(group(inviteGroup.id)).toMatchObject({
            group_name: "Daniel Tan", category: "Friends", sort_order: 1, general_invite_id: "link-1", mobile: "+6580000000",
        });
        expect(res.body.rsvp).toMatchObject({ responderName: "Daniel Tan", generalNotes: "See you" });
        // Waits for "Update Notion" like any new invite.
        expect(guestsOf(inviteGroup.id).map((guest) => guest.notion_sync_pending)).toEqual([true, false, false]);
        expect(inviteGroup.guests.map((guest) => [guest.name, guest.customName, guest.childAge, guest.dinnerRequest])).toEqual([
            ["Daniel Tan", null, null, null],
            ["Plus One", "Grace Lim", null, null],
            ["Child", "Noah Tan", 6, "requested"],
        ]);

        const personal = await call(login, { method: "POST", body: { password: invitePassword, via: "link" } });
        expect(personal.body.inviteGroupId).toBe(inviteGroup.id);
    });

    it("gives a guest their own personal password again, and no one else's", async () => {
        const { session, invitePassword, inviteGroup } = (await send(1, [adult("Daniel Tan")])).body;
        const other = (await send(2, [adult("Priya Nair")])).body;
        setLink({ closed_at: "2026-12-02T00:00:00Z" });

        const again = await call(rsvp, { token: session.token, query: { id: other.inviteGroup.id } });
        expect(again.body.invitePassword).toBe(invitePassword);
        expect(JSON.stringify(again.body)).not.toContain(other.invitePassword);
        expect(again.body.inviteGroup.invitePassword).toBeNull();
        const changed = await edit(session.token, { coming: true, people: inviteGroup.guests.map(kept) });
        expect(changed.body.invitePassword).toBe(invitePassword);
    });

    it("never sends a password for an ordinary personal invite or before a reply", async () => {
        const personal = await call(rsvp, { token: createSessionToken("lunch", "personal").token });
        expect(personal.statusCode).toBe(200);
        expect(personal.body).not.toHaveProperty("invitePassword");
        expect(JSON.stringify(personal.body)).not.toContain(PERSONAL);
        expect((await call(rsvp, { token: linkGuest() })).body).not.toHaveProperty("invitePassword");
    });

    it("creates one invite when the same reply is sent twice, at once or later", async () => {
        const both = await Promise.all([send(1, [adult("Daniel Tan")]), send(1, [adult("Daniel Tan")])]);
        expect(both.map((res) => res.statusCode).sort()).toEqual([200, 201]);
        setLink({ closed_at: "2026-12-02T00:00:00Z" });
        const later = await send(1, [adult("Daniel Tan")]);
        expect(later.body).toMatchObject({ alreadySaved: true, inviteGroup: { id: both[0].body.inviteGroup.id } });
        expect(state.db.tables.invite_groups).toHaveLength(2);
    });

    it("never gives the last seat to two replies sent together", async () => {
        setLink({ dinner_seat_limit: 1 });
        const both = await Promise.all([send(1, [adult("Daniel Tan")]), send(2, [adult("Priya Nair")])]);
        const outcomes = both.map((res) => res.body.inviteGroup.guests[0]);
        expect(outcomes.filter((guest) => guest.dinnerAttending)).toHaveLength(1);
        expect(outcomes.filter((guest) => guest.dinnerRequest === "requested")).toHaveLength(1);
        expect(outcomes.every((guest) => guest.churchAttending)).toBe(true);
    });

    it("applies a link's new settings when they change while a reply is being saved", async () => {
        state.beforeSave = () => setLink({ dinner_seat_limit: 0 });
        const res = await send(1, [adult("Daniel Tan")]);
        expect(res.body.inviteGroup.guests[0].dinnerRequest).toBe("requested");
        state.beforeSave = () => setLink({ closed_at: "2026-12-02T00:00:00Z" });
        expect((await send(2, [adult("Priya Nair")])).statusCode).toBe(403);
    });

    it("refuses a closed link, a passed deadline and a reply outside the rules, saving nothing", async () => {
        expect((await send(1, [adult("Daniel Tan"), child("Noah Tan", 12)])).statusCode).toBe(400);
        expect((await send(1, [adult("Daniel Tan")], { mobile: "nope" })).statusCode).toBe(400);
        expect((await send("x", [adult("Daniel Tan")])).statusCode).toBe(400);
        setLink({ closed_at: "2026-12-02T00:00:00Z" });
        const closed = await send(1, [adult("Daniel Tan")]);
        expect([closed.statusCode, closed.body.error]).toEqual([403, expect.stringContaining("closed")]);
        setLink({ closed_at: null });
        state.db.tables.site_settings.push({ id: "s", key: "rsvp_deadline", value: "2020-01-01T00:00:00Z" });
        const late = await send(1, [adult("Daniel Tan")]);
        expect([late.statusCode, late.body.error]).toEqual([403, expect.stringContaining("deadline")]);
        expect(state.db.tables.invite_groups).toHaveLength(1);
    });

    it("rate limits submissions apart from sign-ins", async () => {
        await send(1, [adult("Daniel Tan")]);
        expect(state.limits).toEqual(["reply:203.0.113.7"]);
        state.attempts = maxFailuresPerWindow;
        expect((await send(2, [adult("Priya Nair")])).statusCode).toBe(429);
        expect((await call(login, { method: "POST", body: { password: PERSONAL } })).statusCode).toBe(200);
        expect(state.db.tables.invite_groups).toHaveLength(2);
    });

    it("never writes the mobile number to the logs", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
        state.saveError = { code: "23514", message: "violates check constraint", details: "Failing row contains (+6580000000)" };
        expect((await send(1, [adult("Daniel Tan")], { mobile: "80000000" })).statusCode).toBe(500);
        expect(logged.mock.calls.flat().map(String).join()).toContain("23514");
        expect(JSON.stringify(logged.mock.calls.flat().map((item) => ({ ...item, text: String(item) })))).not.toContain("80000000");
        logged.mockRestore();
    });

    it("sends the database exactly the fields the migration reads", async () => {
        const sql = readFileSync(
            new URL("../../../supabase/migrations/20261228120000_general_invites.sql", import.meta.url),
            "utf8",
        );
        const read = (name) =>
            new Set([...sql.matchAll(new RegExp(`\\b${name}(?:->>?| \\? )'(\\w+)'`, "g"))].map((match) => match[1]));
        const { body } = await send(1, [adult("Daniel Tan")], { mobile: "80000000", generalNotes: "Hi" });
        await edit(body.session.token, { people: body.inviteGroup.guests.map(kept) });
        const sent = new Set(state.payloads.flatMap((payload) => Object.keys(payload)));
        expect([...sent].sort()).toEqual([...read("payload")].sort());
        expect(Object.keys(state.payloads[0].people[0]).sort()).toEqual([...read("v_person")].sort());
    });
});

describe("changing a general reply", () => {
    it("requests a newcomer once the seats are gone, keeps confirmed people and leaves the number and note alone", async () => {
        const { body } = await send(1, [adult("Daniel Tan")], { mobile: "80000000", generalNotes: "Hi" });
        setLink({ dinner_seat_limit: 0, closed_at: "2026-12-02T00:00:00Z" });
        const res = await edit(body.session.token, { people: [...body.inviteGroup.guests.map(kept), adult("Grace Lim")] });
        expect(res.statusCode).toBe(200);
        expect(res.body.inviteGroup.guests.map((guest) => [guest.dinnerAttending, guest.dinnerRequest])).toEqual([
            [true, null],
            [false, "requested"],
        ]);
        expect(group(body.inviteGroup.id).mobile).toBe("+6580000000");
        expect(res.body.rsvp.generalNotes).toBe("Hi");

        const removed = await edit(body.session.token, {
            people: [kept(res.body.inviteGroup.guests[0])],
            removedGuestIds: [res.body.inviteGroup.guests[1].id],
        });
        expect(removed.body.inviteGroup.guests).toHaveLength(1);
    });

    it("holds the older RSVP form to the same rules", async () => {
        const { body } = await send(1, [adult("Daniel Tan", { dinnerAttending: false })]);
        setLink({ dinner_seat_limit: 0 });
        const [guest] = body.inviteGroup.guests;
        const res = await edit(body.session.token, {
            responderName: "Daniel Tan",
            generalNotes: "",
            guests: [{ guestId: guest.id, customName: "", churchAttending: true, dinnerAttending: true, dinnerMeal: "Halal", dietaryPreference: "" }],
        });
        expect(res.body.inviteGroup.guests[0]).toMatchObject({ dinnerAttending: false, dinnerRequest: "requested" });
    });

    it("doesn't overwrite an answer the couple give while an edit is being saved", async () => {
        const { body } = await send(1, [adult("Daniel Tan"), child("Noah Tan", 6)]);
        const [, noah] = body.inviteGroup.guests;
        state.beforeSave = () => Object.assign(guestsOf(body.inviteGroup.id)[1], { dinner_request: "declined" });
        const res = await edit(body.session.token, { people: body.inviteGroup.guests.map(kept) });
        expect(res.body.inviteGroup.guests.find((guest) => guest.id === noah.id).dinnerRequest).toBe("declined");
    });
});

describe("requests stay out of every count until approved", () => {
    it("keeps them from the summary, check-in and seats, but shows the guest the dinner", async () => {
        setLink({ dinner_seat_limit: 0, church_seat_limit: 0 });
        const { body } = await send(1, [adult("Daniel Tan"), adult("Grace Lim")]);
        expect(body.session.role).toBe("full");

        const { summary } = (await call(summaryRoute, { token: admin() })).body;
        expect(summary).toMatchObject({ totalInviteGroups: 1, repliedGroups: 0, declinedGroups: 0 });
        expect([summary.church.invited, summary.dinner.invited]).toEqual([1, 0]);
        for (const eventType of ["ceremony", "dinner"]) {
            const roster = await call(checkIn, { token: body.session.token, query: { eventType } });
            expect(roster.body.attendees).toEqual([]);
        }
        expect(guestsOf(body.inviteGroup.id).some((guest) => guest.notion_sync_pending)).toBe(false);
        expect((await links()).body.links[0].dinner).toMatchObject({ confirmed: 0, requested: 2, left: 0 });

        const again = await call(login, { method: "POST", body: { password: body.invitePassword } });
        expect(again.body.role).toBe("full");

        const choices = guestsOf(body.inviteGroup.id).map((guest) => ({ guestId: guest.id, event: "dinner", decision: "approve" }));
        const approved = await links({ method: "PATCH", body: { action: "decide", inviteGroupId: body.inviteGroup.id, choices } });
        expect(approved.statusCode).toBe(200);
        const after = (await call(summaryRoute, { token: admin() })).body.summary;
        expect(after).toMatchObject({ totalInviteGroups: 2, repliedGroups: 1, dinner: { attending: 2 }, church: { invited: 1 } });
        expect((await links()).body.links[0].dinner).toMatchObject({ confirmed: 2, requested: 0, left: -2 });
    });

    it("doesn't call an invite declined while someone on it still waits", () => {
        const guest = { churchInvited: true, dinnerInvited: false, churchAttending: false, dinnerAttending: false, dinnerRequest: "requested" };
        expect(buildAdminSummary([{ rsvp: {}, guests: [guest] }])).toMatchObject({ repliedGroups: 1, declinedGroups: 0 });
    });
});

describe("/api/admin/settings/general-invites", () => {
    it("is for admins only", async () => {
        const res = await call(settings, { query: { name: "general-invites" }, token: linkGuest() });
        expect(res.statusCode).toBe(401);
    });

    it("creates, edits, closes and reopens a link without changing its code", async () => {
        const created = await links({ method: "POST", body: { name: "Church friends", includesDinner: true, dinnerSeatLimit: 20 } });
        expect(created.statusCode).toBe(201);
        const { id, code } = created.body.link;
        expect(code).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);
        const edited = await links({ method: "PUT", body: { id, extraAdults: 3, category: "Family, friends" } });
        expect(edited.body.link).toMatchObject({ code, name: "Church friends", extraAdults: 3, dinnerSeatLimit: 20, category: "Family friends" });
        const closed = await links({ method: "PATCH", body: { action: "close", id } });
        expect(closed.body.link.closedAt).toBeTruthy();
        const reopened = await links({ method: "PATCH", body: { action: "reopen", id } });
        expect(reopened.body.link.closedAt).toBeNull();

        expect((await links({ method: "POST", body: { name: "" } })).statusCode).toBe(400);
        expect((await links({ method: "PUT", body: { id: "gone", name: "X" } })).statusCode).toBe(404);
        expect((await links({ method: "PATCH", body: { action: "delete", id } })).statusCode).toBe(400);
    });

    it("declines, undoes and approves a request, and refuses one the guest has withdrawn", async () => {
        const { body } = await send(1, [adult("Daniel Tan"), child("Noah Tan", 6)]);
        const inviteGroupId = body.inviteGroup.id;
        const noah = () => guestsOf(inviteGroupId)[1];
        const decide = (decision) =>
            links({ method: "PATCH", body: { action: "decide", inviteGroupId, choices: [{ guestId: noah().id, event: "dinner", decision }] } });

        expect((await links()).body).toMatchObject({ waitingCount: 1, requests: [{ inviteGroupId, items: [{ name: "Noah Tan", childAge: 6 }] }] });
        await decide("decline");
        expect(noah()).toMatchObject({ dinner_request: "declined", dinner_invited: false });
        expect((await links()).body.waitingCount).toBe(0);
        await decide("undo");
        expect(noah().dinner_request).toBe("requested");
        await decide("approve");
        expect(noah()).toMatchObject({ dinner_request: null, dinner_invited: true, dinner_attending: true });
        await decide("undo");
        expect(noah()).toMatchObject({ dinner_request: "requested", dinner_attending: false });

        const people = body.inviteGroup.guests.map((guest) => ({ ...kept(guest), dinnerAttending: false }));
        await edit(body.session.token, { people });
        expect((await decide("approve")).statusCode).toBe(409);
        expect(noah().dinner_attending).toBe(false);
        const personal = await links({
            method: "PATCH",
            body: { action: "decide", inviteGroupId: "personal", choices: [{ guestId: "personal-1", event: "dinner", decision: "approve" }] },
        });
        expect(personal.statusCode).toBe(404);
    });

    it("flags a reply that matches another invite until it is dismissed", async () => {
        const { body } = await send(1, [adult("Lee Marcus")]);
        const pair = { inviteGroupId: body.inviteGroup.id, otherInviteGroupId: "personal" };
        expect((await links()).body.duplicates).toEqual([{ ...pair, sameName: true, sameMobile: false }]);
        await links({ method: "PATCH", body: { action: "dismissDuplicate", ...pair } });
        expect((await links()).body).toMatchObject({ duplicates: [], waitingCount: 0 });
    });

    it("settles a request when the couple invite the guest by hand", async () => {
        const { body } = await send(1, [adult("Daniel Tan"), child("Noah Tan", 6)]);
        const id = body.inviteGroup.id;
        const guests = body.inviteGroup.guests.map((guest) => ({ ...guest, dinnerInvited: true, dinnerAttending: true }));
        const res = await call(inviteById, {
            method: "PUT", query: { id }, token: admin(), body: { invitePassword: body.invitePassword, guests },
        });
        expect(res.statusCode).toBe(200);
        expect(guestsOf(id)[1]).toMatchObject({ dinner_request: null, dinner_invited: true });
        expect((await links()).body.requests).toEqual([]);
    });
});
