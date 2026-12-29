import { Check, Clipboard, Pencil } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { useSiteContent } from "../../content/ContentContext";
import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { InviteMessagePreview } from "../InviteMessagePreview";
import { InviteTemplateEditor } from "../InviteTemplateEditor";
import { getTemplatePlaceholders } from "../../../lib/invitePlaceholders";
import {
    buildInviteMessage,
    buildInviteSegments,
    getSendBlockers,
    hasDinnerInvite,
    type InviteMessageInput,
} from "../../../lib/inviteMessage";
import { copyInviteText, getInviteAppLabel, inviteApps, type InviteApp } from "../../../lib/inviteSend";
import type { AdminInviteRow } from "../types";
import { getInviteName, type InviteMessageTemplates } from "../../../types/rsvp";
import { inviteTemplatesPath, rsvpDeadlinePath } from "../adminPaths";
import { controlHeightClass } from "../controlStyles";

const textLinkClass =
    `inline-flex ${controlHeightClass} cursor-pointer items-center text-sm font-medium text-ink underline underline-offset-4 transition hover:text-taupe disabled:cursor-not-allowed disabled:opacity-50`;

function formatInvitedAt(value: string | null | undefined) {
    if (!value) return null;

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;

    return new Intl.DateTimeFormat("en-SG", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    }).format(date);
}

type Step = "view" | "edit" | "choose" | "confirm" | "saveFailed";

type InviteMessageModalProps = {
    open: boolean;
    row: AdminInviteRow | null;
    templates: InviteMessageTemplates | null;
    rsvpDeadline: string | null;
    /** Why the templates or deadline could not be loaded. */
    loadError?: string | null;
    onRetryLoad?: () => void;
    onPreviewInvite?: (row: AdminInviteRow) => void;
    onClose: () => void;
    onMarkInvited: (row: AdminInviteRow) => Promise<void>;
    onClearInvited: (row: AdminInviteRow) => Promise<void>;
};

export function InviteMessageModal(props: InviteMessageModalProps) {
    const { open, row } = props;
    // A fresh session every time the window opens, so earlier edits and steps never carry over.
    const [session, setSession] = useState(0);
    const [wasOpen, setWasOpen] = useState(open);
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) setSession((value) => value + 1);
    }

    const [saving, setSaving] = useState(false);

    return (
        <FadeModal
            open={open && Boolean(row)}
            title="Invite Message"
            onClose={props.onClose}
            closeDisabled={saving}
        >
            {row ? (
                <InviteMessageContent
                    key={`${row.id}-${session}`}
                    {...props}
                    row={row}
                    onSavingChange={setSaving}
                />
            ) : null}
        </FadeModal>
    );
}

function InviteMessageContent({
    row,
    templates,
    rsvpDeadline,
    loadError,
    onRetryLoad,
    onPreviewInvite,
    onClose,
    onMarkInvited,
    onClearInvited,
    onSavingChange,
}: InviteMessageModalProps & { row: AdminInviteRow; onSavingChange: (saving: boolean) => void }) {
    const [step, setStep] = useState<Step>("view");
    const [app, setApp] = useState<InviteApp>("whatsapp");
    const [override, setOverride] = useState<string | null>(null);
    const [editText, setEditText] = useState("");
    const [copyFailed, setCopyFailed] = useState(false);
    const [showText, setShowText] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [clearError, setClearError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const panelRef = useRef<HTMLDivElement | null>(null);
    const blockerId = useId();

    const content = useSiteContent().content;
    const ceremony = content?.ceremony ?? null;
    const dinnerEvent = content?.dinner ?? null;
    const withDinner = hasDinnerInvite(row);
    const savedTemplate = templates ? (withDinner ? templates.dinnerTemplate : templates.lunchTemplate) : "";

    const input = useMemo<InviteMessageInput | null>(
        () =>
            templates
                ? {
                      invite: row,
                      templates,
                      rsvpDeadline,
                      siteUrl: window.location.origin,
                      ceremony,
                      dinnerEvent,
                      template: override ?? undefined,
                  }
                : null,
        [ceremony, dinnerEvent, override, row, rsvpDeadline, templates],
    );
    const segments = useMemo(() => (input ? buildInviteSegments(input) : []), [input]);
    // Built ahead of the tap so the copy can start inside the tap itself.
    const texts = useMemo(
        () =>
            input
                ? { whatsapp: buildInviteMessage(input, "whatsapp"), telegram: buildInviteMessage(input, "telegram") }
                : null,
        [input],
    );
    const blockers = templates ? getSendBlockers({ invite: row, rsvpDeadline, ceremony, dinnerEvent }) : [];

    // Move focus to the new step so keyboard and screen reader users follow along.
    useEffect(() => {
        if (step !== "view") panelRef.current?.focus({ preventScroll: true });
    }, [step]);

    const invitedAt = formatInvitedAt(row.invitedAt);

    const chooseApp = (nextApp: InviteApp) => {
        if (!texts) return;
        setApp(nextApp);
        setNotice(null);
        // No await before this call: it has to start inside the tap.
        copyInviteText(texts[nextApp]).then(
            () => {
                setCopyFailed(false);
                setShowText(false);
                setStep("confirm");
            },
            () => {
                setCopyFailed(true);
                setShowText(false);
                setStep("view");
            },
        );
    };

    const markInvited = async () => {
        // Sending again to an invited guest keeps the original invited date.
        if (row.invitedAt) {
            setNotice("Already marked invited. The first invited date is kept.");
            setStep("view");
            return;
        }
        setSaving(true);
        onSavingChange(true);
        try {
            await onMarkInvited(row);
            setNotice("Marked as invited.");
            setStep("view");
        } catch {
            setStep("saveFailed");
        } finally {
            setSaving(false);
            onSavingChange(false);
        }
    };

    const clearInvited = async () => {
        setSaving(true);
        onSavingChange(true);
        setClearError(null);
        setNotice(null);
        try {
            await onClearInvited(row);
            setNotice("Cleared. This invite is marked as not invited.");
        } catch {
            setClearError("Couldn't clear the invited status. Try again.");
        } finally {
            setSaving(false);
            onSavingChange(false);
        }
    };

    const startEdit = () => {
        setEditText(override ?? savedTemplate);
        setStep("edit");
    };

    const header = (
        <p className="text-sm text-ink/75">
            <strong className="font-semibold text-ink">{getInviteName(row)}</strong> ·{" "}
            {invitedAt ? `Invited ${invitedAt}` : "Not invited"}
        </p>
    );

    if (!templates) {
        return (
            <>
                {header}
                {loadError ? (
                    <div
                        role="alert"
                        className="mt-4 rounded-xs border border-plum/30 bg-bloom-blush p-4"
                    >
                        <p className="text-base font-medium text-plum">Couldn&apos;t load the message.</p>
                        <p className="mt-1 text-sm text-ink/80">{loadError}</p>
                        <Button
                            type="button"
                            variant="secondary"
                            className="mt-3"
                            onClick={onRetryLoad}
                        >
                            Try again
                        </Button>
                    </div>
                ) : (
                    <p
                        role="status"
                        className="mt-4 rounded-xs border border-taupe/20 bg-white px-3 py-6 text-center text-sm text-taupe"
                    >
                        Loading invite message...
                    </p>
                )}
            </>
        );
    }

    return (
        <>
            {header}

            {step === "edit" ? (
                <div
                    ref={panelRef}
                    tabIndex={-1}
                    className="mt-4 outline-none"
                >
                    <p className="mb-3 text-sm text-ink/80">
                        This changes the wording for {getInviteName(row)} only. The saved template stays as it is.
                    </p>
                    <InviteTemplateEditor
                        label="Message for this guest"
                        value={editText}
                        onChange={setEditText}
                        placeholders={getTemplatePlaceholders(withDinner ? "{eventDetails}" : "{lunchDetails}")}
                        error={editText.trim() ? null : "The message is empty."}
                    />
                    <div className="mt-5 flex flex-wrap items-center gap-3">
                        <Button
                            type="button"
                            disabled={!editText.trim()}
                            onClick={() => {
                                setOverride(editText === savedTemplate ? null : editText);
                                setStep("view");
                            }}
                        >
                            <Check size={16} />
                            Preview
                        </Button>
                        <button
                            type="button"
                            className={textLinkClass}
                            onClick={() => setEditText(savedTemplate)}
                        >
                            Use saved wording
                        </button>
                    </div>
                </div>
            ) : (
                <>
                    <InviteMessagePreview
                        className="mt-4 max-h-72 overflow-y-auto"
                        segments={segments}
                    />
                    {override !== null ? (
                        <p className="mt-2 text-sm text-ink/80">
                            Edited for this guest only.{" "}
                            <button
                                type="button"
                                className="cursor-pointer font-medium underline underline-offset-4 hover:text-taupe"
                                onClick={() => setOverride(null)}
                            >
                                Use saved wording
                            </button>
                        </p>
                    ) : null}

                    {copyFailed ? (
                        <div
                            role="alert"
                            className="mt-4 rounded-xs border border-plum/30 bg-bloom-blush p-4"
                        >
                            <p className="text-sm font-medium text-plum">
                                Couldn&apos;t copy the message. Select the text and copy it yourself.
                            </p>
                            {showText ? (
                                <textarea
                                    readOnly
                                    autoFocus
                                    aria-label="Message text to copy"
                                    className="mt-3 min-h-48 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 font-mono text-sm leading-6 text-ink"
                                    value={texts?.[app] ?? ""}
                                    onFocus={(event) => event.currentTarget.select()}
                                />
                            ) : (
                                <Button
                                    type="button"
                                    variant="secondary"
                                    className="mt-3"
                                    onClick={() => setShowText(true)}
                                >
                                    Show text
                                </Button>
                            )}
                        </div>
                    ) : null}

                    {step === "view" ? (
                        <>
                            {blockers.length > 0 ? (
                                <ul
                                    id={blockerId}
                                    className="mt-4 space-y-1"
                                >
                                    {blockers.map((blocker) => (
                                        <li
                                            key={blocker.code}
                                            className="flex flex-wrap items-center gap-x-3 text-sm font-medium text-plum"
                                        >
                                            <span>{blocker.message}</span>
                                            {blocker.code === "deadline" ? (
                                                <Link
                                                    to={rsvpDeadlinePath}
                                                    onClick={onClose}
                                                    className={`inline-flex ${controlHeightClass} items-center underline underline-offset-4`}
                                                >
                                                    Set deadline
                                                </Link>
                                            ) : null}
                                        </li>
                                    ))}
                                </ul>
                            ) : null}

                            <div className="mt-4 flex flex-wrap items-center gap-3">
                                <Button
                                    type="button"
                                    onClick={() => {
                                        setNotice(null);
                                        setStep("choose");
                                    }}
                                    disabled={blockers.length > 0}
                                    aria-describedby={blockers.length > 0 ? blockerId : undefined}
                                    className="min-w-32"
                                >
                                    <Clipboard size={16} />
                                    {copyFailed ? "Send again" : "Send"}
                                </Button>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={startEdit}
                                >
                                    <Pencil size={16} />
                                    Edit
                                </Button>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-5">
                                {onPreviewInvite ? (
                                    <button
                                        type="button"
                                        className={textLinkClass}
                                        onClick={() => {
                                            onClose();
                                            onPreviewInvite(row);
                                        }}
                                    >
                                        Preview card
                                    </button>
                                ) : null}
                                <Link
                                    to={inviteTemplatesPath}
                                    onClick={onClose}
                                    className={textLinkClass}
                                >
                                    Edit templates
                                </Link>
                                {row.invitedAt ? (
                                    <button
                                        type="button"
                                        className={textLinkClass}
                                        onClick={() => void clearInvited()}
                                        disabled={saving}
                                    >
                                        Clear invited
                                    </button>
                                ) : null}
                            </div>
                        </>
                    ) : null}

                    {step === "choose" ? (
                        <div
                            ref={panelRef}
                            tabIndex={-1}
                            className="mt-4 rounded-xs border border-taupe/20 bg-linen/40 p-4 outline-none"
                            role="group"
                            aria-labelledby="invite-choose-heading"
                        >
                            <h3
                                id="invite-choose-heading"
                                className="font-display text-2xl text-ink"
                            >
                                Send invite
                            </h3>
                            <p className="mt-1 text-sm text-ink/80">Your message is copied when you tap.</p>
                            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                                {inviteApps.map((item) => (
                                    <Button
                                        key={item.id}
                                        type="button"
                                        onClick={() => chooseApp(item.id)}
                                        className="sm:flex-1"
                                    >
                                        Send {item.label}
                                    </Button>
                                ))}
                            </div>
                            <button
                                type="button"
                                className={`${textLinkClass} mt-1`}
                                onClick={() => setStep("view")}
                            >
                                Back
                            </button>
                        </div>
                    ) : null}

                    {step === "confirm" ? (
                        <div
                            ref={panelRef}
                            tabIndex={-1}
                            className="mt-4 rounded-xs border border-taupe/20 bg-linen/40 p-4 outline-none"
                            role="group"
                            aria-labelledby="invite-confirm-heading"
                        >
                            <h3
                                id="invite-confirm-heading"
                                className="font-display text-2xl text-ink"
                            >
                                Did you send it?
                            </h3>
                            <p className="mt-1 text-sm text-ink/80">
                                Message copied. Paste it to{" "}
                                <strong className="font-semibold text-ink">{getInviteName(row)}</strong> in{" "}
                                {getInviteAppLabel(app)}, then come back here.
                            </p>
                            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                                <Button
                                    type="button"
                                    onClick={() => void markInvited()}
                                    disabled={saving}
                                    className="sm:flex-1"
                                >
                                    {saving ? "Saving..." : "Yes, mark invited"}
                                </Button>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={() => setStep("choose")}
                                    disabled={saving}
                                    className="sm:flex-1"
                                >
                                    Try again
                                </Button>
                            </div>
                        </div>
                    ) : null}

                    {step === "saveFailed" ? (
                        <div
                            ref={panelRef}
                            tabIndex={-1}
                            className="mt-4 rounded-xs border border-plum/30 bg-bloom-blush p-4 outline-none"
                            role="alert"
                        >
                            <p className="text-sm font-medium text-plum">
                                Couldn&apos;t mark this group as invited. Your invite may already be sent, so only save
                                again.
                            </p>
                            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                                <Button
                                    type="button"
                                    onClick={() => void markInvited()}
                                    disabled={saving}
                                    className="sm:flex-1"
                                >
                                    {saving ? "Saving..." : "Save again"}
                                </Button>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={() => setStep("choose")}
                                    disabled={saving}
                                    className="sm:flex-1"
                                >
                                    Send again
                                </Button>
                            </div>
                        </div>
                    ) : null}

                    <div
                        role="status"
                        aria-live="polite"
                    >
                        {notice ? <p className="mt-3 text-sm font-medium text-ink/80">{notice}</p> : null}
                    </div>
                    {clearError ? (
                        <p
                            role="alert"
                            className="mt-3 text-sm font-medium text-plum"
                        >
                            {clearError}
                        </p>
                    ) : null}
                </>
            )}
        </>
    );
}
