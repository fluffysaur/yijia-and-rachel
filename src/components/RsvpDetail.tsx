import { getGuestDisplayName, getInviteName, type InviteGroup, type RsvpResponse } from "../types/rsvp";
import { Button } from "./Button";

export function RsvpDetail({
  inviteGroup,
  rsvp,
  canEdit = false,
  lockedMessage = "This RSVP is locked for guest editing. Please contact us for changes.",
  onEdit,
}: {
  inviteGroup: InviteGroup;
  rsvp: RsvpResponse;
  canEdit?: boolean;
  lockedMessage?: string;
  onEdit?: () => void;
}) {
  const churchAttendees = inviteGroup.guests.filter((guest) => guest.churchAttending);
  const dinnerAttendees = inviteGroup.guests.filter((guest) => guest.dinnerAttending);
  const hasDinnerInvite = inviteGroup.guests.some((guest) => guest.dinnerInvited);

  return (
    <section className="rounded-xs border border-sage/30 bg-sage/10 p-6">
      <p className="text-label font-medium uppercase tracking-[0.2em] text-sage">RSVPed</p>
      <h2 className="mt-1 font-display text-3xl text-ink">{getInviteName(inviteGroup)}</h2>
      <p className="mt-2 text-small text-ink/80">
        Submitted by {rsvp.responderName} on {new Date(rsvp.submittedAt).toLocaleDateString()}.
      </p>

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <div>
          <h3 className="font-medium text-ink">Church ceremony &amp; lunch</h3>
          <p className="text-ink/80">{churchAttendees.length} attending</p>
          <ul className="mt-3 space-y-2 text-small text-ink/80">
            {churchAttendees.map((guest) => (
              <li key={guest.id} className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-ink">{getGuestDisplayName(guest)}</span>
                {guest.isPlusOne ? (
                  <span className="rounded-xs border border-rose/30 bg-blush/30 px-2 py-0 text-xs font-semibold uppercase tracking-[0.12em] text-rose">
                    +1
                  </span>
                ) : null}
                <span>— {guest.dietaryPreference || "No dietary preference"}</span>
              </li>
            ))}
          </ul>
        </div>
        {hasDinnerInvite ? (
          <div>
            <h3 className="font-medium text-ink">Dinner banquet</h3>
            <p className="text-ink/80">{dinnerAttendees.length} attending</p>
            <ul className="mt-3 space-y-2 text-small text-ink/80">
              {dinnerAttendees.map((guest) => (
                <li key={guest.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{getGuestDisplayName(guest)}</span>
                  {guest.isPlusOne ? (
                    <span className="rounded-xs border border-rose/30 bg-blush/30 px-2 py-0 text-xs font-semibold uppercase tracking-[0.12em] text-rose">
                      +1
                    </span>
                  ) : null}
                  <span>
                    — {guest.dinnerMeal}
                    {guest.dietaryPreference ? `, ${guest.dietaryPreference}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {rsvp.generalNotes ? (
        <div className="mt-5 rounded-xs border border-taupe/15 bg-ivory p-4 text-small text-ink/80">
          <span className="font-medium text-ink">Notes:</span> {rsvp.generalNotes}
        </div>
      ) : null}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {canEdit ? (
          <Button type="button" onClick={onEdit}>
            Edit RSVP
          </Button>
        ) : null}
        <p className={`text-small ${canEdit ? "text-ink/80" : "text-rose"}`}>{lockedMessage}</p>
      </div>
    </section>
  );
}
