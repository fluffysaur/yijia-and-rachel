import { useId, useRef } from "react";
import type { TemplatePlaceholder } from "../../lib/invitePlaceholders";
import { controlHeightClass } from "./controlStyles";

/** A text box for one template with tap-to-insert placeholders. */
export function InviteTemplateEditor({
    label,
    value,
    onChange,
    placeholders,
    error,
    disabled = false,
    autoFocus = false,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    placeholders: TemplatePlaceholder[];
    error?: string | null;
    disabled?: boolean;
    autoFocus?: boolean;
}) {
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const errorId = useId();

    const insert = (token: string) => {
        const textarea = textareaRef.current;
        const start = textarea?.selectionStart ?? value.length;
        const end = textarea?.selectionEnd ?? value.length;
        onChange(`${value.slice(0, start)}${token}${value.slice(end)}`);
        const caret = start + token.length;
        // Wait for React to write the new value before moving the caret.
        window.requestAnimationFrame(() => {
            textareaRef.current?.focus();
            textareaRef.current?.setSelectionRange(caret, caret);
        });
    };

    return (
        <div>
            <label className="block">
                <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">{label}</span>
                <textarea
                    ref={textareaRef}
                    autoFocus={autoFocus}
                    className="mt-2 min-h-64 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 font-mono text-sm leading-6 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    disabled={disabled}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                />
            </label>
            {error ? (
                <p
                    id={errorId}
                    role="alert"
                    className="mt-2 text-sm font-medium text-rose-text"
                >
                    {error}
                </p>
            ) : null}
            <p className="mt-4 text-xs font-medium uppercase tracking-[0.16em] text-taupe">Tap to insert</p>
            <div className="mt-2 flex flex-wrap gap-2">
                {placeholders.map((placeholder) => (
                    <button
                        key={placeholder.token}
                        type="button"
                        className={`inline-flex ${controlHeightClass} cursor-pointer items-center rounded-xs border border-taupe/30 bg-white/90 px-4 text-sm text-ink transition hover:border-ink hover:bg-cream/60 disabled:cursor-not-allowed disabled:opacity-50`}
                        onClick={() => insert(placeholder.token)}
                        disabled={disabled}
                    >
                        {placeholder.label}
                    </button>
                ))}
            </div>
        </div>
    );
}
