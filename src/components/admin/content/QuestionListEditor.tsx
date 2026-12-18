import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import { useState } from "react";
import { clsx } from "clsx";
import { Button } from "../../Button";
import { Field, inputClass } from "./ContentField";
import { newQuestionId, type DraftErrors, type QuestionsDraft } from "../../../lib/contentDrafts";
import { iconControlClass } from "../controlStyles";

/** FAQ and Q&A: items fold open for in-place edit. Everything stays unsaved until the review step. */
export function QuestionListEditor({
    draft,
    errors,
    noun,
    onChange,
}: {
    draft: QuestionsDraft;
    errors: DraftErrors;
    /** "question" for the FAQ, "entry" for Q&A. */
    noun: "question" | "entry";
    onChange: (draft: QuestionsDraft) => void;
}) {
    const [openIds, setOpenIds] = useState<Set<string>>(new Set());
    const { items } = draft;

    const toggle = (id: string) =>
        setOpenIds((current) => {
            const next = new Set(current);
            if (!next.delete(id)) next.add(id);
            return next;
        });

    const update = (id: string, patch: { question?: string; answer?: string }) =>
        onChange({ items: items.map((item) => (item.id === id ? { ...item, ...patch } : item)) });

    const move = (index: number, by: -1 | 1) => {
        const next = [...items];
        [next[index], next[index + by]] = [next[index + by], next[index]];
        onChange({ items: next });
    };

    const add = () => {
        const id = newQuestionId();
        onChange({ items: [...items, { id, question: "", answer: "" }] });
        setOpenIds((current) => new Set(current).add(id));
    };

    const remove = (id: string) => onChange({ items: items.filter((item) => item.id !== id) });

    return (
        <div>
            {items.length === 0 ? (
                <p className="rounded-xs border border-taupe/15 bg-cream/30 p-4 text-base text-ink/80">
                    No {noun === "question" ? "questions" : "entries"} yet. Guests won&apos;t see this section until you add one.
                </p>
            ) : (
                <ol className="divide-y divide-taupe/15 border border-taupe/15">
                    {items.map((item, index) => {
                        const open = openIds.has(item.id);
                        const bodyId = `item-body-${item.id}`;
                        const title = item.question.trim() || `New ${noun}`;
                        return (
                            <li key={item.id}>
                                <div className="flex items-center gap-1 pr-1">
                                    <button
                                        type="button"
                                        aria-expanded={open}
                                        aria-controls={bodyId}
                                        onClick={() => toggle(item.id)}
                                        className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors duration-300 hover:bg-cream/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                                    >
                                        <span aria-hidden="true" className="w-6 shrink-0 font-display text-xl text-rose-text">
                                            {index + 1}
                                        </span>
                                        <span className="min-w-0 flex-1 truncate text-base font-semibold text-ink">{title}</span>
                                        <ChevronDown aria-hidden="true" size={20} className={clsx("shrink-0 text-taupe transition-transform", open && "rotate-180")} />
                                    </button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        aria-label={`Move ${title} up`}
                                        className={`${iconControlClass} shrink-0 px-0!`}
                                        disabled={index === 0}
                                        onClick={() => move(index, -1)}
                                    >
                                        <ArrowUp size={20} aria-hidden="true" />
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        aria-label={`Move ${title} down`}
                                        className={`${iconControlClass} shrink-0 px-0!`}
                                        disabled={index === items.length - 1}
                                        onClick={() => move(index, 1)}
                                    >
                                        <ArrowDown size={20} aria-hidden="true" />
                                    </Button>
                                </div>
                                {open ? (
                                    <div id={bodyId} className="space-y-6 border-t border-taupe/15 bg-cream/20 p-4">
                                        <Field label={noun === "question" ? "Question" : "Prompt"} error={errors[item.id]}>
                                            {(props) => (
                                                <input {...props} className={inputClass} value={item.question} onChange={(event) => update(item.id, { question: event.target.value })} />
                                            )}
                                        </Field>
                                        <Field label="Answer">
                                            {(props) => (
                                                <textarea {...props} rows={4} className={inputClass} value={item.answer} onChange={(event) => update(item.id, { answer: event.target.value })} />
                                            )}
                                        </Field>
                                        <Button type="button" variant="secondary" aria-label={`Delete ${title}`} onClick={() => remove(item.id)}>
                                            Delete {noun === "question" ? "question" : "entry"}
                                        </Button>
                                    </div>
                                ) : errors[item.id] ? (
                                    <p role="alert" className="px-4 pb-3 text-sm font-medium text-rose-text">
                                        {errors[item.id]}
                                    </p>
                                ) : null}
                            </li>
                        );
                    })}
                </ol>
            )}
            <Button type="button" variant="secondary" className="mt-4" onClick={add}>
                Add {noun === "question" ? "question" : "entry"}
            </Button>
        </div>
    );
}
