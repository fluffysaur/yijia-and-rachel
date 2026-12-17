import { demoContent } from "../content/wedding";
import { demoDinnerEvent } from "../data/demo";
import type { SiteSectionKey, SiteSectionMeta } from "../types/wedding";
import { readAccessSession } from "./access";
import { isDemoMode } from "./supabase";
import type { EventValue } from "./eventForm";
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

/** A save the server turned down because someone else saved first. `current` is what is live now. */
/** Demo mode's copy of the history table (newest last). The History panel that reads it arrives in PR 3. */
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
    key: "ceremony" | "dinner";
    value: EventValue;
    /** The section's updatedAt when it was loaded. */
    updatedAt: string;
    savedBy: string;
};

const minutesAgoLabel = (iso: string) => {
    const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} days ago`;
};

/** Saves one section and returns its new updatedAt and updatedBy. Rejects with SaveConflictError when it is stale. */
export async function saveSection(input: SaveInput): Promise<SiteSectionMeta & { value: unknown }> {
    const name = input.savedBy.trim().slice(0, 40);

    if (isDemoMode()) {
        const stored = readDemoSections();
        const liveAt = stored[input.key]?.updatedAt ?? "2026-01-01T00:00:00.000Z";
        if (liveAt !== input.updatedAt) {
            const current = stored[input.key] as StoredSection;
            throw new SaveConflictError(
                `${current.updatedBy || "Another admin"} saved ${input.key === "dinner" ? "Dinner" : "Ceremony"} ${minutesAgoLabel(current.updatedAt)}. Reload to see their version, then reapply your change.`,
                current,
            );
        }
        const before = stored[input.key]?.value ?? (input.key === "dinner" ? demoDinnerEvent : demoContent.ceremony);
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
