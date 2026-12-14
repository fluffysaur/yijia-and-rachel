import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { RsvpDetail } from "./RsvpDetail";
import { RsvpForm } from "./RsvpForm";
import { Link } from "react-router";
import {
    getInviteWithRsvp,
    getRsvpSettings,
    SessionExpiredError,
    submitGuestRsvp,
} from "../lib/rsvpRepository";
import { filterInviteWithRsvpForRole } from "../lib/access";
import { validateRsvpDraft } from "../lib/rsvpValidation";
import { useAuth } from "./auth/AuthContext";
import type { InviteWithRsvp, RsvpDraft } from "../types/rsvp";

export function RsvpContent({ compact = false }: { compact?: boolean }) {
    const { role, session, signOut } = useAuth();
    const directInviteGroupId = session?.inviteGroupId ?? null;
    const [selected, setSelected] = useState<InviteWithRsvp | null>(null);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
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
                    setMessage(error instanceof Error ? error.message : "Unable to load RSVP deadline.");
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
                    setMessage(null);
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
                setMessage(error instanceof Error ? error.message : "Unable to load RSVP details.");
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
            setMessage("The RSVP deadline has passed. Please contact us for changes.");
            return;
        }

        const validation = validateRsvpDraft(selected.inviteGroup, draft);
        if (!validation.valid) {
            setMessage(validation.errors.join(" "));
            return;
        }

        setSubmitting(true);
        setMessage(null);
        try {
            const wasEditing = Boolean(selected.rsvp);
            const updated = await submitGuestRsvp(draft);
            setSelected(filterInviteWithRsvpForRole(updated, role));
            setEditingRsvp(false);
            setMessage(wasEditing ? "RSVP updated." : "RSVPed.");
        } catch (error) {
            if (error instanceof SessionExpiredError) {
                signOut();
                return;
            }
            setMessage(error instanceof Error ? error.message : "Unable to submit RSVP.");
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
            : "You can edit this RSVP until the RSVP deadline is set.";

    return (
        <div className={compact ? "" : "section-shell max-w-4xl"}>
            <div className="mb-8">
                <p className="text-label uppercase tracking-[0.22em] text-rose">RSVP</p>
                <h1 className="mt-2 font-display text-5xl">Your Invite</h1>
            </div>

            {!directInviteGroupId ? (
                <p className="border border-taupe/15 bg-white p-5 text-base leading-relaxed text-ink/80 shadow-xs">
                    {role === "admin" ? (
                        <>
                            Admins manage RSVPs from the{" "}
                            <Link className="underline underline-offset-4" to="/admin">
                                dashboard
                            </Link>
                            .
                        </>
                    ) : (
                        "Sign in with the password from your invite to RSVP."
                    )}
                </p>
            ) : message ? (
                <p className="rounded-xs bg-rose/10 p-3 text-small text-rose">{message}</p>
            ) : loading ? (
                <div className="flex items-center gap-2 border border-taupe/15 bg-white p-5 text-small text-taupe shadow-xs">
                    <LoaderCircle
                        className="animate-spin"
                        size={20}
                        aria-hidden="true"
                    />
                    Loading your invite...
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
                            dinnerNote={session?.dinnerEvent?.rsvpNote}
                        />
                    ) : (
                        <RsvpDetail
                            inviteGroup={selected.inviteGroup}
                            rsvp={selected.rsvp}
                            canEdit={canEditSelectedRsvp}
                            lockedMessage={lockedMessage}
                            onEdit={() => setEditingRsvp(true)}
                        />
                    )
                ) : selected ? (
                    isRsvpOpen ? (
                        <RsvpForm
                            key={selected.inviteGroup.id}
                            inviteGroup={selected.inviteGroup}
                            onSubmit={handleSubmit}
                            submitting={submitting}
                            dinnerNote={session?.dinnerEvent?.rsvpNote}
                        />
                    ) : (
                        <section className="border border-rose/30 bg-rose/10 p-5 text-small text-rose">
                            The RSVP deadline has passed. Please contact us for changes.
                        </section>
                    )
                ) : null}
            </div>
        </div>
    );
}
