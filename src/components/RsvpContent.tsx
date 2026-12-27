import { useContext, useEffect, useState } from "react";
import { RsvpDetail } from "./RsvpDetail";
import { WingedLetter } from "./WingedLetter";
import { RsvpForm } from "./RsvpForm";
import { Link } from "react-router";
import {
    getInviteWithRsvp,
    getRsvpSettings,
    SessionExpiredError,
    submitGuestRsvp,
    suggestGuestNameFix,
} from "../lib/rsvpRepository";
import { filterInviteWithRsvpForRole } from "../lib/access";
import { readDashboardPath } from "../lib/adminView";
import { validateRsvpDraft } from "../lib/rsvpValidation";
import { RsvpModalContext } from "./RsvpModalContext";
import { useAuth } from "./auth/AuthContext";
import { useSiteContent } from "./content/ContentContext";
import type { InviteWithRsvp, RsvpDraft } from "../types/rsvp";

export function RsvpContent({ compact = false }: { compact?: boolean }) {
    const { role, session, signOut } = useAuth();
    const rsvpModal = useContext(RsvpModalContext);
    const dinnerNote = useSiteContent().content?.dinner?.rsvpNote;
    const directInviteGroupId = session?.inviteGroupId ?? null;
    const [selected, setSelected] = useState<InviteWithRsvp | null>(null);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(
        null,
    );
    const [rsvpDeadline, setRsvpDeadline] = useState<string | null>(null);
    const [editingRsvp, setEditingRsvp] = useState(false);
    const [nowMs, setNowMs] = useState(() => Date.now());

    useEffect(() => {
        let active = true;

        void getRsvpSettings()
            .then((settings) => {
                if (active) {
                    setRsvpDeadline(settings.rsvpDeadline);
                }
            })
            .catch((error) => {
                if (active) {
                    setFeedback({
                        tone: "error",
                        text:
                            error instanceof Error
                                ? error.message
                                : "Unable to load RSVP deadline.",
                    });
                }
            });

        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        const deadlineTime = rsvpDeadline ? new Date(rsvpDeadline).getTime() : Number.NaN;
        if (Number.isNaN(deadlineTime)) {
            return;
        }

        const timeoutMs = deadlineTime - Date.now();
        if (timeoutMs <= 0) {
            return;
        }

        const timeoutId = window.setTimeout(() => {
            setNowMs(Date.now());
        }, timeoutMs);

        return () => window.clearTimeout(timeoutId);
    }, [rsvpDeadline]);

    useEffect(() => {
        if (!directInviteGroupId) {
            return;
        }

        let active = true;
        void Promise.resolve()
            .then(async () => {
                if (active) {
                    setLoading(true);
                    setFeedback(null);
                    setEditingRsvp(false);
                }
                return getInviteWithRsvp(directInviteGroupId);
            })
            .then((result) => {
                if (active) {
                    setSelected(filterInviteWithRsvpForRole(result, role));
                }
            })
            .catch((error) => {
                if (!active) return;
                if (error instanceof SessionExpiredError) {
                    signOut();
                    return;
                }
                setFeedback({
                    tone: "error",
                    text: error instanceof Error ? error.message : "Unable to load RSVP details.",
                });
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [directInviteGroupId, role, signOut]);

    const handleSubmit = async (draft: RsvpDraft) => {
        if (!selected) return;
        if (!isRsvpOpen) {
            setFeedback({
                tone: "error",
                text: "The RSVP deadline has passed. Please contact us for changes.",
            });
            return;
        }

        const validation = validateRsvpDraft(selected.inviteGroup, draft);
        if (!validation.valid) {
            setFeedback({ tone: "error", text: validation.errors.join(" ") });
            return;
        }

        setSubmitting(true);
        setFeedback(null);
        try {
            const wasEditing = Boolean(selected.rsvp);
            const hasAttending = draft.guests.some(
                (guest) => guest.churchAttending || guest.dinnerAttending,
            );
            const updated = await submitGuestRsvp(draft);
            setSelected(filterInviteWithRsvpForRole(updated, role));
            setEditingRsvp(false);
            setFeedback({
                tone: "success",
                text: hasAttending
                    ? wasEditing
                        ? "RSVP updated."
                        : "RSVP received. We look forward to celebrating with you!"
                    : wasEditing
                      ? "RSVP updated — thank you for letting us know you're unable to attend."
                      : "Thank you for letting us know you're unable to attend.",
            });
        } catch (error) {
            if (error instanceof SessionExpiredError) {
                signOut();
                return;
            }
            setFeedback({
                tone: "error",
                text: error instanceof Error ? error.message : "Unable to submit RSVP.",
            });
        } finally {
            setSubmitting(false);
        }
    };

    const deadlineDate = rsvpDeadline ? new Date(rsvpDeadline) : null;
    const isRsvpOpen = !deadlineDate || Number.isNaN(deadlineDate.getTime()) || nowMs < deadlineDate.getTime();
    const deadlineLabel = deadlineDate && !Number.isNaN(deadlineDate.getTime())
        ? deadlineDate.toLocaleString([], {
              dateStyle: "medium",
              timeStyle: "short",
          })
        : null;
    const canEditSelectedRsvp = Boolean(selected?.rsvp && isRsvpOpen);
    const lockedMessage = !isRsvpOpen
        ? "The RSVP deadline has passed. Please contact us for changes."
        : deadlineLabel
            ? `You can edit this RSVP until ${deadlineLabel}.`
            : "You can update your RSVP anytime before RSVPs close.";

    return (
        <div className={compact ? "" : "section-shell max-w-4xl"}>
            <div className="mb-8">
                <p className="text-label uppercase tracking-[0.22em] text-rose-text">RSVP</p>
                <h1 className="mt-2 font-display text-5xl">Your Invite</h1>
            </div>

            <div aria-live="polite">
                {directInviteGroupId && feedback?.tone === "success" ? (
                    <p
                        role="status"
                        aria-live="polite"
                        className="rounded-xs border border-sage/30 bg-sage/10 p-3 text-small text-ink"
                    >
                        {feedback.text}
                    </p>
                ) : null}
            </div>
            {!directInviteGroupId ? (
                <p className="border border-taupe/15 bg-white p-5 text-base leading-relaxed text-ink/80 shadow-xs">
                    {role === "admin" ? (
                        <>
                            Admins manage RSVPs from the{" "}
                            <Link
                                className="underline underline-offset-4"
                                to={readDashboardPath()}
                                onClick={() => rsvpModal?.closeRsvp()}
                            >
                                dashboard
                            </Link>
                            .
                        </>
                    ) : (
                        "Sign in with the password from your invite to RSVP."
                    )}
                </p>
            ) : feedback?.tone === "error" ? (
                <p
                    role="alert"
                    className="rounded-xs border border-rose/30 bg-rose/10 p-3 text-small text-rose-text"
                >
                    {feedback.text}
                </p>
            ) : !feedback && loading ? (
                <div className="flex items-center gap-2 border border-taupe/15 bg-white p-5 text-small text-taupe shadow-xs">
                    <WingedLetter
                        size="xs"
                        motion="hover"
                    />
                    <span
                        role="status"
                        className="font-display text-lg italic"
                    >
                        Loading your invite…
                    </span>
                </div>
            ) : null}

            <div className="mt-8">
                {selected?.rsvp ? (
                    editingRsvp && canEditSelectedRsvp ? (
                        <RsvpForm
                            key={`${selected.inviteGroup.id}:${selected.rsvp.updatedAt}`}
                            inviteGroup={selected.inviteGroup}
                            initialRsvp={selected.rsvp}
                            onSubmit={handleSubmit}
                            submitting={submitting}
                            submitLabel="Save RSVP"
                            dinnerNote={dinnerNote}
                            onSuggestNameFix={(guestId, name) =>
                                suggestGuestNameFix(selected.inviteGroup.id, guestId, name)
                            }
                        />
                    ) : (
                        <RsvpDetail
                            inviteGroup={selected.inviteGroup}
                            rsvp={selected.rsvp}
                            canEdit={canEditSelectedRsvp}
                            lockedMessage={lockedMessage}
                            onSuggestNameFix={(guestId, name) =>
                                suggestGuestNameFix(selected.inviteGroup.id, guestId, name)
                            }
                            onEdit={() => {
                                setFeedback(null);
                                setEditingRsvp(true);
                            }}
                        />
                    )
                ) : selected ? (
                    isRsvpOpen ? (
                        <RsvpForm
                            key={selected.inviteGroup.id}
                            inviteGroup={selected.inviteGroup}
                            onSubmit={handleSubmit}
                            submitting={submitting}
                            dinnerNote={dinnerNote}
                            onSuggestNameFix={(guestId, name) =>
                                suggestGuestNameFix(selected.inviteGroup.id, guestId, name)
                            }
                        />
                    ) : (
                        <section className="border border-rose/30 bg-rose/10 p-5 text-small text-rose-text">
                            The RSVP deadline has passed. Please contact us for changes.
                        </section>
                    )
                ) : null}
            </div>
        </div>
    );
}
