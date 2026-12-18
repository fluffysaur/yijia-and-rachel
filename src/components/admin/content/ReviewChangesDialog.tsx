import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { AdminInlineStatus } from "../AdminInlineStatus";
import type { FieldChange } from "../../../lib/eventForm";
import { controlHeightClass, controlPadYClass } from "../controlStyles";

export function ReviewChangesDialog({
    open,
    sectionLabel,
    changes,
    savedBy,
    onSavedByChange,
    saving,
    error,
    onBack,
    onSave,
}: {
    open: boolean;
    sectionLabel: string;
    changes: FieldChange[];
    savedBy: string;
    onSavedByChange: (value: string) => void;
    saving: boolean;
    error: string | null;
    onBack: () => void;
    onSave: () => void;
}) {
    const nameMissing = !savedBy.trim();

    return (
        <FadeModal
            open={open}
            title={`Review ${sectionLabel} changes`}
            onClose={onBack}
            closeDisabled={saving}
            sheet
            footer={
                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    <Button type="button" variant="secondary" onClick={onBack} disabled={saving}>
                        Back to editing
                    </Button>
                    <Button type="button" onClick={onSave} disabled={saving || nameMissing || changes.length === 0}>
                        {saving ? "Saving..." : "Save and publish"}
                    </Button>
                </div>
            }
        >
            <p className="text-base leading-relaxed text-ink/80">
                Guests see this as soon as you save. {changes.length} {changes.length === 1 ? "change" : "changes"} to {sectionLabel}.
            </p>
            <ul className="mt-4 divide-y divide-taupe/15 border-y border-taupe/15">
                {changes.map((change, index) => (
                    <li key={`${index}-${change.field}`} className="py-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">{change.field}</p>
                        <p className="mt-2 whitespace-pre-line break-words text-base leading-relaxed text-ink/80">
                            <span className="sr-only">Before: </span>
                            <s>{change.before}</s>
                        </p>
                        <p className="mt-1 whitespace-pre-line break-words text-base font-medium leading-relaxed text-ink">
                            <span className="sr-only">After: </span>
                            {change.after}
                        </p>
                    </li>
                ))}
            </ul>
            <div className="mt-6">
                <label
                    htmlFor="content-saved-by"
                    className="text-xs font-medium uppercase tracking-[0.16em] text-taupe"
                >
                    Your name
                </label>
                <input
                    id="content-saved-by"
                    maxLength={40}
                    autoComplete="name"
                    value={savedBy}
                    onChange={(event) => onSavedByChange(event.target.value)}
                    className={`mt-2 block ${controlHeightClass} w-full rounded-xs border border-taupe/20 bg-cream/30 px-3 ${controlPadYClass} text-base text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
                />
                <p className="mt-2 text-sm text-ink/80">Shown to other admins as who last edited this section.</p>
            </div>
            {error ? (
                <AdminInlineStatus variant="error" className="mt-4">
                    {error} Your edits are kept, so you can try again.
                </AdminInlineStatus>
            ) : null}
        </FadeModal>
    );
}
