import { Pencil } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "./Button";
import { DropdownSurface } from "./DropdownSurface";
import { cleanNameFix, nameFixMessages, nameFixProblem } from "../lib/nameFix";

function NameFixForm({
    currentName,
    pendingName,
    onSend,
    onCancel,
}: {
    currentName: string;
    pendingName: string | null;
    onSend: (name: string) => Promise<void>;
    onCancel: () => void;
}) {
    const [value, setValue] = useState(pendingName ?? currentName);
    const [error, setError] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const [sending, setSending] = useState(false);
    const inputId = useId();
    const errorId = useId();

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (sending) return;
        const problem = nameFixProblem(currentName, value);
        if (problem) {
            setError(problem);
            setFailed(false);
            return;
        }
        setError(null);
        setFailed(false);
        setSending(true);
        try {
            await onSend(cleanNameFix(value));
        } catch {
            setError(nameFixMessages.failed);
            setFailed(true);
            setSending(false);
        }
    };

    return (
        <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4 p-4">
            <div>
                <p className="text-label font-medium uppercase tracking-[0.2em] text-apricot">On our list as</p>
                <p className="mt-1 font-display text-3xl text-ink">{currentName}</p>
            </div>
            <div>
                <label htmlFor={inputId} className="text-label font-medium text-ink">
                    How should it read?
                </label>
                <input
                    id={inputId}
                    type="text"
                    autoComplete="off"
                    value={value}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(event) => {
                        setValue(event.target.value);
                        setError(null);
                        setFailed(false);
                    }}
                    className="mt-2 min-h-11 w-full rounded-none border-0 border-b border-olive bg-transparent px-0 py-2 text-base text-ink focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive"
                />
                {error ? (
                    <p id={errorId} role="alert" className="mt-2 text-base text-plum">
                        {error}
                    </p>
                ) : (
                    <p className="mt-2 text-base leading-relaxed text-ink/70">
                        We&apos;ll update it on our side. Your RSVP isn&apos;t affected.
                    </p>
                )}
            </div>
            <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="secondary" onClick={onCancel} disabled={sending}>
                    Cancel
                </Button>
                <Button type="submit" disabled={sending}>
                    {sending ? "Sending" : failed ? "Try again" : "Send"}
                </Button>
            </div>
        </form>
    );
}

/**
 * Guest-facing "fix how my name is written" surface: a bottom sheet on a phone (the shared
 * dropdown sheet) and an anchored popover from `sm` up. `onSend` rejecting shows the retry state.
 */
export function NameFixSheet({
    open,
    currentName,
    pendingName,
    onSend,
    onClose,
}: {
    open: boolean;
    currentName: string;
    /** The guest's earlier suggestion, so reopening starts from it; sending replaces it. */
    pendingName: string | null;
    onSend: (name: string) => Promise<void>;
    onClose: () => void;
}) {
    return (
        <DropdownSurface
            open={open}
            onClose={onClose}
            title="Fix a name"
            initialFocusSelector="input"
            popoverClassName="paper-grain absolute right-0 top-full z-20 mt-2 w-80 max-w-[calc(100vw-3rem)] shadow-[0_12px_32px_rgba(51,43,39,0.14)]"
        >
            <NameFixForm currentName={currentName} pendingName={pendingName} onSend={onSend} onCancel={onClose} />
        </DropdownSurface>
    );
}

/** The faint pencil beside a guest's name, with its sheet. `onSend` resolves once the fix is saved. */
export function NameFixButton({
    guestName,
    pendingName,
    onSend,
}: {
    guestName: string;
    pendingName: string | null;
    onSend: (name: string) => Promise<void>;
}) {
    const [open, setOpen] = useState(false);
    return (
        <span className="relative">
            <button
                type="button"
                aria-label={`Fix how ${guestName} is written`}
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={() => setOpen(true)}
                className="inline-flex size-11 cursor-pointer items-center justify-center rounded-xs text-ink/40 transition hover:bg-linen/60 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
                <Pencil size={16} aria-hidden="true" />
            </button>
            <NameFixSheet
                open={open}
                currentName={guestName}
                pendingName={pendingName}
                onClose={() => setOpen(false)}
                onSend={async (name) => {
                    await onSend(name);
                    setOpen(false);
                }}
            />
        </span>
    );
}

/** Sage tag under an official name while a suggested fix waits for review. */
export function NameFixTag({ name }: { name: string }) {
    return (
        <span className="inline-block max-w-full rounded-xs bg-olive/10 px-2 text-sm text-ink">
            Fix sent: {name}
        </span>
    );
}
