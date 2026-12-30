// The rules behind the step-by-step RSVP form. They take plain people and answers, not an
// InviteGroup, so a form without a fixed guest list can use them too. What may be saved is still
// decided by validateRsvpDraft; these only say who is missing what, and where to ask for it.
import type { GuestSlotType, InviteGuest, RsvpGuestDraft } from "../types/rsvp";
import { parseDietaryPreference } from "./dietary";

export type RsvpChoice = "undecided" | "accept" | "decline";

export type FlowPerson = {
    id: string;
    /** "plus_one" and "child" are places whose name the guest types. */
    slot: GuestSlotType;
    name: string;
    churchInvited: boolean;
    dinnerInvited: boolean;
};

export type FlowAnswer = Pick<RsvpGuestDraft, "customName" | "churchAttending" | "dinnerAttending"> & {
    choice: RsvpChoice;
};

export type PersonLabel = {
    /** For headings and control names. */
    label: string;
    /** For the middle of a sentence. */
    inText: string;
};

export type ProblemField = "choice" | "events" | "name" | "responder";

export type Problem = { personId: string | null; field: ProblemField; message: string };

export type FlowStep = "answer" | "who" | "parts" | "food" | "check";

export function toFlowPerson(guest: InviteGuest): FlowPerson {
    return {
        id: guest.id,
        slot: guest.slotType === "child" ? "child" : guest.isPlusOne ? "plus_one" : "guest",
        name: guest.name,
        churchInvited: guest.churchInvited,
        dinnerInvited: guest.dinnerInvited,
    };
}

/** The names the invite gives a place nobody has named yet. */
const isStockName = (name: string) => ["", "plus one", "child"].includes(name.trim().toLowerCase());

/** Display only: a typed name, else "Your guest" or "Child", numbered when there are several. */
export function personLabels(
    people: readonly FlowPerson[],
    answers: Record<string, Pick<FlowAnswer, "customName"> | undefined>,
): Record<string, PersonLabel> {
    const total = (slot: GuestSlotType) => people.filter((person) => person.slot === slot).length;
    const seen = { guest: 0, plus_one: 0, child: 0 };
    return Object.fromEntries(
        people.map((person) => {
            const number = ++seen[person.slot];
            const same = (text: string): PersonLabel => ({ label: text, inText: text });
            if (person.slot === "guest") return [person.id, same(person.name.trim() || "Guest")];

            const typed = answers[person.id]?.customName.trim();
            const given = typed || (isStockName(person.name) ? "" : person.name.trim());
            if (given) return [person.id, same(given)];

            const suffix = total(person.slot) > 1 ? ` ${number}` : "";
            if (person.slot === "child") return [person.id, same(`Child${suffix}`)];
            return [person.id, { label: `Your guest${suffix}`, inText: `your guest${suffix}` }];
        }),
    );
}

const attending = (answer: FlowAnswer) => answer.churchAttending || answer.dinnerAttending;

/** Everything still missing, person by person and then the responder. */
export function findProblems(
    people: readonly FlowPerson[],
    answers: Record<string, FlowAnswer>,
    responderName: string,
): Problem[] {
    const labels = personLabels(people, answers);
    const children = people.filter((person) => person.slot === "child").length;
    const problems: Problem[] = [];

    for (const person of people) {
        const answer = answers[person.id];
        const { inText } = labels[person.id];
        const add = (field: ProblemField, message: string) => problems.push({ personId: person.id, field, message });

        if (answer.choice === "undecided") {
            add("choice", `Please choose Joining or Can't make it for ${inText}.`);
        } else if (answer.choice === "accept" && !attending(answer)) {
            add("events", `Please select at least one event for ${inText}, or choose Can't make it.`);
        }
        if (person.slot !== "guest" && attending(answer) && !answer.customName.trim()) {
            add(
                "name",
                person.slot === "child" && children === 1
                    ? "Please enter a name for each child who is coming."
                    : `Please enter a name for ${inText}.`,
            );
        }
    }

    if (!responderName.trim()) {
        problems.push({
            personId: null,
            field: "responder",
            message: "Please enter the name of the person submitting this RSVP.",
        });
    }
    return problems;
}

/** One person answers everything on one screen; a group skips whatever it has nothing to answer. */
export function flowSteps(people: readonly FlowPerson[], answers: Record<string, FlowAnswer>): FlowStep[] {
    if (people.length === 1 && people[0].slot === "guest") return ["answer", "check"];

    const coming = people.filter((person) => answers[person.id].choice !== "decline");
    const needsParts = coming.some((person) => {
        const answer = answers[person.id];
        return (
            answer.choice === "undecided" ||
            person.slot !== "guest" ||
            (person.churchInvited && person.dinnerInvited) ||
            !attending(answer)
        );
    });
    return ["who", ...(needsParts ? (["parts"] as const) : []), ...(coming.length ? (["food"] as const) : []), "check"];
}

export function stepForProblem(steps: readonly FlowStep[], problem: Problem): FlowStep {
    if (problem.field === "responder") return "check";
    if (steps[0] === "answer") return "answer";
    return problem.field === "choice" ? "who" : "parts";
}

/** A meal and a dietary chip that say the same thing are listed once. Pass no meal when there is no dinner. */
export function foodSummary(meal: string | null, dietaryPreference: string): string {
    const { chips, other } = parseDietaryPreference(dietaryPreference);
    return [meal, ...chips.filter((chip) => chip !== meal), other].filter(Boolean).join(", ");
}
