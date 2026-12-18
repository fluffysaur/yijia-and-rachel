import { MessageSquareText, Pencil, RotateCcw, Save } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useSiteContent } from "../../content/ContentContext";
import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { InviteMessagePreview } from "../InviteMessagePreview";
import { InviteTemplateEditor } from "../InviteTemplateEditor";
import { getTemplatePlaceholders } from "../../../lib/invitePlaceholders";
import { exampleRsvpDeadline, getExampleInvite } from "../../../lib/inviteExample";
import { buildInviteSegments, defaultInviteMessageTemplates } from "../../../lib/inviteMessage";
import { getInviteMessageTemplates, updateInviteMessageTemplates } from "../../../lib/rsvpRepository";
import type { InviteMessageTemplates } from "../../../types/rsvp";
import { controlHeightClass, controlPadYClass } from "../controlStyles";

type TemplateTab = "lunch" | "dinner";

const tabs: { id: TemplateTab; label: string; key: keyof InviteMessageTemplates }[] = [
    { id: "lunch", label: "Lunch-only", key: "lunchTemplate" },
    { id: "dinner", label: "Lunch + dinner", key: "dinnerTemplate" },
];

const sectionId = "invite-message-settings";

export function AdminInviteMessageSettings() {
    // saved is the last copy known to be in the database; draft is what is on screen.
    const [saved, setSaved] = useState<InviteMessageTemplates | null>(null);
    const [draft, setDraft] = useState<InviteMessageTemplates | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [activeTab, setActiveTab] = useState<TemplateTab>("lunch");
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [resetOpen, setResetOpen] = useState(false);
    const [resetError, setResetError] = useState<string | null>(null);
    const sectionRef = useRef<HTMLElement | null>(null);

    const content = useSiteContent().content;
    const ceremony = content?.ceremony ?? null;
    const dinnerEvent = content?.dinner ?? null;
    const active = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];
    const emptyTab = draft ? tabs.find((tab) => !draft[tab.key].trim()) : undefined;
    const canEdit = Boolean(draft) && !loading && !loadError;

    const segments = useMemo(() => {
        if (!draft || !draft[active.key].trim()) return [];
        return buildInviteSegments({
            invite: getExampleInvite(active.id === "dinner"),
            templates: draft,
            siteUrl: window.location.origin,
            rsvpDeadline: exampleRsvpDeadline,
            ceremony,
            dinnerEvent,
        });
    }, [active, ceremony, dinnerEvent, draft]);

    useEffect(() => {
        let current = true;

        getInviteMessageTemplates()
            .then((templates) => {
                if (!current) return;
                setSaved(templates);
                setDraft(templates);
                setLoadError(null);
            })
            .catch((error) => {
                if (!current) return;
                setLoadError(error instanceof Error ? error.message : "Unable to load invite message templates.");
            })
            .finally(() => {
                if (current) setLoading(false);
            });

        return () => {
            current = false;
        };
    }, [attempt]);

    // Deep link: scroll here on arrival, and again once loading has changed the page height.
    useEffect(() => {
        if (window.location.hash === `#${sectionId}`) sectionRef.current?.scrollIntoView();
    }, [loading]);

    const retryLoad = () => {
        setLoading(true);
        setLoadError(null);
        setAttempt((value) => value + 1);
    };

    const save = async () => {
        // Never save unless the real templates were loaded, so defaults cannot overwrite them.
        if (!draft || !saved || emptyTab) return;
        setSaving(true);
        setSaveError(null);
        setNotice(null);
        try {
            const result = await updateInviteMessageTemplates(draft);
            setSaved(result);
            setDraft(result);
            setNotice("Invite message templates saved.");
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : "Unable to save invite message templates.");
        } finally {
            setSaving(false);
        }
    };

    const reset = async () => {
        if (!draft || !saved) return;
        setSaving(true);
        setResetError(null);
        try {
            // Only this template changes; the other tab's unsaved edits are not saved.
            const result = await updateInviteMessageTemplates({
                ...saved,
                [active.key]: defaultInviteMessageTemplates[active.key],
            });
            setSaved(result);
            setDraft({ ...draft, [active.key]: result[active.key] });
            setNotice(`${active.label} template reset to default.`);
            setSaveError(null);
            setResetOpen(false);
        } catch (error) {
            setResetError(error instanceof Error ? error.message : "Unable to reset template.");
        } finally {
            setSaving(false);
        }
    };

    const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        const next = activeTab === "lunch" ? "dinner" : "lunch";
        setActiveTab(next);
        document.getElementById(`invite-template-tab-${next}`)?.focus();
    };

    return (
        <section
            ref={sectionRef}
            id={sectionId}
            className="scroll-mt-24 rounded-xs border border-taupe/15 bg-white/95 p-6 shadow-xs"
        >
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                    <h2 className="font-display text-3xl text-ink">Invite Message Templates</h2>
                    <p className="mt-1 text-base text-ink/80 leading-relaxed">
                        The wording used when sending invites. Bold, italic and links are converted for WhatsApp and
                        Telegram.
                    </p>
                </div>
                <MessageSquareText
                    className="hidden text-sage md:block"
                    size={28}
                    aria-hidden="true"
                />
            </div>

            {loadError ? (
                <div
                    role="alert"
                    className="mt-5 rounded-xs border border-rose/30 bg-rose/10 p-4"
                >
                    <p className="text-base font-medium text-rose-text">Couldn&apos;t load your templates.</p>
                    <p className="mt-1 text-sm text-ink/80">
                        {loadError} Saving is off until they load, so your saved wording is not replaced.
                    </p>
                    <Button
                        type="button"
                        variant="secondary"
                        className="mt-3"
                        onClick={retryLoad}
                    >
                        Try again
                    </Button>
                </div>
            ) : null}

            {loading ? (
                <p
                    role="status"
                    className="mt-5 text-sm text-taupe"
                >
                    Loading templates...
                </p>
            ) : null}

            <div className="mt-5">
                <div
                    role="tablist"
                    aria-label="Invite type"
                    onKeyDown={onTabKeyDown}
                    className="flex flex-wrap gap-1 rounded-xs border border-taupe/15 bg-cream/50 p-1 sm:inline-flex"
                >
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            id={`invite-template-tab-${tab.id}`}
                            type="button"
                            role="tab"
                            aria-selected={activeTab === tab.id}
                            aria-controls="invite-template-panel"
                            tabIndex={activeTab === tab.id ? 0 : -1}
                            className={`${controlHeightClass} cursor-pointer rounded-xs px-4 text-sm font-medium transition ${
                                activeTab === tab.id
                                    ? "border border-taupe/20 bg-white text-ink shadow-xs"
                                    : "border border-transparent text-taupe hover:text-ink"
                            }`}
                            onClick={() => setActiveTab(tab.id)}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            <div
                id="invite-template-panel"
                role="tabpanel"
                aria-labelledby={`invite-template-tab-${active.id}`}
                className="mt-5"
            >
                {editing && draft ? (
                    <InviteTemplateEditor
                        label={`${active.label} invite template`}
                        value={draft[active.key]}
                        onChange={(value) => setDraft({ ...draft, [active.key]: value })}
                        placeholders={getTemplatePlaceholders(active.id === "dinner" ? "{eventDetails}" : "{lunchDetails}")}
                        error={draft[active.key].trim() ? null : "The message is empty."}
                        disabled={!canEdit}
                    />
                ) : (
                    <>
                        <p className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                            Example guest: Alex, Sam &amp; family
                        </p>
                        {draft && !draft[active.key].trim() ? (
                            <p
                                role="alert"
                                className="rounded-xs border border-rose/30 bg-rose/10 p-4 text-sm font-medium text-rose-text"
                            >
                                The message is empty. Tap Edit to write it, or Reset to default.
                            </p>
                        ) : (
                            <InviteMessagePreview
                                segments={segments}
                                label={`${active.label} message preview`}
                            />
                        )}
                    </>
                )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button
                    type="button"
                    onClick={() => void save()}
                    disabled={!canEdit || saving || Boolean(emptyTab)}
                >
                    <Save size={16} />
                    {saving ? "Saving..." : saveError ? "Save again" : "Save templates"}
                </Button>
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setEditing((value) => !value)}
                    disabled={!canEdit}
                    aria-pressed={editing}
                >
                    <Pencil size={16} />
                    {editing ? "Preview" : "Edit"}
                </Button>
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                        setResetError(null);
                        setResetOpen(true);
                    }}
                    disabled={!canEdit || saving}
                >
                    <RotateCcw size={16} />
                    Reset to default
                </Button>
            </div>

            <div
                role="status"
                aria-live="polite"
            >
                {notice ? <p className="mt-3 text-base text-ink/80">{notice}</p> : null}
            </div>
            {emptyTab ? (
                <p
                    role="alert"
                    className="mt-3 text-sm font-medium text-rose-text"
                >
                    The {emptyTab.label} message is empty, so it can&apos;t be saved yet.
                </p>
            ) : null}
            {saveError ? (
                <p
                    role="alert"
                    className="mt-3 text-sm font-medium text-rose-text"
                >
                    Couldn&apos;t save. Your changes are still here, so tap Save again. ({saveError})
                </p>
            ) : null}

            <FadeModal
                open={resetOpen}
                title={`Reset ${active.label} Template`}
                onClose={() => setResetOpen(false)}
                closeDisabled={saving}
            >
                <p className="text-base text-ink">
                    Are you sure you want to reset the <span className="font-semibold">{active.label}</span> template
                    to its default value?
                </p>
                <p className="mt-2 text-base text-ink/80">
                    Any customized text for this template will be replaced with the original default. Edits you have not
                    saved on the other template are left unsaved.
                </p>
                {resetError ? (
                    <p
                        role="alert"
                        className="mt-3 text-sm font-medium text-rose-text"
                    >
                        {resetError}
                    </p>
                ) : null}
                <div className="mt-6 flex flex-wrap justify-end gap-2">
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setResetOpen(false)}
                        disabled={saving}
                    >
                        Cancel
                    </Button>
                    <button
                        className={`inline-flex ${controlHeightClass} cursor-pointer items-center justify-center rounded-xs bg-rose px-6 ${controlPadYClass} text-control font-medium uppercase tracking-[0.14em] text-white shadow-xs transition hover:bg-rose/85 disabled:cursor-not-allowed disabled:opacity-50`}
                        type="button"
                        onClick={() => void reset()}
                        disabled={saving}
                    >
                        {saving ? "Resetting..." : `Reset ${active.label}`}
                    </button>
                </div>
            </FadeModal>
        </section>
    );
}
