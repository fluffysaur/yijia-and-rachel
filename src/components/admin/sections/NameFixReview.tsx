import { useId, useState } from "react";
import { Button } from "../../Button";
import { cleanNameFix } from "../../../lib/nameFix";
import { controlHeightClass, controlPadYClass } from "../controlStyles";
import { cardLabelClass } from "./tableStyles";

/** What an admin decided about a guest's suggested name: take it (possibly edited) or drop it. */
export type NameFixDecision = { type: "accept"; name: string } | { type: "dismiss" };

/**
 * One guest's pending name fix, beside their name: the suggestion in an editable field, with
 * Accept (renames the guest like any admin edit) and Dismiss (quietly clears the tag).
 */
export function NameFixReview({
    guestName,
    suggestedName,
    onDecide,
}: {
    guestName: string;
    suggestedName: string;
    onDecide: (decision: NameFixDecision) => Promise<void>;
}) {
    const [value, setValue] = useState(suggestedName);
    const [busy, setBusy] = useState<"accept" | "dismiss" | null>(null);
    const [error, setError] = useState<string | null>(null);
    const inputId = useId();
    const cleaned = cleanNameFix(value);

    const decide = async (decision: NameFixDecision) => {
        setBusy(decision.type);
        setError(null);
        try {
            await onDecide(decision);
            setBusy(null);
        } catch (decideError) {
            setError(decideError instanceof Error ? decideError.message : "Couldn't save that. Try again.");
            setBusy(null);
        }
    };

    return (
        <div role="group" aria-label={`Name fix for ${guestName}`} className="border border-sage/40 bg-sage/10 p-3">
            <p className={cardLabelClass}>
                Name fix · on the list as <span className="font-semibold text-ink">{guestName}</span>
            </p>
            <label htmlFor={inputId} className="sr-only">
                {`Name for ${guestName}`}
            </label>
            <input
                id={inputId}
                type="text"
                autoComplete="off"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                className={`mt-2 ${controlHeightClass} ${controlPadYClass} w-full rounded-xs border border-taupe/20 bg-white px-3 text-base text-ink focus:border-ink focus:outline-none`}
            />
            {error ? (
                <p role="alert" className="mt-2 text-table text-rose-text">
                    {error}
                </p>
            ) : null}
            <div className="mt-3 flex gap-2">
                <Button
                    className="flex-1 px-4"
                    disabled={busy !== null || !cleaned}
                    onClick={() => void decide({ type: "accept", name: cleaned })}
                >
                    Accept
                </Button>
                <Button
                    variant="secondary"
                    className="flex-1 px-4"
                    disabled={busy !== null}
                    onClick={() => void decide({ type: "dismiss" })}
                >
                    Dismiss
                </Button>
            </div>
        </div>
    );
}
