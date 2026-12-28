import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "./Button";
import { DietaryField } from "./DietaryField";
import { NameFixButton, NameFixTag } from "./NameFixSheet";
import {
  dinnerMealOptions,
  getGuestDisplayName,
  getInviteName,
  type DinnerMealOption,
  type InviteGroup,
  type RsvpDraft,
  type RsvpGuestDraft,
  type RsvpResponse,
} from "../types/rsvp";
import { normalizeDinnerMealOption, validateRsvpDraft } from "../lib/rsvpValidation";

type GuestResponseChoice = "undecided" | "accept" | "decline";

function buildInitialChoices(
    inviteGroup: InviteGroup,
    initialRsvp: RsvpResponse | null,
): Record<string, GuestResponseChoice> {
    return Object.fromEntries(
        inviteGroup.guests.map((guest) => [
            guest.id,
            initialRsvp
                ? guest.churchAttending || guest.dinnerAttending
                    ? "accept"
                    : "decline"
                : "undecided",
        ]),
    );
}

export function RsvpForm({
    inviteGroup,
    initialRsvp = null,
    onSubmit,
    submitting,
    submitLabel = "Submit RSVP",
    dinnerNote,
    onSuggestNameFix,
}: {
    inviteGroup: InviteGroup;
    initialRsvp?: RsvpResponse | null;
    onSubmit: (draft: RsvpDraft) => Promise<void>;
    submitting: boolean;
    submitLabel?: string;
    // Dinner guidance comes from the signed-in session, not the bundle.
    dinnerNote?: string;
    /** Sends a guest's suggested name fix; rejects when it could not be saved. Hides the pencil when left out. */
    onSuggestNameFix?: (guestId: string, suggestedName: string) => Promise<string>;
}) {
    const hasDinnerInvite = inviteGroup.guests.some((guest) => guest.dinnerInvited);

    const initialDraft = useMemo<RsvpDraft>(
        () => ({
            inviteGroupId: inviteGroup.id,
            responderName: initialRsvp?.responderName ?? "",
            generalNotes: initialRsvp?.generalNotes ?? "",
            guests: inviteGroup.guests.map((guest) => ({
                guestId: guest.id,
                customName: guest.isPlusOne ? guest.customName ?? "" : "",
                churchAttending: initialRsvp ? guest.churchAttending : false,
                dinnerAttending: initialRsvp ? guest.dinnerAttending : false,
                dinnerMeal: normalizeDinnerMealOption(guest.dinnerMeal),
                dietaryPreference: initialRsvp ? guest.dietaryPreference : "",
            })),
        }),
        [initialRsvp, inviteGroup],
    );

    const [draft, setDraft] = useState<RsvpDraft>(initialDraft);
    const [choices, setChoices] = useState<Record<string, GuestResponseChoice>>(() =>
        buildInitialChoices(inviteGroup, initialRsvp),
    );
    const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
    // Fixes sent from this form (guestId -> suggested name), on top of any already pending on the invite.
    const [sentFixes, setSentFixes] = useState<Record<string, string>>({});

    const allErrors = useMemo(() => {
        const errors = [...validateRsvpDraft(inviteGroup, draft).errors];

        for (const guest of inviteGroup.guests) {
            const guestDraft = draft.guests.find((row) => row.guestId === guest.id);
            if (!guestDraft) continue;

            const choice = choices[guest.id] ?? "undecided";
            const headingLabel = guest.isPlusOne
                ? guestDraft.customName.trim() || guest.name.trim() || "Plus One"
                : getGuestDisplayName(guest);

            if (choice === "undecided") {
                errors.push(`Please choose Accept or Decline for ${headingLabel}.`);
            } else if (
                choice === "accept" &&
                !guestDraft.churchAttending &&
                !guestDraft.dinnerAttending
            ) {
                errors.push(
                    `Please select at least one event for ${headingLabel}, or choose Decline.`,
                );
            }
        }

        return errors;
    }, [choices, draft, inviteGroup]);

    const updateGuestDraft = (guestId: string, changes: Partial<RsvpGuestDraft>) => {
        setDraft((current) => ({
            ...current,
            guests: current.guests.map((row) =>
                row.guestId === guestId ? { ...row, ...changes } : row,
            ),
        }));
    };

    const handleChoiceChange = (
        guest: InviteGroup["guests"][number],
        nextChoice: Exclude<GuestResponseChoice, "undecided">,
    ) => {
        setChoices((current) => ({ ...current, [guest.id]: nextChoice }));

        if (nextChoice === "decline") {
            updateGuestDraft(guest.id, {
                churchAttending: false,
                dinnerAttending: false,
            });
            return;
        }

        const currentGuestDraft = draft.guests.find((row) => row.guestId === guest.id);
        if (
            currentGuestDraft &&
            !currentGuestDraft.churchAttending &&
            !currentGuestDraft.dinnerAttending
        ) {
            updateGuestDraft(guest.id, {
                churchAttending: guest.churchInvited,
                dinnerAttending: guest.dinnerInvited,
            });
        }
    };

    return (
        <form
            noValidate
            className="space-y-6 rounded-xs border border-taupe/20 bg-ivory p-6 shadow-xs"
            onSubmit={(event) => {
                event.preventDefault();
                setHasAttemptedSubmit(true);
                if (allErrors.length === 0) {
                    void onSubmit(draft);
                }
            }}
        >
            <div>
                <p className="text-label font-medium uppercase tracking-[0.2em] text-apricot">
                    {initialRsvp ? "Edit RSVP for" : "RSVP for"}
                </p>
                <h2 className="mt-1 font-display text-3xl text-ink">{getInviteName(inviteGroup)}</h2>
            </div>

            <label className="block">
                <span className="text-label font-medium text-ink">Responder name</span>
                <input
                    className="mt-2 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
                    value={draft.responderName}
                    onChange={(event) =>
                        setDraft((current) => ({ ...current, responderName: event.target.value }))
                    }
                    placeholder="Your name"
                />
            </label>

            <section className="space-y-4 border border-taupe/15 bg-linen/60 p-4">
                <div>
                    <h3 className="font-display text-2xl text-ink">Attendees</h3>
                    <p className="mt-1 text-base leading-relaxed text-ink/80">
                        Let us know who can attend each portion of our celebration.
                        {hasDinnerInvite
                            ? dinnerNote
                                ? ` ${dinnerNote}`
                                : ""
                            : " This invite is for the church ceremony and lunch buffet."}
                    </p>
                </div>

                <div className="grid gap-4">
                    {inviteGroup.guests.map((guest) => {
                        const guestDraft = draft.guests.find((row) => row.guestId === guest.id);
                        if (!guestDraft) return null;

                        const choice = choices[guest.id] ?? "undecided";
                        const isAttendingAny =
                            guestDraft.churchAttending || guestDraft.dinnerAttending;
                        const headingLabel = guest.isPlusOne
                            ? guestDraft.customName.trim() || guest.name.trim() || "Plus One"
                            : getGuestDisplayName(guest);

                        // Main guests only: a +1's name is already theirs to type.
                        const canFixName = Boolean(onSuggestNameFix) && !guest.isPlusOne;
                        const pendingFix = sentFixes[guest.id] ?? guest.suggestedName ?? null;

                        return (
                            <div
                                key={guest.id}
                                className="rounded-xs border border-taupe/15 bg-white p-4"
                            >
                                <div className="flex items-center gap-2">
                                    <div className="min-w-0 flex-1">
                                        <span className="font-medium text-ink">{headingLabel}</span>
                                        {pendingFix ? (
                                            <p className="mt-1">
                                                <NameFixTag name={pendingFix} />
                                            </p>
                                        ) : null}
                                    </div>
                                    {guest.isPlusOne ? (
                                        <span className="shrink-0 rounded-xs border border-apricot/30 bg-blush px-2 py-0 text-xs font-semibold uppercase tracking-[0.12em] text-apricot">
                                            {guest.slotType === "child" ? "Child" : "+1"}
                                        </span>
                                    ) : null}
                                    {canFixName ? (
                                        <span className="-my-2 shrink-0">
                                            <NameFixButton
                                                guestName={guest.name}
                                                pendingName={pendingFix}
                                                onSend={async (name) => {
                                                    const saved = (await onSuggestNameFix?.(guest.id, name)) ?? name;
                                                    setSentFixes((current) => ({ ...current, [guest.id]: saved }));
                                                }}
                                            />
                                        </span>
                                    ) : null}
                                </div>

                                <div
                                    className="mt-3 grid grid-cols-2 gap-2"
                                    role="group"
                                    aria-label={`Response for ${headingLabel}`}
                                >
                                    <button
                                        type="button"
                                        aria-pressed={choice === "accept"}
                                        onClick={() => handleChoiceChange(guest, "accept")}
                                        className={`min-h-11 cursor-pointer rounded-xs border px-3 font-sans text-control font-medium uppercase tracking-[0.14em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                            choice === "accept"
                                                ? "border-ink bg-olive/15 text-ink"
                                                : "border-taupe/20 bg-ivory text-ink/80 hover:border-taupe/40 hover:bg-linen/60"
                                        }`}
                                    >
                                        Accept
                                    </button>
                                    <button
                                        type="button"
                                        aria-pressed={choice === "decline"}
                                        onClick={() => handleChoiceChange(guest, "decline")}
                                        className={`min-h-11 cursor-pointer rounded-xs border px-3 font-sans text-control font-medium uppercase tracking-[0.14em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                            choice === "decline"
                                                ? "border-taupe bg-linen text-ink"
                                                : "border-taupe/20 bg-ivory text-ink/80 hover:border-taupe/40 hover:bg-linen/60"
                                        }`}
                                    >
                                        Decline
                                    </button>
                                </div>

                                {choice === "accept" ? (
                                    <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-taupe/10 pt-4">
                                        {guest.churchInvited ? (
                                            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                                                <input
                                                    className="size-4 accent-olive"
                                                    type="checkbox"
                                                    checked={guestDraft.churchAttending}
                                                    onChange={(event) =>
                                                        updateGuestDraft(guest.id, {
                                                            churchAttending: event.target.checked,
                                                        })
                                                    }
                                                />
                                                <span>Church &amp; Lunch</span>
                                            </label>
                                        ) : null}

                                        {guest.dinnerInvited ? (
                                            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                                                <input
                                                    className="size-4 accent-olive"
                                                    type="checkbox"
                                                    checked={guestDraft.dinnerAttending}
                                                    onChange={(event) =>
                                                        updateGuestDraft(guest.id, {
                                                            dinnerAttending: event.target.checked,
                                                        })
                                                    }
                                                />
                                                <span>Dinner Banquet</span>
                                            </label>
                                        ) : null}
                                    </div>
                                ) : null}

                                {choice === "accept" && isAttendingAny ? (
                                    <div className="mt-4 space-y-3 border-t border-taupe/10 pt-4">
                                        {guest.isPlusOne ? (
                                            <label className="block">
                                                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                                    {guest.slotType === "child" ? "Child's name" : "Guest name (+1)"} <span className="text-plum">*</span>
                                                </span>
                                                <input
                                                    className="mt-2 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
                                                    value={guestDraft.customName}
                                                    onChange={(event) =>
                                                        updateGuestDraft(guest.id, {
                                                            customName: event.target.value,
                                                        })
                                                    }
                                                    placeholder={
                                                        guest.slotType === "child"
                                                            ? "Enter your child's name"
                                                            : "Enter your +1's full name"
                                                    }
                                                    required
                                                />
                                            </label>
                                        ) : null}

                                        {guestDraft.dinnerAttending ? (
                                            <label className="block">
                                                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                                    Dinner meal
                                                </span>
                                                <span className="relative mt-2 block">
                                                    <select
                                                        className="w-full appearance-none rounded-xs border border-taupe/20 bg-white py-2 pl-3 pr-10 text-ink focus:border-ink focus:outline-none"
                                                        value={guestDraft.dinnerMeal}
                                                        onChange={(event) =>
                                                            updateGuestDraft(guest.id, {
                                                                dinnerMeal: event.target
                                                                    .value as DinnerMealOption,
                                                            })
                                                        }
                                                    >
                                                        {dinnerMealOptions.map((option) => (
                                                            <option key={option} value={option}>
                                                                {option}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <ChevronDown
                                                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink"
                                                        size={16}
                                                        aria-hidden="true"
                                                    />
                                                </span>
                                            </label>
                                        ) : null}

                                        <DietaryField
                                            guestId={guest.id}
                                            value={guestDraft.dietaryPreference}
                                            onChange={(dietaryPreference) =>
                                                updateGuestDraft(guest.id, { dietaryPreference })
                                            }
                                        />
                                    </div>
                                ) : null}
                            </div>
                        );
                    })}
                </div>
            </section>

            <label className="block">
                <span className="text-label font-medium text-ink">Remarks</span>
                <textarea
                    className="mt-2 min-h-24 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
                    value={draft.generalNotes}
                    onChange={(event) =>
                        setDraft((current) => ({ ...current, generalNotes: event.target.value }))
                    }
                    placeholder="Anything else we should know?"
                />
            </label>

            {hasAttemptedSubmit && allErrors.length > 0 ? (
                <div
                    role="alert"
                    className="rounded-xs border border-plum/30 bg-bloom-blush p-3 text-small text-plum"
                >
                    {allErrors.map((error) => (
                        <p key={error}>{error}</p>
                    ))}
                </div>
            ) : null}

            <Button type="submit" disabled={submitting}>
                {submitting ? "Saving..." : submitLabel}
            </Button>
        </form>
    );
}
