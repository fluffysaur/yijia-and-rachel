import { useContext, useEffect, useRef, useState } from "react";
import { RsvpDetail } from "./RsvpDetail";
import { MonogramRing } from "./MonogramRing";
import { Button } from "./Button";
import { RsvpForm } from "./RsvpForm";
import { GeneralReplyForm } from "./rsvp/GeneralReplyForm";
import { GeneralThankYou } from "./rsvp/GeneralThankYou";
import { Link } from "react-router";
import {
    getInviteWithRsvp,
    getRsvpSettings,
    SessionExpiredError,
    submitGuestRsvp,
    suggestGuestNameFix,
} from "../lib/rsvpRepository";
import { getGuestGeneralInvite, submitGeneralReply, updateGeneralReply } from "../lib/generalInvites";
import { clearSubmissionKey, readSubmissionKey } from "../lib/generalReplyForm";
import { cleanMobile } from "../lib/generalReply";
import { filterInviteWithRsvpForRole } from "../lib/access";
import { readDashboardPath } from "../lib/adminView";
import { validateRsvpDraft } from "../lib/rsvpValidation";
import { RsvpModalContext } from "./RsvpModalContext";
import { useAuth } from "./auth/AuthContext";
import { useSiteContent } from "./content/ContentContext";
import type { InviteWithRsvp, RsvpDraft } from "../types/rsvp";
import type { GeneralReply, GuestGeneralInvite } from "../types/generalInvite";

/** A reply just sent through a general link, for the thank-you screen. */
type Thanks = {
    result: InviteWithRsvp;
    invitePassword?: string;
    mobile: string | null;
    alreadySaved?: boolean;
};

/** Browsers fire a timer at once if it is set for longer than this (about 24.8 days). */
const longestTimeoutMs = 2 ** 31 - 1;

export function RsvpContent({ compact = false }: { compact?: boolean }) {
    const { role, session, signOut, adoptSession } = useAuth();
    const rsvpModal = useContext(RsvpModalContext);
    const dinnerNote = useSiteContent().content?.dinner?.rsvpNote;
    const directInviteGroupId = session?.inviteGroupId ?? null;
    // A guest on a general link who has not replied yet has no invite.
    const generalInviteId = directInviteGroupId ? null : (session?.generalInviteId ?? null);
    const [linkRules, setLinkRules] = useState<GuestGeneralInvite | null>(null);
    const [linkError, setLinkError] = useState<string | null>(null);
    const [linkAttempt, setLinkAttempt] = useState(0);
    const [thanks, setThanks] = useState<Thanks | null>(null);
    // The server has closed the link since the form was opened.
    const [serverLinkClosed, setServerLinkClosed] = useState(false);
    // The thank-you screen's link, kept while this stays open so it survives a change of reply.
    const [personalPassword, setPersonalPassword] = useState<string>();
    // Set at once on a tap, before the button can show itself disabled.
    const sendingRef = useRef(false);
    const [selected, setSelected] = useState<InviteWithRsvp | null>(null);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(
        null,
    );
    const [rsvpDeadline, setRsvpDeadline] = useState<string | null>(null);
    const [editingRsvp, setEditingRsvp] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    // The server has refused a reply as late, even if this device's clock disagrees.
    const [serverClosed, setServerClosed] = useState(false);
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

        // Checks the clock each time it wakes: a timer can fire just early, and can't be set for months ahead.
        const check = () => {
            const now = Date.now();
            if (now >= deadlineTime) {
                setNowMs(now);
                return;
            }
            timeoutId = window.setTimeout(check, Math.min(deadlineTime - now, longestTimeoutMs));
        };
        let timeoutId = window.setTimeout(check, 0);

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
                    setSubmitError(null);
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

    useEffect(() => {
        if (!generalInviteId) return;
        let active = true;
        getGuestGeneralInvite()
            .then((rules) => {
                if (active) setLinkRules(rules);
            })
            .catch((error: unknown) => {
                if (!active) return;
                if (error instanceof SessionExpiredError) {
                    signOut();
                    return;
                }
                setLinkError(error instanceof Error ? error.message : "Unable to load your invitation.");
            });
        return () => {
            active = false;
        };
    }, [generalInviteId, linkAttempt, signOut]);

    /** Send a reply through a general link: the first one, or a change to it. */
    const sendGeneralReply = async (reply: GeneralReply) => {
        if (sendingRef.current) return;
        sendingRef.current = true;
        setSubmitting(true);
        setSubmitError(null);
        setFeedback(null);
        const mobile = cleanMobile(reply.mobile) ?? null;
        try {
            if (generalInviteId) {
                const sent = await submitGeneralReply(readSubmissionKey(generalInviteId), reply);
                clearSubmissionKey(generalInviteId);
                setPersonalPassword(sent.invitePassword);
                setThanks({
                    result: sent,
                    invitePassword: sent.invitePassword,
                    mobile,
                    alreadySaved: sent.alreadySaved,
                });
                setSelected(sent);
                adoptSession(sent.session);
            } else if (selected) {
                const updated = await updateGeneralReply(selected.inviteGroup.id, reply);
                setSelected(filterInviteWithRsvpForRole(updated, role));
                setEditingRsvp(false);
                setThanks({ result: updated, invitePassword: personalPassword, mobile });
            }
        } catch (error) {
            if (error instanceof SessionExpiredError) {
                signOut();
                return;
            }
            const message = error instanceof Error ? error.message : "";
            if (/deadline has passed/i.test(message)) {
                setServerClosed(true);
            } else if (/link is closed/i.test(message)) {
                setServerLinkClosed(true);
            } else {
                // A dropped connection says nothing a guest can use.
                setSubmitError(
                    !message || error instanceof TypeError || message === "Unable to load your RSVP right now."
                        ? "We couldn’t send your reply. Your answers are still here, so please try again."
                        : message,
                );
            }
        } finally {
            sendingRef.current = false;
            setSubmitting(false);
        }
    };

    const handleSubmit = async (draft: RsvpDraft) => {
        if (!selected) return;
        if (!isRsvpOpen) {
            setServerClosed(true);
            return;
        }

        const validation = validateRsvpDraft(selected.inviteGroup, draft);
        if (!validation.valid) {
            setSubmitError(validation.errors.join(" "));
            return;
        }

        setSubmitting(true);
        setFeedback(null);
        setSubmitError(null);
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
            const message = error instanceof Error ? error.message : "Unable to submit RSVP.";
            if (/deadline has passed/i.test(message)) {
                setServerClosed(true);
                return;
            }
            setSubmitError(message);
        } finally {
            setSubmitting(false);
        }
    };

    const deadlineDate = rsvpDeadline ? new Date(rsvpDeadline) : null;
    const isRsvpOpen =
        !serverClosed && (!deadlineDate || Number.isNaN(deadlineDate.getTime()) || nowMs < deadlineDate.getTime());
    const deadlineLabel = deadlineDate && !Number.isNaN(deadlineDate.getTime())
        ? deadlineDate.toLocaleString([], {
              dateStyle: "medium",
              timeStyle: "short",
          })
        : null;
    const replyByLabel =
        deadlineDate && !Number.isNaN(deadlineDate.getTime())
            ? deadlineDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
            : null;
    const thankYou = thanks && thanks.result.inviteGroup.id === directInviteGroupId ? thanks : null;
    const canEditSelectedRsvp = Boolean(selected?.rsvp && isRsvpOpen);
    const lockedMessage = !isRsvpOpen
        ? "The RSVP deadline has passed. Please contact us for changes."
        : deadlineLabel
            ? `You can edit this RSVP until ${deadlineLabel}.`
            : "You can update your RSVP anytime before RSVPs close.";

    const startEditing = () => {
        setFeedback(null);
        setSubmitError(null);
        setThanks(null);
        setEditingRsvp(true);
    };

    const detail = selected?.rsvp ? (
        <RsvpDetail
            inviteGroup={selected.inviteGroup}
            rsvp={selected.rsvp}
            canEdit={canEditSelectedRsvp}
            lockedMessage={lockedMessage}
            onSuggestNameFix={(guestId, name) => suggestGuestNameFix(selected.inviteGroup.id, guestId, name)}
            onEdit={startEditing}
        />
    ) : null;

    // A reply that came through a general link is changed one question at a time, within the link's rules.
    const editRules = selected?.generalInvite ?? null;
    const showsGeneralEdit = Boolean(editRules && (editingRsvp || !selected?.rsvp));

    const showsForm = Boolean(generalInviteId || thankYou || (selected && (!selected.rsvp || editingRsvp)));

    return (
        <div className={compact ? "" : "section-shell max-w-4xl"}>
            {/* The form is a narrow centred column, so its heading sits over it. */}
            <div className={showsForm ? "mx-auto mb-8 max-w-xl" : "mb-8"}>
                <p className="text-label uppercase tracking-[0.22em] text-apricot">RSVP</p>
                <h1 className="mt-2 font-display text-5xl">Your Invite</h1>
            </div>

            <div aria-live="polite">
                {directInviteGroupId && feedback?.tone === "success" ? (
                    <p
                        role="status"
                        aria-live="polite"
                        className="rounded-xs border border-olive/30 bg-olive/5 p-3 text-small text-ink"
                    >
                        {feedback.text}
                    </p>
                ) : null}
            </div>
            {generalInviteId ? null : !directInviteGroupId ? (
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
                    className="rounded-xs border border-plum/30 bg-bloom-blush p-3 text-small text-plum"
                >
                    {feedback.text}
                </p>
            ) : !feedback && loading && !thankYou ? (
                <div className="flex items-center gap-3 border border-taupe/15 bg-white p-5 text-small text-taupe shadow-xs">
                    <MonogramRing size="sm" />
                    <span
                        role="status"
                        className="font-display text-lg"
                    >
                        Loading your invite…
                    </span>
                </div>
            ) : null}

            <div className="mt-8">
                {generalInviteId ? (
                    linkRules?.id === generalInviteId ? (
                        <GeneralReplyForm
                            key={generalInviteId}
                            rules={linkRules}
                            deadlineLabel={replyByLabel}
                            sending={submitting}
                            sendError={submitError}
                            blocked={
                                !isRsvpOpen || linkRules.deadlinePassed
                                    ? "deadline"
                                    : linkRules.closed || serverLinkClosed
                                      ? "closed"
                                      : null
                            }
                            onSend={(reply) => void sendGeneralReply(reply)}
                        />
                    ) : linkError ? (
                        <div className="mx-auto grid max-w-xl gap-3">
                            <p role="alert" className="rounded-xs border border-plum/30 bg-bloom-blush p-3 text-small text-plum">
                                {linkError}
                            </p>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => {
                                    setLinkError(null);
                                    setLinkAttempt((value) => value + 1);
                                }}
                            >
                                Try again
                            </Button>
                        </div>
                    ) : (
                        <div className="flex items-center justify-center gap-3">
                            <MonogramRing size="sm" />
                            <span role="status" className="font-display text-lg text-taupe">
                                Loading your invite…
                            </span>
                        </div>
                    )
                ) : thankYou ? (
                    <GeneralThankYou
                        inviteGroup={thankYou.result.inviteGroup}
                        invitePassword={thankYou.invitePassword}
                        mobile={thankYou.mobile}
                        alreadySaved={thankYou.alreadySaved}
                        onChangeReply={isRsvpOpen && selected?.generalInvite ? startEditing : undefined}
                    />
                ) : selected && editRules && showsGeneralEdit ? (
                    <GeneralReplyForm
                        key={`${selected.inviteGroup.id}:${selected.rsvp?.updatedAt ?? ""}`}
                        rules={editRules}
                        inviteGroup={selected.inviteGroup}
                        rsvp={selected.rsvp}
                        deadlineLabel={replyByLabel}
                        sending={submitting}
                        sendError={submitError}
                        blocked={!isRsvpOpen ? "deadline" : null}
                        blockedFallback={detail}
                        onSend={(reply) => void sendGeneralReply(reply)}
                    />
                ) : selected?.rsvp ? (
                    editingRsvp ? (
                        <RsvpForm
                            key={`${selected.inviteGroup.id}:${selected.rsvp.updatedAt}`}
                            inviteGroup={selected.inviteGroup}
                            initialRsvp={selected.rsvp}
                            onSubmit={handleSubmit}
                            submitting={submitting}
                            submitLabel="Save RSVP"
                            submitError={submitError}
                            closed={!isRsvpOpen}
                            closedFallback={detail}
                            dinnerNote={dinnerNote}
                            onSuggestNameFix={(guestId, name) =>
                                suggestGuestNameFix(selected.inviteGroup.id, guestId, name)
                            }
                        />
                    ) : (
                        detail
                    )
                ) : selected ? (
                    <RsvpForm
                        key={selected.inviteGroup.id}
                        inviteGroup={selected.inviteGroup}
                        onSubmit={handleSubmit}
                        submitting={submitting}
                        submitError={submitError}
                        closed={!isRsvpOpen}
                        closedFallback={
                            <section className="mx-auto max-w-xl border border-plum/30 bg-bloom-blush p-5 text-small text-plum">
                                The RSVP deadline has passed. Please contact us for changes.
                            </section>
                        }
                        dinnerNote={dinnerNote}
                        onSuggestNameFix={(guestId, name) =>
                            suggestGuestNameFix(selected.inviteGroup.id, guestId, name)
                        }
                    />
                ) : null}
            </div>
        </div>
    );
}
