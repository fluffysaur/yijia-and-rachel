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
        const { requested, short } = predictRequests(rules, people, savedPeople({ guests: current } as InviteGroup));
        expect(short).toEqual(["dinner"]);
        expect(people.map((person) => requested[person.key])).toEqual(planned(settings, people, seats, current));
    });
});

describe("seats freed by the same send", () => {
    const settings = link({ dinnerSeatLimit: 2, extraAdults: 2 });
    const guest = (id: string, changes: Partial<InviteGuest> = {}) =>
        ({
            id,
            sortOrder: id === "one" ? 0 : 1,
            name: id === "one" ? "Harbour Teo" : "Plus One",
            customName: id === "one" ? null : "Willow Teo",
            isPlusOne: id !== "one",
            slotType: id === "one" ? "guest" : "plus_one",
            churchInvited: true,
            churchAttending: true,
            dinnerInvited: true,
            dinnerAttending: true,
            dinnerMeal: "Halal",
            dietaryPreference: "",
            ...changes,
        }) as InviteGuest;
    const current = [guest("one"), guest("two")];
    const seats = { church: 2, dinner: 2 };
    const rules = rulesFor(settings, seats);
    const onReply = savedPeople({ guests: current } as InviteGroup);
    const newcomer = { ...newPerson(rules, "adult", "new"), name: "Pebble Teo" };

    it("confirms someone who takes a removed guest's place at a full dinner", () => {
        const people = [onReply[0], newcomer];
        const prediction = predictRequests(rules, people, onReply);
        expect(prediction.requested.new).toEqual([]);
        expect(prediction.free.dinner).toBe(1);

        const reply = buildReply(rules, { coming: true, people, removedGuestIds: ["two"], mobile: "", note: "" }, true);
        const plan = planReply({ link: settings, seats, current, reply });
        expect(plan.people?.map((person) => person.dinnerRequest)).toEqual([null, null]);
    });

    it("frees a seat when someone's box is unticked, and none while everyone keeps theirs", () => {
        expect(predictRequests(rules, onReply, onReply).free.dinner).toBe(0);
        const unticked = [onReply[0], { ...onReply[1], dinner: false }, newcomer];
        expect(predictRequests(rules, unticked, onReply).requested.new).toEqual([]);
        expect(predictRequests(rules, [...onReply, newcomer], onReply).requested.new).toEqual(["dinner"]);
    });
});

// Random replies and changes to them, checked against the server's own rules.
describe("predictRequests against planReply", () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)];
    const times = <T,>(count: number, make: (index: number) => T) => Array.from({ length: count }, (_, i) => make(i));
    const childRules = ["welcome", "ask", "adults_only"] as const;

    function randomPerson(rules: GuestGeneralInvite, kind: FormPerson["kind"], key: string): FormPerson {
        return {
            ...newPerson(rules, kind, key),
            name: `Guest ${key}`,
            age: kind === "child" ? "5" : "",
            church: random() < 0.8 && canJoin(rules, { kind }, "church"),
            dinner: random() < 0.7 && canJoin(rules, { kind }, "dinner"),
        };
    }

    it("finds no mismatch over seeded random replies, edits and removals", () => {
        const mismatches: unknown[] = [];
        let removals = 0;

        for (let run = 0; run < 1500; run++) {
            const settings = link({
                includesDinner: random() < 0.7,
                extraAdults: pick([1, 2, 3]),
                churchChildren: pick(childRules),
                dinnerChildren: pick(childRules),
                churchSeatLimit: pick([null, 4, 6]),
                dinnerSeatLimit: pick([null, 3, 5]),
            });
            const others = { church: Math.floor(random() * 5), dinner: Math.floor(random() * 5) };

            const send = (current: InviteGuest[], people: FormPerson[], removedGuestIds: string[]) => {
                const seats = {
                    church: others.church + current.filter((guest) => guest.churchAttending).length,
                    dinner: others.dinner + current.filter((guest) => guest.dinnerAttending).length,
                };
                // Past a limit the server only says "none left", so the form can't know by how much.
                if (seats.church > (settings.churchSeatLimit ?? Infinity)) return null;
                if (settings.includesDinner && seats.dinner > (settings.dinnerSeatLimit ?? Infinity)) return null;
                const rules = rulesFor(settings, seats);
                if ((["who", "parts"] as const).some((step) => problemsOn(step, rules, people, "").length)) return null;

                const answers = { coming: true, people, removedGuestIds, mobile: "", note: "" };
                const reply = buildReply(rules, answers, current.length > 0);
                const plan = planReply({ link: settings, seats, current, reply });
                if (plan.error !== undefined) {
                    mismatches.push({ run, error: plan.error });
                    return null;
                }
                const onReply = savedPeople({ guests: current } as InviteGroup);
                const { requested } = predictRequests(rules, people, onReply);
                plan.people.forEach((person, index) => {
                    const server = [
                        ...(person.churchRequest === "requested" ? ["church"] : []),
                        ...(person.dinnerRequest === "requested" ? ["dinner"] : []),
                    ].join();
                    const form = requested[people[index].key].join();
                    if (form !== server) mismatches.push({ run, form, server });
                });
                if (removedGuestIds.length) removals++;
                return plan.people;
            };

            const blank = rulesFor(settings);
            const first = send(
                [],
                [
                    randomPerson(blank, "self", "0"),
                    ...times(Math.floor(random() * (settings.extraAdults + 1)), (i) => randomPerson(blank, "adult", `a${i}`)),
                    ...times(Math.floor(random() * 3), (i) => randomPerson(blank, "child", `c${i}`)),
                ],
                [],
            );
            if (!first) continue;

            // The couple answer some requests before the guest comes back.
            const current = first.map((person, index) => {
                const guest = { ...person, id: `g${index}` } as InviteGuest;
                for (const event of ["church", "dinner"] as const) {
                    if (guest[`${event}Request`] !== "requested" || random() < 0.5) continue;
                    const approved = random() < 0.5;
                    guest[`${event}Request`] = approved ? null : "declined";
                    guest[`${event}Invited`] = approved;
                    guest[`${event}Attending`] = approved;
                }
                return guest;
            });
            const changed = savedPeople({ guests: current } as InviteGroup).map((person) => ({
                ...person,
                church: random() < 0.7 ? person.church : !person.church && canJoin(blank, person, "church"),
                dinner: random() < 0.7 ? person.dinner : !person.dinner && canJoin(blank, person, "dinner"),
            }));
            const removed = changed.filter((person) => person.kind !== "self" && random() < 0.3).map((p) => p.key);
            const kept = changed.filter((person) => !removed.includes(person.key));
            if (kept.filter((person) => person.kind === "adult").length < settings.extraAdults && random() < 0.5) {
                kept.push(randomPerson(blank, "adult", "new"));
            }
            send(current, kept, removed);
        }

        expect(mismatches.slice(0, 5)).toEqual([]);
        expect(removals).toBeGreaterThan(100);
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
