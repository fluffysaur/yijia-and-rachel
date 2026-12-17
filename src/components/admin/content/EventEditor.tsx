import { useId } from "react";
import { Button } from "../../Button";
import {
    formatEventWhen,
    mapEmbedUrl,
    type EventDraft,
    type EventDraftErrors,
} from "../../../lib/eventForm";
import type { EventDetails } from "../../../types/wedding";

const labelClass = "text-xs font-medium uppercase tracking-[0.16em] text-taupe";
const inputClass =
    "mt-2 block min-h-11 w-full rounded-xs border border-taupe/20 bg-cream/30 px-3 py-2 text-base text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-invalid:border-rose";

function Field({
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

export function EventEditor({
    id,
    draft,
    errors,
    onChange,
    staleLinkWarning,
    onKeepLink,
    onClearLink,
}: {
    id: EventDetails["id"];
    draft: EventDraft;
    errors: EventDraftErrors;
    onChange: (patch: Partial<EventDraft>) => void;
    /** Shown while the venue changed but the exact map link did not. */
    staleLinkWarning: boolean;
    onKeepLink: () => void;
    onClearLink: () => void;
}) {
    const when = formatEventWhen(draft);
    const previewSource = draft.venueName.trim() || draft.address.trim() ? mapEmbedUrl(draft.venueName, draft.address) : null;

    return (
        <div className="space-y-6">
            {id === "dinner" ? (
                <p className="inline-flex rounded-xs border border-sage/40 bg-sage/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-sage-text">
                    Dinner guests only
                </p>
            ) : null}

            <Field label="Label" error={errors.label}>
                {(props) => (
                    <input {...props} className={inputClass} value={draft.label} onChange={(event) => onChange({ label: event.target.value })} />
                )}
            </Field>
            <Field label="Title" error={errors.title}>
                {(props) => (
                    <input {...props} className={inputClass} value={draft.title} onChange={(event) => onChange({ title: event.target.value })} />
                )}
            </Field>

            <Field label="Date" error={errors.date}>
                {(props) => (
                    <input
                        {...props}
                        type="date"
                        className={inputClass}
                        value={draft.date}
                        onChange={(event) => onChange({ date: event.target.value })}
                    />
                )}
            </Field>
            <div className="grid grid-cols-2 gap-4">
                <Field label="Starts" error={errors.start}>
                    {(props) => (
                        <input
                            {...props}
                            type="time"
                            className={inputClass}
                            value={draft.start}
                            onChange={(event) => onChange({ start: event.target.value })}
                        />
                    )}
                </Field>
                <Field label="Ends" error={errors.end}>
                    {(props) => (
                        <input
                            {...props}
                            type="time"
                            className={inputClass}
                            value={draft.end}
                            onChange={(event) => onChange({ end: event.target.value })}
                        />
                    )}
                </Field>
            </div>
            <p className="text-sm text-ink/80">
                {when ? (
                    <>
                        Guests read <span className="font-medium text-ink">{when}</span> (Singapore time). The calendar links are made from
                        these.
                    </>
                ) : (
                    "The weekday, date and calendar links are worked out from the date and times (Singapore time)."
                )}
            </p>

            <Field label="Venue" error={errors.venueName}>
                {(props) => (
                    <input
                        {...props}
                        className={inputClass}
                        value={draft.venueName}
                        onChange={(event) => onChange({ venueName: event.target.value })}
                    />
                )}
            </Field>
            <Field label="Address" error={errors.address}>
                {(props) => (
                    <textarea
                        {...props}
                        rows={2}
                        className={inputClass}
                        value={draft.address}
                        onChange={(event) => onChange({ address: event.target.value })}
                    />
                )}
            </Field>

            <div>
                <p className={labelClass}>Map</p>
                <div className="relative mt-2 h-40 border border-taupe/20 bg-cream">
                    {previewSource ? (
                        <iframe
                            title="Map preview"
                            src={previewSource}
                            className="absolute inset-0 size-full border-0"
                            loading="lazy"
                            referrerPolicy="no-referrer-when-downgrade"
                        />
                    ) : null}
                </div>
                <p className="mt-2 text-sm text-ink/80">Made from the venue and address. Wrong spot? Add more of the address.</p>
            </div>

            <div className="border-t border-taupe/15 pt-4">
                {staleLinkWarning ? (
                    <div role="alert" className="mb-4 rounded-xs border border-rose/30 bg-rose/10 p-4">
                        <p className="text-base font-medium text-rose-text">The venue changed, but the exact map link did not.</p>
                        <p className="mt-1 text-sm text-ink/80">It may still point to the old place.</p>
                        <div className="mt-3 flex flex-wrap gap-3">
                            <Button type="button" variant="secondary" onClick={onKeepLink}>
                                Keep link
                            </Button>
                            <Button type="button" onClick={onClearLink}>
                                Clear link
                            </Button>
                        </div>
                    </div>
                ) : null}
                <Field
                    label="Exact Google Maps link (optional)"
                    error={errors.mapLink}
                    hint="The Directions button opens this link. Leave it empty to search by venue and address."
                >
                    {(props) => (
                        <input
                            {...props}
                            type="url"
                            inputMode="url"
                            placeholder="https://maps.app.goo.gl/..."
                            className={inputClass}
                            value={draft.mapLink}
                            onChange={(event) => onChange({ mapLink: event.target.value })}
                        />
                    )}
                </Field>
                {draft.mapLink && !staleLinkWarning ? (
                    <Button type="button" variant="ghost" className="mt-2" onClick={onClearLink}>
                        Clear link
                    </Button>
                ) : null}
            </div>

            <Field label="Attire">
                {(props) => (
                    <input {...props} className={inputClass} value={draft.attire} onChange={(event) => onChange({ attire: event.target.value })} />
                )}
            </Field>
            <Field label="Description">
                {(props) => (
                    <textarea
                        {...props}
                        rows={4}
                        className={inputClass}
                        value={draft.description}
                        onChange={(event) => onChange({ description: event.target.value })}
                    />
                )}
            </Field>
            {id === "dinner" ? (
                <Field label="RSVP note" hint="Shown on the dinner part of the RSVP form.">
                    {(props) => (
                        <textarea
                            {...props}
                            rows={3}
                            className={inputClass}
                            value={draft.rsvpNote}
                            onChange={(event) => onChange({ rsvpNote: event.target.value })}
                        />
                    )}
                </Field>
            ) : null}
        </div>
    );
}

