import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "./Button";
import {
  dinnerMealOptions,
  getGuestDisplayName,
  type DinnerMealOption,
  type InviteGroup,
  type RsvpDraft,
  type RsvpGuestDraft,
  type RsvpResponse,
} from "../types/rsvp";
import { normalizeDinnerMealOption, validateRsvpDraft } from "../lib/rsvpValidation";

export function RsvpForm({
  inviteGroup,
  initialRsvp = null,
  onSubmit,
  submitting,
  submitLabel = "Submit RSVP",
}: {
  inviteGroup: InviteGroup;
  initialRsvp?: RsvpResponse | null;
  onSubmit: (draft: RsvpDraft) => Promise<void>;
  submitting: boolean;
  submitLabel?: string;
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

  const validation = useMemo(() => validateRsvpDraft(inviteGroup, draft), [draft, inviteGroup]);

  const updateGuestDraft = (guestId: string, changes: Partial<RsvpGuestDraft>) => {
    setDraft((current) => ({
      ...current,
      guests: current.guests.map((row) => (row.guestId === guestId ? { ...row, ...changes } : row)),
    }));
  };

  return (
    <form
      className="space-y-6 rounded-xs border border-taupe/20 bg-ivory p-6 shadow-xs"
      onSubmit={(event) => {
        event.preventDefault();
        if (validation.valid) {
          void onSubmit(draft);
        }
      }}
    >
      <div>
        <p className="text-label font-medium uppercase tracking-[0.2em] text-rose">
          {initialRsvp ? "Edit RSVP for" : "RSVP for"}
        </p>
        <h2 className="mt-1 font-display text-3xl text-ink">{inviteGroup.groupName}</h2>
      </div>

      <label className="block">
        <span className="text-label font-medium text-ink">Responder name</span>
        <input
          className="mt-2 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
          value={draft.responderName}
          onChange={(event) => setDraft((current) => ({ ...current, responderName: event.target.value }))}
          placeholder="Your name"
        />
      </label>

      <section className="space-y-4 border border-taupe/15 bg-cream/60 p-4">
        <div>
          <h3 className="font-display text-2xl text-ink">Attendees</h3>
          <p className="mt-1 text-base leading-relaxed text-ink/80">
            Select who will attend each portion of our celebration.
            {hasDinnerInvite
              ? " Dinner is served family-style Chinese banquet; individual Halal and Vegetarian sets are prepared upon request."
              : " This invite is for the church ceremony and lunch buffet."}
          </p>
        </div>

        <div className="grid gap-4">
          {inviteGroup.guests.map((guest) => {
            const guestDraft = draft.guests.find((row) => row.guestId === guest.id);
            if (!guestDraft) return null;

            const isAttendingAny = guestDraft.churchAttending || guestDraft.dinnerAttending;
            const headingLabel = guest.isPlusOne
              ? guestDraft.customName.trim() || guest.name.trim() || "Plus One"
              : getGuestDisplayName(guest);

            return (
              <div
                key={guest.id}
                className="rounded-xs border border-taupe/15 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink">{headingLabel}</span>
                    {guest.isPlusOne ? (
                      <span className="rounded-xs border border-rose/30 bg-blush/30 px-2 py-0 text-xs font-semibold uppercase tracking-[0.12em] text-rose">
                        +1
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    {guest.churchInvited ? (
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                        <input
                          className="size-4 accent-rose"
                          type="checkbox"
                          checked={guestDraft.churchAttending}
                          onChange={(event) =>
                            updateGuestDraft(guest.id, { churchAttending: event.target.checked })
                          }
                        />
                        <span>Church &amp; Lunch</span>
                      </label>
                    ) : null}

                    {guest.dinnerInvited ? (
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                        <input
                          className="size-4 accent-rose"
                          type="checkbox"
                          checked={guestDraft.dinnerAttending}
                          onChange={(event) =>
                            updateGuestDraft(guest.id, { dinnerAttending: event.target.checked })
                          }
                        />
                        <span>Dinner Banquet</span>
                      </label>
                    ) : null}
                  </div>
                </div>

                {isAttendingAny ? (
                  <div className="mt-4 space-y-3 border-t border-taupe/10 pt-4">
                    {guest.isPlusOne ? (
                      <label className="block">
                        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                          Guest name (+1) <span className="text-rose">*</span>
                        </span>
                        <input
                          className="mt-2 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
                          value={guestDraft.customName}
                          onChange={(event) =>
                            updateGuestDraft(guest.id, { customName: event.target.value })
                          }
                          placeholder="Enter your +1's full name"
                          required
                        />
                      </label>
                    ) : null}

                    <div className={guestDraft.dinnerAttending ? "grid gap-3 md:grid-cols-2" : ""}>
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
                                  dinnerMeal: event.target.value as DinnerMealOption,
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

                      <label className="block">
                        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                          Dietary preference / allergies
                        </span>
                        <input
                          className="mt-2 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
                          value={guestDraft.dietaryPreference}
                          onChange={(event) =>
                            updateGuestDraft(guest.id, { dietaryPreference: event.target.value })
                          }
                          placeholder="Optional (e.g. no shellfish, nut allergy)"
                        />
                      </label>
                    </div>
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
          onChange={(event) => setDraft((current) => ({ ...current, generalNotes: event.target.value }))}
          placeholder="Anything else we should know?"
        />
      </label>

      {validation.errors.length ? (
        <div className="rounded-xs border border-rose/30 bg-rose/10 p-3 text-small text-rose">
          {validation.errors.map((error) => (
            <p key={error}>{error}</p>
          ))}
        </div>
      ) : null}

      <Button type="submit" disabled={!validation.valid || submitting}>
        {submitting ? "Saving..." : submitLabel}
      </Button>
    </form>
  );
}
