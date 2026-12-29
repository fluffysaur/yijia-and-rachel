import { useState } from "react";
import { dietaryOptions, formatDietaryPreference, parseDietaryPreference, type DietaryOption } from "../lib/dietary";

// Chips match the Notion "Dietary Restrictions" options; anything else goes in "Other".
export function DietaryField({
    guestId,
    value,
    onChange,
}: {
    guestId: string;
    value: string;
    onChange: (value: string) => void;
}) {
    const { chips } = parseDietaryPreference(value);
    // Keep the raw "Other" text locally so typing commas or spaces isn't normalised mid-word.
    const [other, setOther] = useState(() => parseDietaryPreference(value).other);

    const toggle = (option: DietaryOption) => {
        const next = chips.includes(option) ? chips.filter((chip) => chip !== option) : [...chips, option];
        onChange(formatDietaryPreference(next, other));
    };

    return (
        <fieldset>
            <legend className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                Dietary preference / allergies
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
                {dietaryOptions.map((option) => {
                    const selected = chips.includes(option);
                    return (
                        <button
                            key={option}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggle(option)}
                            className={`min-h-11 cursor-pointer rounded-xs px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive ${
                                selected
                                    ? "bg-olive text-ivory"
                                    : "bg-linen text-ink hover:bg-olive/15"
                            }`}
                        >
                            {option}
                        </button>
                    );
                })}
            </div>
            <label className="mt-3 block">
                <span className="sr-only">Other dietary needs</span>
                <input
                    id={`dietary-other-${guestId}`}
                    className="min-h-11 w-full rounded-none border-0 border-b border-olive bg-transparent px-0 py-2 text-ink focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive"
                    value={other}
                    onChange={(event) => {
                        setOther(event.target.value);
                        onChange(formatDietaryPreference(chips, event.target.value));
                    }}
                    placeholder="Other (e.g. no shellfish)"
                />
            </label>
        </fieldset>
    );
}
