import { describe, expect, it } from "vitest";
import { validateRsvpDraft } from "./rsvpValidation";
import { findProblems, flowSteps, foodSummary, personLabels, type FlowPerson, type FlowAnswer } from "./rsvpFlow";
import { familyInvite } from "./testing/rsvpPayloadFixtures";

const person = (id: string, slot: FlowPerson["slot"], name: string, overrides: Partial<FlowPerson> = {}): FlowPerson => ({
    id,
    slot,
    name,
    churchInvited: true,
    dinnerInvited: true,
    ...overrides,
});
const answer = (overrides: Partial<FlowAnswer> = {}): FlowAnswer => ({
    choice: "undecided",
    customName: "",
    churchAttending: false,
    dinnerAttending: false,
    ...overrides,
});

describe("personLabels", () => {
    it("numbers unnamed places only when there is more than one of a kind", () => {
        const people = [
            person("a", "guest", "Casey Demo"),
            person("b", "plus_one", "Plus One"),
            person("c", "child", "Child"),
            person("d", "child", "Child"),
        ];
        const labels = personLabels(people, { c: answer({ customName: " Millie " }) });
        expect(people.map((p) => labels[p.id].label)).toEqual(["Casey Demo", "Your guest", "Millie", "Child 2"]);
        expect(labels.b.inText).toBe("your guest");
        expect(labels.d.inText).toBe("Child 2");
    });

    it("says Child, without a number, for a single child", () => {
        expect(personLabels([person("c", "child", "Child")], {}).c.label).toBe("Child");
        const two = [person("a", "plus_one", "Plus One"), person("b", "plus_one", "")];
        expect(Object.values(personLabels(two, {})).map((l) => l.label)).toEqual(["Your guest 1", "Your guest 2"]);
    });
});

describe("findProblems", () => {
    const people = [person("a", "guest", "Casey Demo"), person("b", "child", "Child"), person("c", "child", "Child")];

    it("names the person each problem belongs to", () => {
        const problems = findProblems(
            people,
            {
                a: answer({ choice: "accept" }),
                b: answer({ choice: "accept", churchAttending: true }),
                c: answer(),
            },
            " ",
        );
        expect(problems.map(({ personId, field, message }) => [personId, field, message])).toEqual([
            ["a", "events", "Please select at least one event for Casey Demo, or choose Can't make it."],
            ["b", "name", "Please enter a name for Child 1."],
            ["c", "choice", "Please choose Joining or Can't make it for Child 2."],
            [null, "responder", "Please enter the name of the person submitting this RSVP."],
        ]);
    });

    it("asks for a name wherever validateRsvpDraft does", () => {
        const guests = familyInvite.guests.map((guest) => ({
            guestId: guest.id,
            customName: "",
            churchAttending: true,
            dinnerAttending: false,
            dinnerMeal: guest.dinnerMeal,
            dietaryPreference: "",
        }));
        const result = validateRsvpDraft(familyInvite, { inviteGroupId: familyInvite.id, responderName: "Casey", generalNotes: "", guests });
        const problems = findProblems(
            familyInvite.guests.map((g) => person(g.id, g.slotType!, g.name)),
            Object.fromEntries(guests.map((g) => [g.guestId, answer({ choice: "accept", churchAttending: true })])),
            "Casey",
        );
        expect(problems).toHaveLength(result.errors.length);
    });
});

describe("flowSteps", () => {
    const solo = [person("a", "guest", "Jordan Demo")];
    const group = [person("a", "guest", "Casey Demo"), person("b", "plus_one", "Plus One")];

    it("has one answer screen for a single person", () => {
        expect(flowSteps(solo, { a: answer() })).toEqual(["answer", "check"]);
    });

    it("skips parts and food once everyone has declined", () => {
        expect(flowSteps(group, { a: answer(), b: answer() })).toEqual(["who", "parts", "food", "check"]);
        const declined = answer({ choice: "decline" });
        expect(flowSteps(group, { a: declined, b: declined })).toEqual(["who", "check"]);
    });

    it("skips parts when nothing is left to ask", () => {
        const lunch = group.map((p) => ({ ...p, dinnerInvited: false }));
        const main = answer({ choice: "accept", churchAttending: true });
        expect(flowSteps(lunch, { a: main, b: answer({ choice: "decline" }) })).toEqual(["who", "food", "check"]);
    });
});

describe("foodSummary", () => {
    it("never says the same food answer twice", () => {
        expect(foodSummary("Vegetarian", "Vegetarian")).toBe("Vegetarian");
        expect(foodSummary("Halal", "Vegan, Halal; no beef")).toBe("Halal, Vegan, no beef");
        expect(foodSummary("Standard (Chinese Banquet)", "")).toBe("Standard (Chinese Banquet)");
        expect(foodSummary(null, "Kosher")).toBe("Kosher");
        expect(foodSummary(null, "")).toBe("");
    });
});
