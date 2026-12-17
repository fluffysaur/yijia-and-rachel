import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { AdminInlineStatus } from "../AdminInlineStatus";
import { EventEditor } from "./EventEditor";
import { ReviewChangesDialog } from "./ReviewChangesDialog";
import { contentSections, editedLine, summarySection, type ContentSectionInfo } from "./contentSections";
import {
    diffEventDrafts,
    draftFromEvent,
    validateEventDraft,
    valueFromDraft,
    isMapLinkStale,
    type EventDraft,
    type EventDraftErrors,
    type FieldChange,
} from "../../../lib/eventForm";
import { useMediaQuery } from "../../../lib/useMediaQuery";
import { loadAdminContent, saveSection, SaveConflictError } from "../../../lib/siteContentAdmin";
import type { SiteSectionMeta } from "../../../types/wedding";
import type { SiteContentResult } from "../../../lib/siteContent";

/** Remembered between visits so the name field in the review step is already filled in. */
export const adminNameStorageKey = "wedding-admin-editor-name";

type EventKey = "ceremony" | "dinner";
const isEventKey = (key: string): key is EventKey => key === "ceremony" || key === "dinner";

type Conflict = {
    message: string;
    mine: FieldChange[];
    latest: { value: unknown; updatedAt: string; updatedBy: string | null };
    loaded: boolean;
};

function readStoredName() {
    try {
        return localStorage.getItem(adminNameStorageKey) ?? "";
    } catch {
        return "";
    }
}

export function AdminContentTab() {
    const isWide = useMediaQuery("(min-width: 768px)");
    const [attempt, setAttempt] = useState(0);
    const [data, setData] = useState<{ attempt: number; result: SiteContentResult | null } | null>(null);
    const [openKey, setOpenKey] = useState<ContentSectionInfo["key"] | null>(null);
    const [draft, setDraft] = useState<EventDraft | null>(null);
    const [showErrors, setShowErrors] = useState(false);
    const [keptLinkFor, setKeptLinkFor] = useState<string | null>(null);
    const [reviewOpen, setReviewOpen] = useState(false);
    const [savedBy, setSavedBy] = useState(readStoredName);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [savedNote, setSavedNote] = useState<string | null>(null);
    const [conflict, setConflict] = useState<Conflict | null>(null);
    const [pendingLeave, setPendingLeave] = useState<ContentSectionInfo["key"] | "list" | null>(null);
    const [liveResult, setLiveResult] = useState<SiteContentResult | null>(null);
    const editorHeadingRef = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        const controller = new AbortController();
        loadAdminContent(controller.signal).then(
            (result) => setData({ attempt, result }),
            () => {
                if (!controller.signal.aborted) setData({ attempt, result: null });
            },
        );
        return () => controller.abort();
    }, [attempt]);

    const loaded = data?.attempt === attempt ? data.result : undefined;
    const result = liveResult ?? loaded ?? null;
    const status = liveResult || loaded ? "ready" : loaded === null ? "error" : "loading";

    // The section being edited: a phone shows the list until one is opened; from 768px up the first section is open.
    const activeKey = openKey ?? (isWide ? "ceremony" : null);
    const eventKey = activeKey && isEventKey(activeKey) ? activeKey : null;
    const original = useMemo(() => {
        const event = result && eventKey ? result.content[eventKey] : null;
        return event ? draftFromEvent(event) : null;
    }, [result, eventKey]);

    // The draft belongs to one section. Reset it whenever another one opens or fresh content arrives.
    const baselineKey = `${eventKey}:${eventKey ? result?.meta[eventKey]?.updatedAt : ""}`;
    const [draftKey, setDraftKey] = useState<string | null>(null);
    if (original && draftKey !== baselineKey) {
        setDraftKey(baselineKey);
        setDraft(original);
        setShowErrors(false);
        setKeptLinkFor(null);
    }

    const errors: EventDraftErrors = useMemo(() => (draft ? validateEventDraft(draft) : {}), [draft]);
    const changes = useMemo(
        () => (draft && original && eventKey ? diffEventDrafts(original, draft, eventKey) : []),
        [draft, original, eventKey],
    );
    const dirty = changes.length > 0;
    const venueKey = draft ? `${draft.venueName.trim()}|${draft.address.trim()}` : "";
    const staleLinkWarning = Boolean(draft && original && isMapLinkStale(original, draft) && keptLinkFor !== venueKey);

    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    const openSection = useCallback((key: ContentSectionInfo["key"] | null) => {
        setOpenKey(key);
        setSavedNote(null);
        setSaveError(null);
        setConflict(null);
        setReviewOpen(false);
        setDraftKey(null);
    }, []);

    const requestLeave = (target: ContentSectionInfo["key"] | "list") => {
        if (target === activeKey) return;
        if (dirty) setPendingLeave(target);
        else openSection(target === "list" ? null : target);
    };

    const changeDraft = (patch: Partial<EventDraft>) => {
        setDraft((current) => (current ? { ...current, ...patch } : current));
        setSavedNote(null);
    };

    const sectionMeta: SiteSectionMeta | undefined = eventKey ? result?.meta[eventKey] : undefined;

    const startReview = () => {
        setShowErrors(true);
        if (Object.keys(errors).length > 0 || staleLinkWarning) return;
        setSaveError(null);
        setReviewOpen(true);
    };

    const save = async () => {
        if (!draft || !eventKey || !sectionMeta || !result || saving) return;
        setSaving(true);
        setSaveError(null);
        try {
            localStorage.setItem(adminNameStorageKey, savedBy.trim());
        } catch {
            // The name is a convenience; a blocked localStorage must not block the save.
        }
        try {
            const saved = await saveSection({
                key: eventKey,
                value: valueFromDraft(draft, eventKey),
                updatedAt: sectionMeta.updatedAt,
                savedBy,
            });
            const event = { ...result.content[eventKey]!, ...(saved.value as object), id: eventKey };
            setLiveResult({
                content: { ...result.content, [eventKey]: event },
                meta: { ...result.meta, [eventKey]: { updatedAt: saved.updatedAt, updatedBy: saved.updatedBy } },
            });
            setReviewOpen(false);
            setSavedNote(`${eventKey === "dinner" ? "Dinner" : "Ceremony"} saved. Guests can see it now.`);
        } catch (error) {
            if (error instanceof SaveConflictError) {
                setReviewOpen(false);
                setConflict({ message: error.message, mine: changes, latest: error.current, loaded: false });
            } else {
                setSaveError(error instanceof Error ? error.message : "The save failed.");
            }
        } finally {
            setSaving(false);
        }
    };

    const loadLatest = () => {
        if (!conflict || !result || !eventKey) return;
        const { latest } = conflict;
        const event = { ...result.content[eventKey]!, ...(latest.value as object), id: eventKey };
        setLiveResult({
            content: { ...result.content, [eventKey]: event },
            meta: { ...result.meta, [eventKey]: { updatedAt: latest.updatedAt, updatedBy: latest.updatedBy } },
        });
        setSavedNote(null);
        setConflict({ ...conflict, loaded: true });
    };

    const discardAndLeave = () => {
        const target = pendingLeave;
        setPendingLeave(null);
        if (target) openSection(target === "list" ? null : target);
    };

    useEffect(() => {
        if (activeKey && !isWide) editorHeadingRef.current?.focus();
    }, [activeKey, isWide]);

    if (status === "loading") {
        return (
            <p role="status" className="mt-8 text-base text-ink/80">
                Loading the site content...
            </p>
        );
    }

    if (status === "error" || !result) {
        return (
            <div role="alert" className="mt-8 rounded-xs border border-rose/30 bg-rose/10 p-6">
                <p className="font-display text-2xl text-ink">Couldn&apos;t load the site content</p>
                <p className="mt-2 text-base text-ink/80">Nothing has changed. Check your connection and try again.</p>
                <Button type="button" className="mt-4" onClick={() => setAttempt((value) => value + 1)}>
                    Try again
                </Button>
            </div>
        );
    }

    const sections = contentSections.filter((section) => section.key !== "dinner" || result.content.dinner);
    const activeInfo = contentSections.find((section) => section.key === activeKey);

    const list = (
        <nav aria-label="Site content sections">
            <ol className="border-y border-taupe/15 md:border-y-0">
                {sections.map((section) => {
                    const selected = isWide && section.key === activeKey;
                    const body = (
                        <>
                            <span aria-hidden="true" className="w-10 shrink-0 font-display text-2xl text-rose-text">
                                {section.numeral}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-2 text-base font-semibold text-ink">
                                    {section.label}
                                    {section.key === "dinner" ? (
                                        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-sage-text">
                                            Dinner guests only
                                        </span>
                                    ) : null}
                                </span>
                                <span className="block truncate text-sm text-ink/80">{summarySection(section.key, result.content)}</span>
                                <span className="block text-sm text-ink/75">
                                    {section.editable ? editedLine(result.meta[section.key]) : "Editing arrives soon"}
                                </span>
                            </span>
                            {section.editable ? <ChevronRight aria-hidden="true" size={20} className="shrink-0 text-taupe md:hidden" /> : null}
                        </>
                    );
                    return (
                        <li key={section.key} className="border-b border-taupe/15 last:border-b-0">
                            {section.editable ? (
                                <button
                                    type="button"
                                    aria-current={selected ? "true" : undefined}
                                    onClick={() => requestLeave(section.key)}
                                    className={clsx(
                                        "flex min-h-11 w-full cursor-pointer items-center gap-2 px-4 py-4 text-left transition-colors duration-300 hover:bg-cream/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                                        selected && "bg-cream/60",
                                    )}
                                >
                                    {body}
                                </button>
                            ) : (
                                <div className="flex min-h-11 items-center gap-2 px-4 py-4 opacity-60">{body}</div>
                            )}
                        </li>
                    );
                })}
            </ol>
        </nav>
    );

    const editor =
        eventKey && draft && original && activeInfo ? (
            <div>
                <div className="mb-6 flex items-center gap-2">
                    {!isWide ? (
                        <Button type="button" variant="ghost" aria-label="Back to sections" className="size-11 px-0!" onClick={() => requestLeave("list")}>
                            <ChevronLeft size={20} />
                        </Button>
                    ) : null}
                    <h2 ref={editorHeadingRef} tabIndex={-1} className="font-display text-3xl text-ink focus:outline-none md:text-4xl">
                        {activeInfo.label}
                    </h2>
                </div>
                {conflict ? (
                    <div role="alert" className="mb-6 rounded-xs border border-rose/30 bg-rose/10 p-4">
                        <p className="text-base font-medium text-rose-text">
                            {conflict.loaded ? "The latest version is loaded. Reapply your edits below if you still want them." : conflict.message}
                        </p>
                        <p className="mt-3 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Your edits, to reapply</p>
                        <ul className="mt-2 space-y-1 text-sm text-ink">
                            {conflict.mine.map((change) => (
                                <li key={change.field}>
                                    <span className="font-semibold">{change.field}:</span> {change.after}
                                </li>
                            ))}
                        </ul>
                        <div className="mt-3 flex flex-wrap gap-3">
                            {conflict.loaded ? null : (
                                <Button type="button" onClick={loadLatest}>
                                    Load latest
                                </Button>
                            )}
                            <Button type="button" variant="secondary" onClick={() => setConflict(null)}>
                                Dismiss
                            </Button>
                        </div>
                    </div>
                ) : null}
                {savedNote ? <AdminInlineStatus variant="success" className="mb-6">{savedNote}</AdminInlineStatus> : null}
                <EventEditor
                    id={eventKey}
                    draft={draft}
                    errors={showErrors ? errors : {}}
                    onChange={changeDraft}
                    staleLinkWarning={staleLinkWarning}
                    onKeepLink={() => setKeptLinkFor(venueKey)}
                    onClearLink={() => changeDraft({ mapLink: "" })}
                />
                <div className="sticky bottom-0 -mx-4 mt-8 flex flex-wrap items-center gap-3 border-t border-taupe/20 bg-cream px-4 py-3 md:mx-0 md:bg-white">
                    <p className={clsx("min-w-0 flex-1 text-sm", dirty ? "font-semibold text-rose-text" : "text-ink/80")}>
                        {dirty ? `${changes.length} ${changes.length === 1 ? "change" : "changes"}` : "No changes yet"}
                    </p>
                    {dirty ? (
                        <Button type="button" variant="secondary" onClick={() => setDraft(original)}>
                            Discard
                        </Button>
                    ) : null}
                    <Button type="button" onClick={startReview} disabled={!dirty}>
                        Review changes
                    </Button>
                </div>
                {showErrors && Object.keys(errors).length > 0 ? (
                    <AdminInlineStatus variant="error" className="mt-4">
                        Fix the highlighted fields to review your changes.
                    </AdminInlineStatus>
                ) : null}
            </div>
        ) : null;

    return (
        <div className="mt-8">
            {isWide ? (
                <div className="grid gap-8 md:grid-cols-[320px_minmax(0,1fr)]">
                    <div className="rounded-xs border border-taupe/15 bg-white/95 shadow-xs">{list}</div>
                    <section className="relative rounded-xs border border-taupe/15 bg-white/95 p-8 shadow-xs before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10">
                        <div className="relative">{editor}</div>
                    </section>
                </div>
            ) : activeKey && editor ? (
                <section
                    aria-label={`Edit ${activeInfo?.label ?? ""}`}
                    className="fixed inset-0 z-40 overflow-y-auto bg-cream px-4 pb-0 pt-6"
                >
                    {editor}
                </section>
            ) : (
                <div className="rounded-xs border border-taupe/15 bg-white/95 shadow-xs">{list}</div>
            )}

            <ReviewChangesDialog
                open={reviewOpen}
                sectionLabel={activeInfo?.label ?? ""}
                changes={changes}
                savedBy={savedBy}
                onSavedByChange={setSavedBy}
                saving={saving}
                error={saveError}
                onBack={() => setReviewOpen(false)}
                onSave={() => void save()}
            />

            <FadeModal open={pendingLeave !== null} title="Unsaved changes" onClose={() => setPendingLeave(null)}>
                <p className="text-base leading-relaxed text-ink/80">
                    You have unsaved changes to {activeInfo?.label}. Leaving now discards them.
                </p>
                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    <Button type="button" variant="secondary" onClick={discardAndLeave}>
                        Discard changes
                    </Button>
                    <Button type="button" onClick={() => setPendingLeave(null)}>
                        Keep editing
                    </Button>
                </div>
            </FadeModal>
        </div>
    );
}
