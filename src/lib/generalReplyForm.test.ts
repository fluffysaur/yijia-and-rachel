import { describe, expect, it } from "vitest";
import type { GeneralInvite, GuestGeneralInvite } from "../types/generalInvite";
import type { InviteGroup, InviteGuest } from "../types/rsvp";
import { planReply } from "./generalReply";
import {
    buildReply,
    canJoin,
    childrenNote,
    eventStatuses,
    newPerson,
    predictRequests,
    problemsOn,
    savedPeople,
    type FormPerson,
} from "./generalReplyForm";

const link = (changes: Partial<GeneralInvite> = {}) => ({
    includesDinner: true,
    extraAdults: 1,
    churchChildren: "welcome" as const,
    dinnerChildren: "ask" as const,
    churchSeatLimit: null as number | null,
    dinnerSeatLimit: null as number | null,
    ...changes,
});

/** The rules a guest sees for a link, with this many seats already taken. */
function rulesFor(settings: ReturnType<typeof link>, taken = { church: 0, dinner: 0 }): GuestGeneralInvite {
    const left = (limit: number | null, used: number) => (limit === null ? null : Math.max(0, limit - used));
    return {
        ...settings,
        id: "link-1",
        seatsLeft: {
            church: left(settings.churchSeatLimit, taken.church),
            dinner: settings.includesDinner ? left(settings.dinnerSeatLimit, taken.dinner) : null,
        },
        closed: false,
        deadlinePassed: false,
    };
}

function family(rules: GuestGeneralInvite): FormPerson[] {
    return [
        { ...newPerson(rules, "self", "a"), name: "Harbour Teo" },
        { ...newPerson(rules, "adult", "b"), name: "Willow Teo" },
        { ...newPerson(rules, "child", "c"), name: "Pebble Teo", age: "6", dinner: rules.includesDinner },
    ];
}

/** Each person's requests as the server's rules would save them. */
function planned(settings: ReturnType<typeof link>, people: FormPerson[], seats = { church: 0, dinner: 0 }, current: InviteGuest[] = []) {
    const reply = buildReply(
        rulesFor(settings, seats),
        { coming: true, people, removedGuestIds: [], mobile: "", note: "" },
        current.length > 0,
    );
    const plan = planReply({ link: settings, seats, current, reply });
    if (plan.error !== undefined) throw new Error(plan.error);
    return plan.people.map((person) => [
        ...(person.churchRequest === "requested" ? ["church"] : []),
        ...(person.dinnerRequest === "requested" ? ["dinner"] : []),
    ]);
}

describe("predictRequests", () => {
    it.each([
        ["no limits", link(), { church: 0, dinner: 0 }],
        ["a child who has to ask at both", link({ churchChildren: "ask" }), { church: 0, dinner: 0 }],
        ["a party that exactly fits", link({ dinnerSeatLimit: 5 }), { church: 0, dinner: 2 }],
        ["too few dinner seats", link({ dinnerSeatLimit: 4 }), { church: 0, dinner: 2 }],
        ["too few lunch seats", link({ churchSeatLimit: 2 }), { church: 0, dinner: 0 }],
        ["a full dinner", link({ dinnerSeatLimit: 2 }), { church: 0, dinner: 3 }],
        ["a church only link", link({ includesDinner: false }), { church: 0, dinner: 0 }],
    ])("agrees with the server's rules: %s", (_, settings, seats) => {
        const rules = rulesFor(settings, seats);
        const people = family(rules);
        const { requested } = predictRequests(rules, people);
        expect(people.map((person) => requested[person.key])).toEqual(planned(settings, people, seats));
    });

    it("agrees with the server on an edit that keeps seats and adds a guest to a full event", () => {
        const settings = link({ dinnerSeatLimit: 1, extraAdults: 2 });
        const current = [
            {
                id: "one",
                sortOrder: 0,
                name: "Harbour Teo",
                isPlusOne: false,
                slotType: "guest",
                customName: null,
                churchInvited: true,
                churchAttending: true,
                dinnerInvited: true,
                dinnerAttending: true,
                dinnerMeal: "Halal",
                dietaryPreference: "",
            },
        ] as InviteGuest[];
        const seats = { church: 1, dinner: 1 };
        const rules = rulesFor(settings, seats);
        const people = [
            ...savedPeople({ guests: current } as InviteGroup),
            { ...newPerson(rules, "adult", "b"), name: "Willow Teo" },
        ];
        const { requested, short } = predictRequests(rules, people);
        expect(short).toEqual(["dinner"]);
        expect(people.map((person) => requested[person.key])).toEqual(planned(settings, people, seats, current));
    });
});

describe("the form's rules", () => {
    it("never offers dinner on a church only link", () => {
        const rules = rulesFor(link({ includesDinner: false }));
        expect(newPerson(rules, "self", "a")).toMatchObject({ church: true, dinner: false });
        expect(canJoin(rules, { kind: "adult" }, "dinner")).toBe(false);
        expect(childrenNote(rules)).toBeNull();
    });

    it("says when dinner is for adults only, and keeps it off a child", () => {
        const rules = rulesFor(link({ dinnerChildren: "adults_only" }));
        expect(canJoin(rules, { kind: "child" }, "dinner")).toBe(false);
        expect(childrenNote(rules)).toEqual({
            text: "Children are welcome at lunch. Dinner is for adults only.",
            asks: false,
        });
    });

    it("needs a name, and an age for a child, and lets the mobile number stay empty", () => {
        const rules = rulesFor(link());
        const people = [newPerson(rules, "self", "a"), newPerson(rules, "child", "c")];
        expect(problemsOn("who", rules, people, "").map((problem) => [problem.key, problem.field])).toEqual([
            ["a", "name"],
            ["c", "name"],
            ["c", "age"],
        ]);
        expect(problemsOn("who", rules, family(rules), "not a number")).toMatchObject([{ field: "mobile" }]);
    });

    it("needs at least one part for each new person", () => {
        const rules = rulesFor(link());
        const [self, other] = family(rules);
        expect(problemsOn("parts", rules, [self, { ...other, church: false, dinner: false }], "")).toMatchObject([
            { key: "b", field: "events" },
        ]);
    });

    it("asks only for a name and a note on a Can't make it", () => {
        const rules = rulesFor(link());
        const answers = { coming: false, people: family(rules), removedGuestIds: [], mobile: "80000000", note: " Sorry " };
        expect(buildReply(rules, answers, false)).toEqual({
            coming: false,
            people: [{ kind: "adult", name: "Harbour Teo", churchAttending: false, dinnerAttending: false }],
            generalNotes: "Sorry",
        });
    });

    it("words a saved person's standing per event", () => {
        const guest = {
            churchAttending: true,
            churchRequest: null,
            dinnerAttending: false,
            dinnerRequest: "declined",
        } as InviteGuest;
        expect(eventStatuses(guest)).toEqual([
            { event: "church", status: "Confirmed" },
            { event: "dinner", status: "Unable to host" },
        ]);
    });
});
