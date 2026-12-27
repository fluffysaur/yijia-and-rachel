import { ChevronLeft, ChevronRight, History } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { AdminInlineStatus } from "../AdminInlineStatus";
import { EventEditor } from "./EventEditor";
import { QuestionListEditor } from "./QuestionListEditor";
import { ContactEditor, HeroEditor, StoryEditor } from "./TextSectionEditors";
import { VersionsDialog } from "./VersionsDialog";
import { ReviewChangesDialog } from "./ReviewChangesDialog";
import { contentSections, editedLine, summarySection, type ContentSectionInfo } from "./contentSections";
import {
    adapterFor,
    contentWithSection,
    type ContactDraft,
    type HeroDraft,
    type QuestionsDraft,
    type SectionDraft,
    type StoryDraft,
} from "../../../lib/contentDrafts";
import { isMapLinkStale, type EventDraft, type FieldChange } from "../../../lib/eventForm";
import { useMediaQuery } from "../../../lib/useMediaQuery";
import { loadAdminContent, saveSection, SaveConflictError, sectionNames } from "../../../lib/siteContentAdmin";
import type { SiteSectionMeta } from "../../../types/wedding";
import type { SiteContentResult } from "../../../lib/siteContent";
import { iconControlClass } from "../controlStyles";
import { useLeaveGuard } from "../LeaveGuard";

/** Remembered between visits so the name field in the review step is already filled in. */
export const adminNameStorageKey = "wedding-admin-editor-name";

const isEventKey = (key: string): key is "ceremony" | "dinner" => key === "ceremony" || key === "dinner";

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
    const [storedDraft, setDraft] = useState<SectionDraft | null>(null);
    const [versionsOpen, setVersionsOpen] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const [keptLinkFor, setKeptLinkFor] = useState<string | null>(null);
    const [reviewOpen, setReviewOpen] = useState(false);
    const [savedBy, setSavedBy] = useState(readStoredName);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [savedNote, setSavedNote] = useState<string | null>(null);
    const [conflict, setConflict] = useState<Conflict | null>(null);
    const [pendingLeave, setPendingLeave] = useState<ContentSectionInfo["key"] | "list" | null>(null);
    // Leaving the tab altogether (another dashboard tab, or the wedding site): what to do once confirmed.
    const [pendingExit, setPendingExit] = useState<(() => void) | null>(null);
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
    const activeKey = openKey ?? (isWide ? "hero" : null);
    const adapter = activeKey ? adapterFor(activeKey) : null;
    const original = useMemo(() => (result && activeKey ? adapterFor(activeKey).draftFromContent(result.content) : null), [result, activeKey]);

    // The draft belongs to one section. Reset it whenever another one opens or fresh content arrives.
    const baselineKey = `${activeKey}:${activeKey ? result?.meta[activeKey]?.updatedAt : ""}`;
    const [draftKey, setDraftKey] = useState<string | null>(null);
    // Until the reset below lands, the draft in state may belong to the section that was open before.
    const draft = draftKey === baselineKey ? storedDraft : original;
    if (original && draftKey !== baselineKey) {
        setDraftKey(baselineKey);
        setDraft(original);
        setShowErrors(false);
        setKeptLinkFor(null);
    }

    const errors = useMemo(() => (draft && adapter ? adapter.validate(draft) : {}), [draft, adapter]);
    const changes = useMemo(() => (draft && original && adapter ? adapter.diff(original, draft) : []), [draft, original, adapter]);
    const dirty = changes.length > 0;
    const eventDraft = activeKey && isEventKey(activeKey) ? (draft as EventDraft | null) : null;
    const venueKey = eventDraft ? `${eventDraft.venueName.trim()}|${eventDraft.address.trim()}` : "";
    const staleLinkWarning = Boolean(eventDraft && original && isMapLinkStale(original as EventDraft, eventDraft) && keptLinkFor !== venueKey);

    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    const askBeforeExit = useCallback((proceed: () => void) => setPendingExit(() => proceed), []);
    useLeaveGuard(dirty, askBeforeExit);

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

    const replaceDraft = (next: SectionDraft) => {
        setDraft(next);
        setSavedNote(null);
    };

    const sectionMeta: SiteSectionMeta | undefined = activeKey ? result?.meta[activeKey] : undefined;

    const loadVersion = (value: unknown) => {
        if (!adapter || !result) return;
        const loadedDraft = adapter.draftFromValue(value, result.content);
        if (!loadedDraft) return;
        setDraft(loadedDraft);
        setShowErrors(false);
        setSavedNote(null);
        setConflict(null);
        setVersionsOpen(false);
    };

    const startReview = () => {
        setShowErrors(true);
        if (Object.keys(errors).length > 0 || staleLinkWarning) return;
        setSaveError(null);
        setReviewOpen(true);
    };

    const save = async () => {
        if (!draft || !activeKey || !adapter || !sectionMeta || !result || saving) return;
        setSaving(true);
        setSaveError(null);
        try {
            localStorage.setItem(adminNameStorageKey, savedBy.trim());
        } catch {
            // The name is a convenience; a blocked localStorage must not block the save.
        }
        try {
            const saved = await saveSection({
                key: activeKey,
                value: adapter.toValue(draft),
                updatedAt: sectionMeta.updatedAt,
                savedBy,
            });
            setLiveResult({
                content: contentWithSection(result.content, activeKey, saved.value),
                meta: { ...result.meta, [activeKey]: { updatedAt: saved.updatedAt, updatedBy: saved.updatedBy } },
            });
            setReviewOpen(false);
            setSavedNote(`${sectionNames[activeKey]} saved. Guests can see it now.`);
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
        if (!conflict || !result || !activeKey) return;
        const { latest } = conflict;
        setLiveResult({
            content: contentWithSection(result.content, activeKey, latest.value),
            meta: { ...result.meta, [activeKey]: { updatedAt: latest.updatedAt, updatedBy: latest.updatedBy } },
        });
        setSavedNote(null);
        setConflict({ ...conflict, loaded: true });
    };

    const keepEditing = () => {
        setPendingLeave(null);
        setPendingExit(null);
    };

    const discardAndLeave = () => {
        if (pendingExit) {
            setPendingExit(null);
            pendingExit();
            return;
        }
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
                                    {editedLine(result.meta[section.key])}
                                </span>
                            </span>
                            <ChevronRight aria-hidden="true" size={20} className="shrink-0 text-taupe md:hidden" />
                        </>
                    );
                    return (
                        <li key={section.key} className="border-b border-taupe/15 last:border-b-0">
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
                        </li>
                    );
                })}
            </ol>
        </nav>
    );

    const editor =
        activeKey && draft && original && activeInfo ? (
            <div>
                <div className="mb-6 flex items-center gap-2">
                    {!isWide ? (
                        <Button type="button" variant="ghost" aria-label="Back to sections" className={`${iconControlClass} px-0!`} onClick={() => requestLeave("list")}>
                            <ChevronLeft size={20} />
                        </Button>
                    ) : null}
                    <h2 ref={editorHeadingRef} tabIndex={-1} className="min-w-0 flex-1 font-display text-3xl text-ink focus:outline-none md:text-4xl">
                        {activeInfo.label}
                    </h2>
                    <Button type="button" variant="secondary" onClick={() => setVersionsOpen(true)}>
                        <History size={16} aria-hidden="true" />
                        Versions
                    </Button>
                </div>
                {conflict ? (
                    <div role="alert" className="mb-6 rounded-xs border border-rose/30 bg-rose/10 p-4">
                        <p className="text-base font-medium text-rose-text">
                            {conflict.loaded ? "The latest version is loaded. Reapply your edits below if you still want them." : conflict.message}
                        </p>
                        <p className="mt-3 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Your edits, to reapply</p>
                        <ul className="mt-2 space-y-1 text-sm text-ink">
                            {conflict.mine.map((change, index) => (
                                <li key={`${index}-${change.field}`}>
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
                {isEventKey(activeKey) ? (
                    <EventEditor
                        id={activeKey}
                        draft={draft as EventDraft}
                        errors={showErrors ? errors : {}}
                        onChange={changeDraft}
                        staleLinkWarning={staleLinkWarning}
                        onKeepLink={() => setKeptLinkFor(venueKey)}
                        onClearLink={() => changeDraft({ mapLink: "" })}
                    />
                ) : activeKey === "hero" ? (
                    <HeroEditor draft={draft as HeroDraft} errors={showErrors ? errors : {}} onChange={replaceDraft} />
                ) : activeKey === "story" ? (
                    <StoryEditor draft={draft as StoryDraft} errors={showErrors ? errors : {}} onChange={replaceDraft} />
                ) : activeKey === "contact" ? (
                    <ContactEditor draft={draft as ContactDraft} errors={showErrors ? errors : {}} onChange={replaceDraft} />
                ) : (
                    <QuestionListEditor
                        key={activeKey}
                        draft={draft as QuestionsDraft}
                        errors={showErrors ? errors : {}}
                        noun={activeKey === "faq" ? "question" : "entry"}
                        onChange={replaceDraft}
                    />
                )}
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

            {activeKey && activeInfo ? (
                <VersionsDialog
                    open={versionsOpen}
                    sectionKey={activeKey}
                    sectionLabel={activeInfo.label}
                    describe={(value) => (result ? summarySection(activeKey, contentWithSection(result.content, activeKey, value)) : "")}
                    dirty={dirty}
                    onClose={() => setVersionsOpen(false)}
                    onLoad={loadVersion}
                />
            ) : null}

            <FadeModal open={pendingLeave !== null || pendingExit !== null} title="Unsaved changes" onClose={keepEditing}>
                <p className="text-base leading-relaxed text-ink/80">
                    You have unsaved changes to {activeInfo?.label}. Leaving now discards them.
                </p>
                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    <Button type="button" variant="secondary" onClick={discardAndLeave}>
                        Discard changes
                    </Button>
                    <Button type="button" onClick={keepEditing}>
                        Keep editing
                    </Button>
                </div>
            </FadeModal>
        </div>
    );
}
