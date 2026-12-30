// One person's part of an RSVP: who they are, whether they come, to which events, and what they eat.
// Each piece takes plain values, so a form without a fixed guest list can use them too.
import { ChevronDown } from "lucide-react";
import { useId, type ReactNode } from "react";
import { dinnerMealOptions, type DinnerMealOption, type GuestSlotType } from "../../types/rsvp";
import type { RsvpChoice } from "../../lib/rsvpFlow";
import { DietaryField } from "../DietaryField";
import { FieldError } from "./FieldError";
import { inputClass, legendClass } from "./fieldStyles";

/** The name, its +1 or Child tag, and anything to act on it (such as the name-fix pencil). */
export function PersonHeading({
    name,
    slot,
    note,
    action,
}: {
    name: string;
    slot: GuestSlotType;
    /** Shown under the name, e.g. a name fix waiting for review. */
    note?: ReactNode;
    action?: ReactNode;
}) {
    return (
        <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
                <h3 className="font-display text-xl break-words text-ink">{name}</h3>
                {note ? <p className="mt-1">{note}</p> : null}
            </div>
            {slot !== "guest" ? (
                <span className="shrink-0 text-xs font-semibold uppercase tracking-[0.12em] text-apricot">
                    {slot === "child" ? "Child" : "+1"}
                </span>
            ) : null}
            {action}
        </div>
    );
}

export function AttendanceChoice({
    name,
    value,
    onChange,
    error,
    large = false,
}: {
    name: string;
    value: RsvpChoice;
    onChange: (choice: Exclude<RsvpChoice, "undecided">) => void;
    error?: string;
    large?: boolean;
}) {
    const groupId = useId();
    const errorId = useId();
    return (
        <div className="mt-2">
            <div
                className="flex flex-wrap gap-x-8 gap-y-2"
                role="radiogroup"
                aria-label={`Response for ${name}`}
                aria-describedby={error ? errorId : undefined}
            >
                {(["accept", "decline"] as const).map((choice) => {
                    const selected = value === choice;
                    return (
                        <label
                            key={choice}
                            className={`${large ? "min-h-12" : "min-h-11"} inline-flex cursor-pointer scroll-mt-24 items-center gap-3 py-2 font-display text-lg whitespace-nowrap text-olive transition-colors`}
                        >
                            <input
                                type="radio"
                                name={groupId}
                                value={choice}
                                checked={selected}
                                data-invalid={error && choice === "accept" ? true : undefined}
                                onChange={() => onChange(choice)}
                                className="size-5 shrink-0 cursor-pointer appearance-none rounded-full border border-olive bg-transparent transition-colors checked:bg-olive checked:shadow-[inset_0_0_0_4px_var(--color-ivory)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive"
                            />
                            <span>{choice === "accept" ? "Joining" : "Can't make it"}</span>
                        </label>
                    );
                })}
            </div>
            <FieldError id={errorId} message={error} />
        </div>
    );
}

export function EventChoices({
    name,
    churchInvited,
    dinnerInvited,
    churchAttending,
    dinnerAttending,
    onChange,
    error,
}: {
    name: string;
    churchInvited: boolean;
    dinnerInvited: boolean;
    churchAttending: boolean;
    dinnerAttending: boolean;
    onChange: (changes: { churchAttending?: boolean; dinnerAttending?: boolean }) => void;
    error?: string;
}) {
    const errorId = useId();
    const events = [
        { key: "churchAttending", label: "Church & Lunch", invited: churchInvited, checked: churchAttending },
        { key: "dinnerAttending", label: "Dinner Banquet", invited: dinnerInvited, checked: dinnerAttending },
    ] as const;
    return (
        <fieldset className="mt-1 min-w-0" aria-describedby={error ? errorId : undefined}>
            <legend className="sr-only">Events for {name}</legend>
            {events
                .filter((event) => event.invited)
                .map((event, index) => (
                    <label key={event.key} className="flex min-h-11 cursor-pointer items-center gap-3 text-base text-ink">
                        <input
                            className="size-5 shrink-0 accent-olive"
                            type="checkbox"
                            checked={event.checked}
                            data-invalid={error && index === 0 ? true : undefined}
                            onChange={(change) => onChange({ [event.key]: change.target.checked })}
                        />
                        <span>{event.label}</span>
                    </label>
                ))}
            <FieldError id={errorId} message={error} />
        </fieldset>
    );
}

/** The name typed for a +1 or child place. */
export function PersonNameField({
    slot,
    value,
    onChange,
    error,
    label,
    placeholder,
    readOnly = false,
    autoComplete,
}: {
    slot: "guest" | "plus_one" | "child";
    value: string;
    onChange: (value: string) => void;
    error?: string;
    /** Replaces the label and its required mark. */
    label?: string;
    placeholder?: string;
    readOnly?: boolean;
    autoComplete?: string;
}) {
    const id = useId();
    const errorId = useId();
    return (
        <div className="mt-3">
            <label htmlFor={id} className={legendClass}>
                {label ?? (
                    <>
                        {slot === "child" ? "Child's name" : "Guest name (+1)"} <span className="text-plum">*</span>
                    </>
                )}
            </label>
            <input
                id={id}
                className={inputClass}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder ?? (label ? undefined : slot === "child" ? "Enter your child's name" : "Enter your +1's full name")}
                readOnly={readOnly}
                autoComplete={autoComplete}
                // The longest name the server takes.
                maxLength={120}
                required
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                data-invalid={error ? true : undefined}
            />
            <FieldError id={errorId} message={error} />
        </div>
    );
}

export function FoodFields({
    id,
    dinner,
    meal,
    onMealChange,
    dietaryPreference,
    onDietaryChange,
}: {
    /** Unique per person. */
    id: string;
    /** The meal is only asked of someone coming to dinner. */
    dinner: boolean;
    meal: DinnerMealOption;
    onMealChange: (meal: DinnerMealOption) => void;
    dietaryPreference: string;
    onDietaryChange: (value: string) => void;
}) {
    return (
        <div className="mt-3 space-y-4">
            {dinner ? (
                <label className="block">
                    <span className={legendClass}>Dinner meal</span>
                    <span className="relative mt-2 block">
                        <select
                            className="min-h-11 w-full appearance-none rounded-none border-0 border-b border-olive bg-transparent py-2 pl-0 pr-8 text-ink focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive"
                            value={meal}
                            onChange={(event) => onMealChange(event.target.value as DinnerMealOption)}
                        >
                            {dinnerMealOptions.map((option) => (
                                <option key={option} value={option}>
                                    {option}
                                </option>
                            ))}
                        </select>
                        <ChevronDown
                            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink"
                            size={16}
                            aria-hidden="true"
                        />
                    </span>
                </label>
            ) : null}
            <DietaryField guestId={id} value={dietaryPreference} onChange={onDietaryChange} />
        </div>
    );
}
