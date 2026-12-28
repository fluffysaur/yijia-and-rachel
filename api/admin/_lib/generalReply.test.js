import { describe, expect, it } from "vitest";
import * as browser from "../../../src/lib/generalReply.ts";
import * as server from "./generalReply.js";

const link = (overrides = {}) => ({
    id: "link-1",
    includesDinner: true,
    extraAdults: 1,
    churchChildren: "welcome",
    dinnerChildren: "ask",
    churchSeatLimit: null,
    dinnerSeatLimit: null,
    ...overrides,
});
const adult = (name, overrides = {}) => ({
    kind: "adult",
    name,
    churchAttending: true,
    dinnerAttending: true,
    dinnerMeal: "Halal",
    dietaryPreference: "",
    ...overrides,
});
const child = (name, age, overrides = {}) => adult(name, { kind: "child", age, ...overrides });
const noSeats = { church: 0, dinner: 0 };
const party = [adult("Daniel Tan"), adult("Grace Lim"), child("Noah Tan", 6)];

/** "church:yes/dinner:requested" for each person. */
const places = (plan) =>
    plan.people.map((person) =>
        ["church", "dinner"]
            .map((key) => `${key}:${person[`${key}Request`] ?? (person[`${key}Attending`] ? "yes" : "no")}`)
            .join("/"),
    );
/** The saved rows a plan leaves behind, as the next edit reads them. */
const saved = (plan) => plan.people.map((person, index) => ({ ...person, id: person.id ?? `g${index}` }));
/** The same reply sent again as an edit. */
const again = (guests, change = (person) => person) =>
    guests.map((guest) =>
        change({
            guestId: guest.id,
            name: guest.customName ?? guest.name,
            churchAttending: guest.churchAttending || guest.churchRequest === "requested",
            dinnerAttending: guest.dinnerAttending || guest.dinnerRequest === "requested",
            dinnerMeal: guest.dinnerMeal,
            dietaryPreference: guest.dietaryPreference,
        }),
    );

// Demo mode and the server must apply the same rules.
describe.each([["browser", browser], ["server", server]])("general reply rules (%s)", (_name, lib) => {
    const plan = (reply, options = {}) =>
        lib.planReply({ link: link(options.link), seats: options.seats ?? noSeats, current: options.current, reply: { coming: true, ...reply } });

    it("confirms a party within the limits and builds a normal invite from it", () => {
        const result = plan({ people: party }, { link: { dinnerChildren: "welcome" } });
        expect(places(result)).toEqual(["church:yes/dinner:yes", "church:yes/dinner:yes", "church:yes/dinner:yes"]);
        expect(result.people).toMatchObject([
            { id: null, sortOrder: 0, name: "Daniel Tan", slotType: "guest", isPlusOne: false, customName: null, childAge: null },
            { id: null, sortOrder: 1, name: "Plus One", slotType: "plus_one", isPlusOne: true, customName: "Grace Lim" },
            { id: null, sortOrder: 2, name: "Child", slotType: "child", isPlusOne: true, customName: "Noah Tan", childAge: 6 },
        ]);
    });

    it("requests an 'ask us first' child while the adults are confirmed", () => {
        const result = plan({ people: party });
        expect(places(result)).toEqual(["church:yes/dinner:yes", "church:yes/dinner:yes", "church:yes/dinner:requested"]);
        // Not invited until approved, so nothing that counts invited or attending guests sees the request.
        expect(result.people[2]).toMatchObject({ dinnerInvited: false, dinnerAttending: false });
    });

    it("refuses a child at an adults-only event but allows them at the other one", () => {
        const rules = { link: { dinnerChildren: "adults_only" } };
        expect(plan({ people: party }, rules).error).toContain("adults only");
        const lunchOnly = [party[0], child("Noah Tan", 6, { dinnerAttending: false })];
        const result = plan({ people: lunchOnly }, rules);
        expect(places(result)).toEqual(["church:yes/dinner:yes", "church:yes/dinner:no"]);
        expect(result.people[1].dinnerInvited).toBe(false);
    });

    it("needs an age from 0 to 11 for every child", () => {
        for (const age of [undefined, null, 12, -1, 3.5, "6"]) {
            expect(plan({ people: [party[0], child("Noah Tan", age)] }).error).toContain("Noah Tan");
        }
        for (const age of [0, 11]) expect(plan({ people: [party[0], child("Noah Tan", age)] }).error).toBeUndefined();
    });

    it("limits extra adults but not children", () => {
        const two = [party[0], party[1], adult("Marcus Lee")];
        expect(plan({ people: two }).error).toContain("up to 1 more adult");
        expect(plan({ people: two }, { link: { extraAdults: 2 } }).error).toBeUndefined();
        expect(plan({ people: party.slice(0, 2) }, { link: { extraAdults: 0 } }).error).toContain("one adult");
        expect(plan({ people: [party[0], child("Noah", 1), child("Mia", 2)] }, { link: { extraAdults: 0 } }).error).toBeUndefined();
    });

    it("requests the whole party for an event they don't fit, and only that event", () => {
        const couple = party.slice(0, 2);
        const rules = { link: { dinnerSeatLimit: 10, churchSeatLimit: 50 } };
        expect(places(plan({ people: couple }, { ...rules, seats: { church: 9, dinner: 8 } }))).toEqual([
            "church:yes/dinner:yes",
            "church:yes/dinner:yes",
        ]);
        expect(places(plan({ people: couple }, { ...rules, seats: { church: 9, dinner: 9 } }))).toEqual([
            "church:yes/dinner:requested",
            "church:yes/dinner:requested",
        ]);
    });

    it("counts an 'ask us first' child as part of the party", () => {
        const result = plan({ people: party }, { link: { dinnerSeatLimit: 2 } });
        expect(places(result).every((place) => place.endsWith("dinner:requested"))).toBe(true);
    });

    it("takes a 'can't make it' with only a name, even when full", () => {
        const result = plan({ coming: false, people: [{ name: " Priya  Nair " }, party[1]] }, { link: { churchSeatLimit: 0 } });
        expect(places(result)).toEqual(["church:no/dinner:no"]);
        expect(result.people[0]).toMatchObject({ name: "Priya Nair", churchInvited: true, dinnerInvited: true });
        expect(plan({ coming: false, people: [{ name: " " }] }).error).toContain("name");
    });

    it("refuses a reply with missing names or parts", () => {
        const none = { churchAttending: false, dinnerAttending: false };
        expect(plan({ people: [] }).error).toBeTruthy();
        expect(plan({ people: [adult("Daniel Tan", none)] }).error).toContain("at least one part");
        expect(plan({ people: [party[0], adult("  ")] }).error).toContain("guest's name");
        expect(plan({ people: [party[0], adult("Grace Lim", none)] }).error).toContain("Grace Lim");
        expect(plan({ people: [party[0]] }, { link: { includesDinner: false } }).error).toContain("doesn't include the dinner");
    });

    it("keeps confirmed people when the limits are lowered, and requests newcomers", () => {
        const current = saved(plan({ people: party.slice(0, 2) }));
        const lowered = { link: { dinnerSeatLimit: 1, extraAdults: 0 }, seats: { church: 2, dinner: 2 }, current };
        expect(places(plan({ people: again(current) }, lowered))).toEqual(["church:yes/dinner:yes", "church:yes/dinner:yes"]);
        const withChild = plan({ people: [...again(current), child("Noah Tan", 6)] }, { ...lowered, link: { ...lowered.link, dinnerChildren: "welcome" } });
        expect(places(withChild)[2]).toBe("church:yes/dinner:requested");
        expect(plan({ people: [...again(current), adult("Marcus Lee")] }, lowered).error).toContain("one adult");
    });

    it("gives back the seat of someone taken off before checking a newcomer", () => {
        const current = saved(plan({ people: party.slice(0, 2) }));
        const full = { link: { dinnerSeatLimit: 2 }, seats: { church: 2, dinner: 2 }, current };
        const swap = plan({ people: [...again(current).slice(0, 1), adult("Marcus Lee")], removedGuestIds: ["g1"] }, full);
        expect(places(swap)).toEqual(["church:yes/dinner:yes", "church:yes/dinner:yes"]);
        expect(swap.removedGuestIds).toEqual(["g1"]);
    });

    it("leaves a waiting or declined request to the couple, even if seats have opened", () => {
        const current = saved(plan({ people: party.slice(0, 2) }, { link: { dinnerSeatLimit: 0 } }));
        current[1] = { ...current[1], dinnerRequest: "declined" };
        expect(places(plan({ people: again(current) }, { current }))).toEqual(["church:yes/dinner:requested", "church:yes/dinner:declined"]);
        const wanting = again(current, (person) => ({ ...person, dinnerAttending: true }));
        expect(places(plan({ people: wanting }, { current }))[1]).toBe("church:yes/dinner:declined");
    });

    it("lets a guest withdraw a request or stop coming altogether", () => {
        const current = saved(plan({ people: party }));
        const withdrawn = plan({ people: again(current, (person) => ({ ...person, dinnerAttending: false })) }, { current });
        expect(places(withdrawn)).toEqual(["church:yes/dinner:no", "church:yes/dinner:no", "church:yes/dinner:no"]);
        const gone = plan({ coming: false, people: [] }, { current });
        expect(gone.people.map((person) => person.customName ?? person.name)).toEqual(["Daniel Tan", "Grace Lim", "Noah Tan"]);
        expect(places(gone).every((place) => place === "church:no/dinner:no")).toBe(true);
    });

    it("makes someone the couple took off an event ask for it", () => {
        const current = saved(plan({ people: [party[0]] }));
        current[0] = { ...current[0], dinnerInvited: false, dinnerAttending: false };
        expect(places(plan({ people: again(current) }, { current }))).toEqual(["church:yes/dinner:no"]);
        const asking = again(current, (person) => ({ ...person, dinnerAttending: true }));
        expect(places(plan({ people: asking }, { current }))).toEqual(["church:yes/dinner:requested"]);
    });

    it("refuses an edit that doesn't match the people on the invite", () => {
        const current = saved(plan({ people: party }));
        const people = again(current);
        expect(plan({ people: people.slice(0, 2) }, { current }).error).toContain("reload");
        expect(plan({ people: [...people, { ...people[0], guestId: "someone-else" }] }, { current }).error).toContain("reload");
        expect(plan({ people: [...people, people[1]] }, { current }).error).toContain("reload");
        expect(plan({ people: people.slice(1), removedGuestIds: ["g0"] }, { current }).error).toBeTruthy();
    });

    it("keeps a request the older RSVP form can't show", () => {
        const current = saved(plan({ people: party }));
        const drafts = current.map((guest) => ({
            guestId: guest.id,
            customName: guest.customName ?? "",
            churchAttending: guest.churchAttending,
            dinnerAttending: guest.dinnerAttending,
            dinnerMeal: guest.dinnerMeal,
            dietaryPreference: "No nuts",
        }));
        const result = plan(lib.replyFromDraft(current, drafts), { current });
        expect(places(result)).toEqual(["church:yes/dinner:yes", "church:yes/dinner:yes", "church:yes/dinner:requested"]);
        expect(result.people[0].dietaryPreference).toBe("No nuts");
    });

    it("tidies mobile numbers so the same one always matches", () => {
        for (const value of ["8000 0000", "+65 8000-0000", "6580000000", "006580000000"]) {
            expect(lib.cleanMobile(value)).toBe("+6580000000");
        }
        expect(lib.cleanMobile("  ")).toBeNull();
        expect(lib.cleanMobile(undefined)).toBeNull();
        expect(lib.cleanMobile("call me")).toBeUndefined();
    });

    it("checks a link's settings and fills in the defaults", () => {
        expect(lib.cleanGeneralInvite({ name: " Church  friends " }).values).toEqual({
            name: "Church friends",
            category: null,
            includesDinner: false,
            extraAdults: 1,
            churchChildren: "welcome",
            dinnerChildren: "ask",
            churchSeatLimit: null,
            dinnerSeatLimit: null,
            message: "",
        });
        expect(lib.cleanGeneralInvite({ dinnerSeatLimit: 4 }, { name: "Kept", extraAdults: 3 }).values).toMatchObject({
            name: "Kept",
            extraAdults: 3,
            dinnerSeatLimit: 4,
        });
        for (const bad of [{ name: "" }, { extraAdults: -1 }, { extraAdults: null }, { churchChildren: "maybe" }, { dinnerSeatLimit: 1.5 }]) {
            expect(lib.cleanGeneralInvite({ name: "Link", ...bad }).error).toBeTruthy();
        }
    });

    it("approves, declines and undoes a request, and refuses an answer that no longer applies", () => {
        const asking = { dinnerInvited: false, dinnerAttending: false, dinnerRequest: "requested" };
        const approved = lib.decideRequest(asking, "dinner", "approve");
        expect(approved).toEqual({ dinnerInvited: true, dinnerAttending: true, dinnerRequest: null });
        const declined = lib.decideRequest(asking, "dinner", "decline");
        expect(declined).toEqual({ dinnerInvited: false, dinnerAttending: false, dinnerRequest: "declined" });
        expect(lib.decideRequest(approved, "dinner", "undo")).toEqual(asking);
        expect(lib.decideRequest(declined, "dinner", "undo")).toEqual(asking);
        const withdrawn = { dinnerInvited: true, dinnerAttending: false, dinnerRequest: null };
        for (const decision of ["approve", "decline", "undo", "other"]) expect(lib.decideRequest(withdrawn, "dinner", decision)).toBeNull();
    });

    it("builds the admin overview: seats without requests, requests per invite and duplicates once", () => {
        const guest = (id, name, overrides = {}) => ({
            id, name, isPlusOne: false, slotType: "guest", customName: null, churchAttending: true, dinnerAttending: false, ...overrides,
        });
        const rows = [
            { id: "personal", groupName: "Lee Marcus", rsvp: null, guests: [guest("a", "Lee Marcus")] },
            {
                id: "r1", groupName: "Marcus Lee", generalInviteId: "link-1", mobile: "+6580000000",
                rsvp: { generalNotes: "A note", submittedAt: "2026-12-02" },
                guests: [
                    guest("b", "Marcus Lee", { dinnerRequest: "requested" }),
                    guest("c", "Child", { slotType: "child", isPlusOne: true, customName: "Noah", childAge: 6, dinnerRequest: "declined" }),
                ],
            },
            {
                id: "r2", groupName: "陈美玲", generalInviteId: "link-1", mobile: "+6580000000",
                rsvp: { generalNotes: "", submittedAt: "2026-12-01" },
                guests: [guest("d", "陈美玲", { dinnerAttending: true }), guest("e", "Child", { slotType: "child", isPlusOne: true, customName: "Noah" })],
            },
        ];
        const overview = lib.buildGeneralOverview([link({ dinnerSeatLimit: 0 }), link({ id: "link-2", includesDinner: false })], rows);
        expect(overview.links[0]).toMatchObject({
            replies: 2,
            church: { limit: null, confirmed: 4, requested: 0, left: null },
            dinner: { limit: 0, confirmed: 1, requested: 1, left: -1 },
        });
        expect(overview.links[1]).toMatchObject({ replies: 0, dinner: null });
        expect(overview.requests).toEqual([
            {
                inviteGroupId: "r1", generalInviteId: "link-1", name: "Marcus Lee", mobile: "+6580000000", note: "A note", submittedAt: "2026-12-02",
                items: [{ guestId: "b", event: "dinner", name: "Marcus Lee", childAge: null }],
            },
        ]);
        // Word order is ignored and Chinese names are compared; two children called Noah are not a match.
        expect(overview.duplicates).toEqual([
            { inviteGroupId: "r1", otherInviteGroupId: "personal", sameName: true, sameMobile: false },
            { inviteGroupId: "r1", otherInviteGroupId: "r2", sameName: false, sameMobile: true },
        ]);
        expect(overview.waitingCount).toBe(3);
        rows[1].duplicateDismissedIds = ["personal"];
        rows[2].duplicateDismissedIds = ["r1"];
        expect(lib.buildGeneralOverview([link()], rows).duplicates).toEqual([]);
    });
});
