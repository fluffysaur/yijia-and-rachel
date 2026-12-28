import { Button } from "../Button";
import { foodSummary, type RsvpChoice } from "../../lib/rsvpFlow";
import type { DinnerMealOption, GuestSlotType } from "../../types/rsvp";
import { PersonHeading } from "./PersonFields";

export type SummaryPerson = {
    id: string;
    name: string;
    slot: GuestSlotType;
    choice: RsvpChoice;
    churchAttending: boolean;
    dinnerAttending: boolean;
    dinnerMeal: DinnerMealOption;
    dietaryPreference: string;
    /** Replaces the line about their events, e.g. to say that a place will be requested. */
    eventsText?: string;
};

function eventSummary(person: SummaryPerson) {
    if (person.choice === "undecided") return "No answer yet";
    if (person.choice === "decline") return "Not coming";
    const events = [person.churchAttending && "Church & Lunch", person.dinnerAttending && "Dinner Banquet"];
    return events.filter(Boolean).join(" and ") || "No event chosen";
}

/** Every answer in a few lines each, for checking before it is sent. */
export function ReplySummary({
    people,
    onChange,
}: {
    people: SummaryPerson[];
    /** Leave out once the answers can no longer be changed. */
    onChange?: (personId: string) => void;
}) {
    return (
        <ul className="divide-y divide-taupe/20 border-y border-taupe/20">
            {people.map((person) => {
                const food =
                    person.churchAttending || person.dinnerAttending
                        ? foodSummary(person.dinnerAttending ? person.dinnerMeal : null, person.dietaryPreference)
                        : "";
                return (
                    <li key={person.id} className="py-3">
                        <PersonHeading
                            name={person.name}
                            slot={person.slot}
                            action={
                                onChange ? (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        className="shrink-0 px-2"
                                        aria-label={`Change answers for ${person.name}`}
                                        onClick={() => onChange(person.id)}
                                    >
                                        Change
                                    </Button>
                                ) : null
                            }
                        />
                        <p className="text-base text-ink">{person.eventsText ?? eventSummary(person)}</p>
                        {food ? <p className="break-words text-base text-taupe">{food}</p> : null}
                    </li>
                );
            })}
        </ul>
    );
}
