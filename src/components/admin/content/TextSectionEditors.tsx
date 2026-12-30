import { Field, inputClass } from "./ContentField";
import type { ContactDraft, DraftErrors, HeroDraft, StoryDraft } from "../../../lib/contentDrafts";

export function HeroEditor({ draft, errors, onChange }: { draft: HeroDraft; errors: DraftErrors; onChange: (draft: HeroDraft) => void }) {
    return (
        <div className="space-y-6">
            <Field label="Headline" error={errors.headline}>
                {(props) => <input {...props} className={inputClass} value={draft.headline} onChange={(event) => onChange({ ...draft, headline: event.target.value })} />}
            </Field>
            <Field label="Line under it">
                {(props) => (
                    <textarea {...props} rows={3} className={inputClass} value={draft.body} onChange={(event) => onChange({ ...draft, body: event.target.value })} />
                )}
            </Field>
        </div>
    );
}

export function StoryEditor({ draft, errors, onChange }: { draft: StoryDraft; errors: DraftErrors; onChange: (draft: StoryDraft) => void }) {
    return (
        <div className="space-y-6">
            <Field label="Title" error={errors.title}>
                {(props) => <input {...props} className={inputClass} value={draft.title} onChange={(event) => onChange({ ...draft, title: event.target.value })} />}
            </Field>
            <Field label="Story">
                {(props) => (
                    <textarea {...props} rows={14} className={inputClass} value={draft.text} onChange={(event) => onChange({ ...draft, text: event.target.value })} />
                )}
            </Field>
        </div>
    );
}

export function ContactEditor({ draft, onChange }: { draft: ContactDraft; onChange: (draft: ContactDraft) => void }) {
    return (
        <div className="space-y-6">
            <Field label="Note under Open RSVP">
                {(props) => (
                    <textarea {...props} rows={5} className={inputClass} value={draft.body} onChange={(event) => onChange({ body: event.target.value })} />
                )}
            </Field>
        </div>
    );
}
