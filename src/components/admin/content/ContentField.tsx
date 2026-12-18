import { useId } from "react";
import { controlHeightClass, controlPadYClass } from "../controlStyles";

export const labelClass = "text-xs font-medium uppercase tracking-[0.16em] text-taupe";
export const inputClass =
    `mt-2 block ${controlHeightClass} w-full rounded-xs border border-taupe/20 bg-cream/30 px-3 ${controlPadYClass} text-base text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-invalid:border-rose`;

export function Field({
    label,
    error,
    hint,
    children,
}: {
    label: string;
    error?: string;
    hint?: string;
    children: (props: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => React.ReactNode;
}) {
    const id = useId();
    const noteId = `${id}-note`;
    return (
        <div>
            <label htmlFor={id} className={labelClass}>
                {label}
            </label>
            {children({ id, "aria-invalid": Boolean(error), "aria-describedby": error || hint ? noteId : undefined })}
            {error ? (
                <p id={noteId} role="alert" className="mt-2 text-sm font-medium text-rose-text">
                    {error}
                </p>
            ) : hint ? (
                <p id={noteId} className="mt-2 text-sm text-ink/80">
                    {hint}
                </p>
            ) : null}
        </div>
    );
}
