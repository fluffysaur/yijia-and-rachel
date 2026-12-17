import { demoContent } from "../content/wedding";
import { demoDinnerEvent } from "../data/demo";
import type { SiteSectionKey, SiteSectionMeta } from "../types/wedding";
import { readAccessSession } from "./access";
import { isDemoMode } from "./supabase";
import {
    buildDemoContent,
    demoSiteContentStorageKey,
    fetchSiteContent,
    readDemoSections,
    SiteContentError,
    type SiteContentResult,
    type StoredSection,
} from "./siteContent";

/** The signed-in admin's content for the Content tab: every section with who saved it and when. */
export async function loadAdminContent(signal?: AbortSignal): Promise<SiteContentResult> {
    if (isDemoMode()) {
        const content = buildDemoContent("admin");
        const meta: SiteContentResult["meta"] = {};
        const stored = readDemoSections();
        for (const key of Object.keys(content) as SiteSectionKey[]) {
            meta[key] = { updatedAt: stored[key]?.updatedAt ?? "2026-01-01T00:00:00.000Z", updatedBy: stored[key]?.updatedBy ?? null };
        }
        return { content, meta };
    }
    const token = readAccessSession()?.token;
    if (!token) throw new SiteContentError("Sign in again to edit the content.");
    return fetchSiteContent(token, signal);
}

/** Demo mode's copy of the history table (newest last). */
export const demoSiteContentHistoryStorageKey = "wedding-demo-site-content-history";

export class SaveConflictError extends Error {
    current: StoredSection;
    constructor(message: string, current: StoredSection) {
        super(message);
        this.name = "SaveConflictError";
        this.current = current;
    }
}

export type SaveInput = {
    key: SiteSectionKey;
    value: unknown;
    /** The section's updatedAt when it was loaded. */
    updatedAt: string;
    savedBy: string;
};

export const sectionNames: Record<SiteSectionKey, string> = {
    hero: "Hero",
    story: "Our story",
    ceremony: "Ceremony",
    dinner: "Dinner",
    faq: "FAQ",
    qa: "Q&A",
    contact: "Contact",
};

const minutesAgoLabel = (iso: string) => {
    const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} days ago`;
};

/** The bundled demo text for a section, as it would be stored. */
function demoSectionValue(key: SiteSectionKey): unknown {
    switch (key) {
        case "ceremony":
            return demoContent.ceremony;
        case "dinner":
            return demoDinnerEvent;
        case "faq":
        case "qa":
            return { items: demoContent[key] };
        default:
            return demoContent[key];
    }
}

/** Saves one section and returns its new updatedAt and updatedBy. Rejects with SaveConflictError when it is stale. */
export async function saveSection(input: SaveInput): Promise<SiteSectionMeta & { value: unknown }> {
    const name = input.savedBy.trim().slice(0, 40);

    if (isDemoMode()) {
        const stored = readDemoSections();
        const liveAt = stored[input.key]?.updatedAt ?? "2026-01-01T00:00:00.000Z";
        if (liveAt !== input.updatedAt) {
            const current = stored[input.key] as StoredSection;
            throw new SaveConflictError(
                `${current.updatedBy || "Another admin"} saved ${sectionNames[input.key]} ${minutesAgoLabel(current.updatedAt)}. Reload to see their version, then reapply your change.`,
                current,
            );
        }
        const before = stored[input.key]?.value ?? demoSectionValue(input.key);
        const section: StoredSection = { value: input.value, updatedAt: new Date().toISOString(), updatedBy: name || null };
        localStorage.setItem(demoSiteContentStorageKey, JSON.stringify({ ...stored, [input.key]: section }));
        const history = JSON.parse(localStorage.getItem(demoSiteContentHistoryStorageKey) ?? "[]") as unknown[];
        history.push({ key: input.key, before, after: input.value, savedBy: name || null, savedAt: section.updatedAt });
        localStorage.setItem(demoSiteContentHistoryStorageKey, JSON.stringify(history));
        return section;
    }

    const token = readAccessSession()?.token;
    if (!token) throw new Error("Sign in again to save.");
    const response = await fetch("/api/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ key: input.key, value: input.value, updatedAt: input.updatedAt, savedBy: name }),
    });
    const payload = (await response.json().catch(() => null)) as {
        error?: string;
        current?: StoredSection;
        section?: StoredSection;
    } | null;
    if (response.status === 409 && payload?.current) throw new SaveConflictError(payload.error ?? "Someone else saved first.", payload.current);
    if (!response.ok || !payload?.section) {
        throw new Error(payload?.error ?? `The save failed (HTTP ${response.status}).`);
    }
    return payload.section;
}

export type SectionVersion = { id: string; value: unknown; savedBy: string | null; savedAt: string };

/** The saved versions of a section, newest first, and its original text when the history reaches back to it. */
export type SectionVersions = { versions: SectionVersion[]; original: unknown | null };

/** Loads the Versions panel's list. Rejects on any failure so the panel can offer a retry. */
export async function loadSectionVersions(key: SiteSectionKey, signal?: AbortSignal): Promise<SectionVersions> {
    if (isDemoMode()) {
        const rows = (JSON.parse(localStorage.getItem(demoSiteContentHistoryStorageKey) ?? "[]") as {
            key: string;
            before: unknown;
            after: unknown;
            savedBy: string | null;
            savedAt: string;
        }[]).filter((row) => row.key === key);
        const newestFirst = [...rows].reverse();
        return {
            versions: newestFirst.map((row, index) => ({
                id: `${key}-${rows.length - index}`,
                value: row.after,
                savedBy: row.savedBy,
                savedAt: row.savedAt,
            })),
            original: rows[0]?.before ?? null,
        };
    }

    const token = readAccessSession()?.token;
    if (!token) throw new Error("Sign in again to see the versions.");
    const response = await fetch(`/api/content?history=${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal,
    });
    const payload = (await response.json().catch(() => null)) as { versions?: unknown; original?: unknown; error?: string } | null;
    if (!response.ok || !Array.isArray(payload?.versions)) throw new Error(payload?.error ?? "Couldn't load the versions.");
    return {
        versions: (payload.versions as { id: number | string; value: unknown; savedBy: string | null; savedAt: string }[]).map((row) => ({
            id: String(row.id),
            value: row.value,
            savedBy: row.savedBy,
            savedAt: row.savedAt,
        })),
        original: payload.original ?? null,
    };
}
