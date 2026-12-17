import {
    diffEventDrafts,
    draftFromEvent,
    validateEventDraft,
    valueFromDraft,
    type EventDraft,
    type FieldChange,
} from "./eventForm";
import { applySection } from "./siteContent";
import type { QuestionItem, SiteContent, SiteSectionKey } from "../types/wedding";

export type HeroDraft = { headline: string; body: string };
export type StoryDraft = { title: string; text: string };
export type ContactDraft = { title: string; body: string };
export type QuestionDraftItem = { id: string; question: string; answer: string };
export type QuestionsDraft = { items: QuestionDraftItem[] };
export type SectionDraft = EventDraft | HeroDraft | StoryDraft | ContactDraft | QuestionsDraft;
export type DraftErrors = Record<string, string>;

export type SectionAdapter = {
    /** The editor's starting point from the live content, or null when the guest-facing section is absent. */
    draftFromContent: (content: SiteContent) => SectionDraft | null;
    /** An older (or other) saved value, turned into editor state: how "Load" fills the editor. */
    draftFromValue: (value: unknown, content: SiteContent) => SectionDraft | null;
    diff: (before: SectionDraft, after: SectionDraft) => FieldChange[];
    validate: (draft: SectionDraft) => DraftErrors;
    toValue: (draft: SectionDraft) => unknown;
};

/** A blank line starts a new paragraph; extra blank lines collapse and empty paragraphs are dropped. */
export function splitParagraphs(text: string): string[] {
    return text
        .split(/\n\s*\n/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean);
}

let newItemCounter = 0;
export const newQuestionId = () => `n${++newItemCounter}`;

const asRecord = (value: unknown): Record<string, unknown> =>
    value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const str = (value: unknown) => (typeof value === "string" ? value : "");

const show = (value: string) => value.trim() || "Empty";

function textDiff(pairs: [string, string, string][]): FieldChange[] {
    return pairs
        .filter(([, before, after]) => before.trim() !== after.trim())
        .map(([field, before, after]) => ({ field, before: show(before), after: show(after) }));
}

const heroAdapter: SectionAdapter = {
    draftFromContent: (content) => ({ headline: content.hero.headline, body: content.hero.body }),
    draftFromValue: (value) => ({ headline: str(asRecord(value).headline), body: str(asRecord(value).body) }),
    diff: (before, after) => {
        const [b, a] = [before as HeroDraft, after as HeroDraft];
        return textDiff([
            ["Headline", b.headline, a.headline],
            ["Line under it", b.body, a.body],
        ]);
    },
    validate: (draft): DraftErrors => ((draft as HeroDraft).headline.trim() ? {} : { headline: "Add a headline." }),
    toValue: (draft) => ({ headline: (draft as HeroDraft).headline.trim(), body: (draft as HeroDraft).body.trim() }),
};

const storyDraft = (title: string, paragraphs: string[]): StoryDraft => ({ title, text: paragraphs.join("\n\n") });

const storyAdapter: SectionAdapter = {
    draftFromContent: (content) => storyDraft(content.story.title, content.story.paragraphs),
    draftFromValue: (value) => {
        const record = asRecord(value);
        const paragraphs = Array.isArray(record.paragraphs) ? record.paragraphs.filter((item): item is string => typeof item === "string") : [];
        return storyDraft(str(record.title), paragraphs);
    },
    diff: (before, after) => {
        const [b, a] = [before as StoryDraft, after as StoryDraft];
        const changes = textDiff([["Title", b.title, a.title]]);
        const [bp, ap] = [splitParagraphs(b.text), splitParagraphs(a.text)];
        for (let index = 0; index < Math.max(bp.length, ap.length); index += 1) {
            if (bp[index] === ap[index]) continue;
            changes.push({
                field: `Paragraph ${index + 1}`,
                before: bp[index] ?? "Empty",
                after: ap[index] ?? "Removed",
            });
        }
        return changes;
    },
    validate: (draft): DraftErrors => ((draft as StoryDraft).title.trim() ? {} : { title: "Add a title." }),
    toValue: (draft) => ({ title: (draft as StoryDraft).title.trim(), paragraphs: splitParagraphs((draft as StoryDraft).text) }),
};

const contactAdapter: SectionAdapter = {
    draftFromContent: (content) => ({ title: content.contact.title, body: content.contact.body }),
    draftFromValue: (value) => ({ title: str(asRecord(value).title), body: str(asRecord(value).body) }),
    diff: (before, after) => {
        const [b, a] = [before as ContactDraft, after as ContactDraft];
        return textDiff([
            ["Title", b.title, a.title],
            ["Body", b.body, a.body],
        ]);
    },
    validate: (draft): DraftErrors => ((draft as ContactDraft).title.trim() ? {} : { title: "Add a title." }),
    toValue: (draft) => ({ title: (draft as ContactDraft).title.trim(), body: (draft as ContactDraft).body.trim() }),
};

const questionsFrom = (items: QuestionItem[]): QuestionsDraft => ({
    items: items.map((item, index) => ({ id: `o${index}`, question: item.question, answer: item.answer })),
});

function questionsAdapter(noun: string): SectionAdapter {
    const cap = noun[0].toUpperCase() + noun.slice(1);
    const key = noun === "question" ? "faq" : "qa";
    return {
        draftFromContent: (content) => questionsFrom(content[key]),
        draftFromValue: (value) => {
            const items = asRecord(value).items;
            return questionsFrom(
                Array.isArray(items)
                    ? items.map((item) => ({ question: str(asRecord(item).question), answer: str(asRecord(item).answer) }))
                    : [],
            );
        },
        diff: (beforeDraft, afterDraft) => {
            const before = (beforeDraft as QuestionsDraft).items;
            const after = (afterDraft as QuestionsDraft).items;
            const changes: FieldChange[] = [];
            const beforeById = new Map(before.map((item) => [item.id, item]));
            const afterIds = new Set(after.map((item) => item.id));

            for (const item of before) {
                if (!afterIds.has(item.id)) changes.push({ field: `Removed ${noun}`, before: item.question.trim() || "Empty", after: "Removed" });
            }
            const survivors = before.filter((item) => afterIds.has(item.id)).map((item) => item.id);
            const keptOrder = after.filter((item) => beforeById.has(item.id)).map((item) => item.id);
            if (survivors.join() !== keptOrder.join()) {
                const list = (ids: string[]) => ids.map((id, index) => `${index + 1}. ${beforeById.get(id)?.question.trim() || "Empty"}`).join("\n");
                changes.push({ field: "Order", before: list(survivors), after: list(keptOrder) });
            }
            after.forEach((item, index) => {
                const old = beforeById.get(item.id);
                if (!old) {
                    changes.push({ field: `New ${noun} ${index + 1}`, before: "Empty", after: `${item.question.trim() || "Empty"}\n${item.answer.trim() || "Empty"}` });
                    return;
                }
                changes.push(
                    ...textDiff([
                        [`${cap} ${index + 1}`, old.question, item.question],
                        [`Answer ${index + 1}`, old.answer, item.answer],
                    ]),
                );
            });
            return changes;
        },
        validate: (draft) => {
            const errors: DraftErrors = {};
            for (const item of (draft as QuestionsDraft).items) {
                if (!item.question.trim() || !item.answer.trim()) errors[item.id] = `Add a ${noun} and an answer, or delete this one.`;
            }
            return errors;
        },
        toValue: (draft) => ({
            items: (draft as QuestionsDraft).items.map((item) => ({ question: item.question.trim(), answer: item.answer.trim() })),
        }),
    };
}

function eventAdapter(id: "ceremony" | "dinner"): SectionAdapter {
    return {
        draftFromContent: (content) => (content[id] ? draftFromEvent(content[id]) : null),
        draftFromValue: (value, content) => {
            const base = content[id];
            return draftFromEvent({ ...(base as object), ...asRecord(value), id } as NonNullable<typeof base>);
        },
        diff: (before, after) => diffEventDrafts(before as EventDraft, after as EventDraft, id),
        validate: (draft) => validateEventDraft(draft as EventDraft) as DraftErrors,
        toValue: (draft) => valueFromDraft(draft as EventDraft, id),
    };
}

const adapters: Record<SiteSectionKey, SectionAdapter> = {
    hero: heroAdapter,
    story: storyAdapter,
    ceremony: eventAdapter("ceremony"),
    dinner: eventAdapter("dinner"),
    faq: questionsAdapter("question"),
    qa: questionsAdapter("entry"),
    contact: contactAdapter,
};

export const adapterFor = (key: SiteSectionKey): SectionAdapter => adapters[key];

/** The content with one section replaced by a saved value (used after a save and when loading the latest). */
export function contentWithSection(content: SiteContent, key: SiteSectionKey, value: unknown): SiteContent {
    return applySection(content, key, value);
}
