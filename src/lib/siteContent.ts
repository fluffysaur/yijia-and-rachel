import { demoContent } from "../content/wedding";
import { demoDinnerEvent } from "../data/demo";
import type { EventDetails, QuestionItem, SiteContent, SiteSectionKey, SiteSectionMeta } from "../types/wedding";
import { canSeeDinner, type AccessRole } from "./access";

/** Demo only: set this localStorage key to "true" to make the content load fail (for e2e and screenshots). */
export const demoContentErrorStorageKey = "wedding-demo-content-error";

export type SiteContentResult = {
    content: SiteContent;
    /** Who last saved each section and when, as the API sent it. */
    meta: Partial<Record<SiteSectionKey, SiteSectionMeta>>;
};

export class SiteContentError extends Error {
    constructor(message = "We couldn't load the wedding details.") {
        super(message);
        this.name = "SiteContentError";
    }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    Boolean(value) && typeof value === "object" && !Array.isArray(value);

function text(source: Record<string, unknown>, field: string): string {
    const value = source[field];
    if (typeof value !== "string") throw new SiteContentError();
    return value;
}

function texts(value: unknown): string[] {
    if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) throw new SiteContentError();
    return value as string[];
}

function questions(value: unknown): QuestionItem[] {
    if (!isRecord(value) || !Array.isArray(value.items)) throw new SiteContentError();
    return value.items.map((item: unknown) => {
        if (!isRecord(item)) throw new SiteContentError();
        return { question: text(item, "question"), answer: text(item, "answer") };
    });
}

function event(id: EventDetails["id"], value: unknown): EventDetails {
    if (!isRecord(value)) throw new SiteContentError();
    return {
        id,
        label: text(value, "label"),
        title: text(value, "title"),
        date: text(value, "date"),
        startTime: text(value, "startTime"),
        endTime: text(value, "endTime"),
        venueName: text(value, "venueName"),
        address: text(value, "address"),
        attire: text(value, "attire"),
        description: text(value, "description"),
        mapUrl: text(value, "mapUrl"),
        mapEmbedUrl: text(value, "mapEmbedUrl"),
        ...(id === "dinner" ? { rsvpNote: text(value, "rsvpNote") } : {}),
    };
}

function section(sections: Record<string, unknown>, key: SiteSectionKey): Record<string, unknown> {
    const entry = sections[key];
    if (!isRecord(entry) || !("value" in entry) || typeof entry.updatedAt !== "string") throw new SiteContentError();
    return entry;
}

/**
 * Turns the /api/content payload into the content the site renders. Throws SiteContentError for anything
 * malformed or missing, so a bad payload shows the error screen and never half-renders. `dinner` is optional:
 * the server leaves it out for lunch-only guests.
 */
export function parseSiteContent(payload: unknown): SiteContentResult {
    if (!isRecord(payload) || !isRecord(payload.sections)) throw new SiteContentError();
    const { sections } = payload;

    const read = (key: SiteSectionKey) => section(sections, key).value;
    const hero = read("hero");
    const story = read("story");
    const contact = read("contact");
    if (!isRecord(hero) || !isRecord(story) || !isRecord(contact)) throw new SiteContentError();

    const content: SiteContent = {
        hero: { headline: text(hero, "headline"), body: text(hero, "body") },
        story: { title: text(story, "title"), paragraphs: texts(story.paragraphs) },
        ceremony: event("ceremony", read("ceremony")),
        dinner: sections.dinner === undefined ? null : event("dinner", read("dinner")),
        faq: questions(read("faq")),
        qa: questions(read("qa")),
        contact: {
            title: typeof contact.title === "string" ? contact.title : "",
            body: text(contact, "body"),
        },
    };

    const meta: SiteContentResult["meta"] = {};
    for (const key of Object.keys(sections) as SiteSectionKey[]) {
        const entry = section(sections, key);
        meta[key] = {
            updatedAt: entry.updatedAt as string,
            updatedBy: typeof entry.updatedBy === "string" ? entry.updatedBy : null,
        };
    }
    return { content, meta };
}

/** Loads the site copy for a signed-in session. Rejects on any failure; callers show a retry, never bundled text. */
export async function fetchSiteContent(token: string, signal?: AbortSignal): Promise<SiteContentResult> {
    const response = await fetch("/api/content", { headers: { Authorization: `Bearer ${token}` }, signal });
    if (!response.ok) throw new SiteContentError();
    return parseSiteContent(await response.json().catch(() => null));
}

/** Demo mode keeps edited sections here: { [key]: { value, updatedAt, updatedBy } }. */
export const demoSiteContentStorageKey = "wedding-demo-site-content";

export type StoredSection = { value: unknown; updatedAt: string; updatedBy: string | null };

export function readDemoSections(storage: Storage = localStorage): Partial<Record<SiteSectionKey, StoredSection>> {
    try {
        const parsed: unknown = JSON.parse(storage.getItem(demoSiteContentStorageKey) ?? "{}");
        return isRecord(parsed) ? (parsed as Partial<Record<SiteSectionKey, StoredSection>>) : {};
    } catch {
        return {};
    }
}

/** Lays one saved section value over the content. Malformed values leave that section as it was. */
export function applySection(content: SiteContent, key: SiteSectionKey, value: unknown): SiteContent {
    try {
        switch (key) {
            case "hero": {
                const record = isRecord(value) ? value : {};
                return { ...content, hero: { headline: text(record, "headline"), body: text(record, "body") } };
            }
            case "story": {
                const record = isRecord(value) ? value : {};
                return { ...content, story: { title: text(record, "title"), paragraphs: texts(record.paragraphs) } };
            }
            case "contact": {
                const record = isRecord(value) ? value : {};
                return {
                    ...content,
                    contact: {
                        title: typeof record.title === "string" ? record.title : "",
                        body: text(record, "body"),
                    },
                };
            }
            case "faq":
                return { ...content, faq: questions(value) };
            case "qa":
                return { ...content, qa: questions(value) };
            case "ceremony":
                return isRecord(value) ? { ...content, ceremony: { ...content.ceremony, ...value, id: "ceremony" } as EventDetails } : content;
            case "dinner":
                return isRecord(value) && content.dinner ? { ...content, dinner: { ...content.dinner, ...value, id: "dinner" } as EventDetails } : content;
        }
    } catch {
        return content;
    }
}

/** Demo mode's copy: the bundled text with any admin edits laid over it, and the demo dinner only for dinner-level roles. */
export function buildDemoContent(role: AccessRole | null): SiteContent {
    const stored = readDemoSections();
    let content: SiteContent = { ...demoContent, dinner: canSeeDinner(role) ? demoDinnerEvent : null };
    for (const key of Object.keys(stored) as SiteSectionKey[]) {
        content = applySection(content, key, stored[key]?.value);
    }
    return content;
}

export function isDemoContentFailureForced(storage: Storage = localStorage) {
    return storage.getItem(demoContentErrorStorageKey) === "true";
}
