import { Check, Clipboard, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { buildInviteMessage, hasDinnerInvite } from "../../../lib/inviteMessage";
import type { AdminInviteRow } from "../types";
import { getInviteName, type InviteMessageTemplates } from "../../../types/rsvp";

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

export function InviteMessageModal({
    open,
    row,
    templates,
    rsvpDeadline,
    onClose,
    onMarkInvited,
    onClearInvited,
}: {
    open: boolean;
    row: AdminInviteRow | null;
    templates: InviteMessageTemplates | null;
    rsvpDeadline: string | null;
    onClose: () => void;
    onMarkInvited: (row: AdminInviteRow) => Promise<void>;
    onClearInvited: (row: AdminInviteRow) => Promise<void>;
}) {
    const { session } = useAuth();
    const dinnerEvent = session?.dinnerEvent ?? null;
    const messageTextRef = useRef<HTMLTextAreaElement | null>(null);
    const [activeTab, setActiveTab] = useState<"invite" | "saveTheDate">("invite");
    const [copyMessage, setCopyMessage] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [saving, setSaving] = useState(false);

    const generatedMessage = useMemo(() => {
        if (!row || !templates) return "";

        return buildInviteMessage({
            invite: row,
            templates,
            rsvpDeadline,
            dinnerEvent,
            siteUrl: window.location.origin,
            messageType: activeTab,
        });
    }, [activeTab, dinnerEvent, row, rsvpDeadline, templates]);

    useEffect(() => {
        if (!copied) return;

        const timeoutId = window.setTimeout(() => {
            setCopied(false);
        }, 3000);

        return () => window.clearTimeout(timeoutId);
    }, [copied]);

    const invitedAt = formatInvitedAt(row?.invitedAt);
    const closeModal = () => {
        setCopyMessage(null);
        setCopied(false);
        onClose();
    };

    const copyToClipboard = async () => {
        if (!row) return;

        try {
            await navigator.clipboard.writeText(messageTextRef.current?.value ?? generatedMessage);
            setCopyMessage(null);
            setCopied(true);
        } catch {
            setCopied(false);
            setCopyMessage("Unable to copy automatically. Select and copy the message manually.");
        }
    };

    const runStatusUpdate = async (action: () => Promise<void>) => {
        if (!row) return;

        setSaving(true);
        setCopyMessage(null);
        setCopied(false);
        try {
            await action();
        } finally {
            setSaving(false);
        }
    };

    return (
        <FadeModal
            open={open && Boolean(row)}
            title="Invite Message"
            onClose={closeModal}
            closeDisabled={saving}
        >
            {row ? (
                <>
                    <p className="text-sm text-ink/75">
                        <strong className="font-semibold text-ink">{getInviteName(row)}</strong> · {invitedAt ? `Invited ${invitedAt}` : "Not invited"}
                    </p>

                    <div className="mt-4 flex rounded-xs border border-taupe/15 bg-cream/50 p-1">
                        <button
                            type="button"
                            className={`cursor-pointer flex-1 rounded-xs px-3 py-2 text-sm font-medium transition ${
                                activeTab === "invite"
                                    ? "bg-white text-ink shadow-xs border border-taupe/20"
                                    : "text-taupe hover:text-ink"
                            }`}
                            onClick={() => {
                                setActiveTab("invite");
                                setCopyMessage(null);
                                setCopied(false);
                            }}
                        >
                            RSVP Invite ({hasDinnerInvite(row) ? "Dinner & Lunch" : "Lunch"})
                        </button>
                        <button
                            type="button"
                            className={`cursor-pointer flex-1 rounded-xs px-3 py-2 text-sm font-medium transition ${
                                activeTab === "saveTheDate"
                                    ? "bg-white text-ink shadow-xs border border-taupe/20"
                                    : "text-taupe hover:text-ink"
                            }`}
                            onClick={() => {
                                setActiveTab("saveTheDate");
                                setCopyMessage(null);
                                setCopied(false);
                            }}
                        >
                            Save the Date
                        </button>
                    </div>

                {templates ? (
                    <textarea
                        key={`${activeTab}-${generatedMessage}`}
                        ref={messageTextRef}
                        className="mt-4 min-h-96 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-sm leading-6 font-mono text-ink focus:border-ink focus:outline-none"
                        defaultValue={generatedMessage}
                        onChange={() => {
                            setCopyMessage(null);
                            setCopied(false);
                        }}
                    />
                ) : (
                    <div className="mt-4 flex min-h-96 items-center justify-center rounded-xs border border-taupe/20 bg-white px-3 py-2 text-sm text-taupe">
                        Loading invite message...
                    </div>
                )}

                <div className="mt-5 flex flex-wrap items-center gap-3">
                    <Button
                        type="button"
                        onClick={() => void copyToClipboard()}
                        disabled={!templates}
                        className="min-w-40"
                    >
                        {copied ? <Check size={16} /> : <Clipboard size={16} />}
                        {copied ? "Copied!" : "Copy message"}
                    </Button>
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                            void runStatusUpdate(() => (row.invitedAt ? onClearInvited(row) : onMarkInvited(row)))
                        }
                        disabled={saving || !templates}
                    >
                        {row.invitedAt ? <RotateCcw size={16} /> : <Check size={16} />}
                        {row.invitedAt ? "Clear invited" : "Mark invited"}
                    </Button>
                    {copyMessage ? <p className="text-sm font-medium text-ink/80">{copyMessage}</p> : null}
                </div>
                </>
            ) : null}
        </FadeModal>
    );
}
