import { getGuestDisplayName, getInviteName, type InviteGroup, type RsvpResponse } from "../types/rsvp";
import { useState } from "react";
import { Button } from "./Button";
import { NameFixButton, NameFixTag } from "./NameFixSheet";
import { EventStatusList } from "./rsvp/EventStatusList";
import { PersonalLink } from "./rsvp/PersonalLink";
import { eventStatuses } from "../lib/generalReplyForm";
import { foodSummary } from "../lib/rsvpFlow";

export function RsvpDetail({
    inviteGroup,
    rsvp,
    invitePassword,
    canEdit = false,
    lockedMessage = "This RSVP is locked for guest editing. Please contact us for changes.",
    onEdit,
    onSuggestNameFix,
}: {
    inviteGroup: InviteGroup;
    rsvp: RsvpResponse;
    /** For the personal link of a reply sent through a general link; left out for an ordinary invite. */
    invitePassword?: string;
    canEdit?: boolean;
    lockedMessage?: string;
    onEdit?: () => void;
    /** Sends a guest's suggested name fix; rejects when it could not be saved. Hides the names block when left out. */
    onSuggestNameFix?: (guestId: string, suggestedName: string) => Promise<string>;
}) {
    const [sentFixes, setSentFixes] = useState<Record<string, string>>({});
    const mainGuests = inviteGroup.guests.filter((guest) => !guest.isPlusOne);
    const churchAttendees = inviteGroup.guests.filter((guest) => guest.churchAttending);
    const dinnerAttendees = inviteGroup.guests.filter((guest) => guest.dinnerAttending);
    const hasDinnerInvite = inviteGroup.guests.some((guest) => guest.dinnerInvited);
    // A reply to a general link can hold requests, shown as each person's standing.
    const general = Boolean(inviteGroup.generalInviteId);
    const statuses = general ? inviteGroup.guests.flatMap(eventStatuses) : [];
    const isDeclined = general
        ? statuses.length === 0
        : churchAttendees.length === 0 && dinnerAttendees.length === 0;
    const eyebrow = isDeclined
        ? "Declined"
        : !general || statuses.some((item) => item.status === "Confirmed")
          ? "RSVPed"
          : statuses.some((item) => item.status === "Requested")
            ? "Requested"
            : "Unable to host";

    return (
        <section
            className={
                isDeclined
                    ? "rounded-xs border border-taupe/25 bg-linen/50 p-6"
                    : "rounded-xs border border-olive/30 bg-olive/5 p-6"
            }
        >
            <p
                className={`text-label font-medium uppercase tracking-[0.2em] ${
                    isDeclined ? "text-taupe" : "text-olive"
                }`}
            >
                {eyebrow}
            </p>
            <h2 className="mt-1 font-display text-3xl text-ink">{getInviteName(inviteGroup)}</h2>
            <p className="mt-2 text-small text-ink/80">
                Submitted by {rsvp.responderName} on{" "}
                {new Date(rsvp.submittedAt).toLocaleDateString()}.
            </p>

            {isDeclined ? (
                <div className="mt-6 rounded-xs border border-taupe/15 bg-ivory p-4 text-base leading-relaxed text-ink/80">
                    We&apos;re sorry you won&apos;t be able to join us. Thank you for letting us
                    know.
                </div>
            ) : general ? (
                <ul className="mt-6 divide-y divide-taupe/20 border-y border-taupe/20">
                    {inviteGroup.guests.map((guest) => {
                        const food =
                            guest.churchAttending || guest.dinnerAttending
                                ? foodSummary(guest.dinnerAttending ? guest.dinnerMeal : null, guest.dietaryPreference)
                                : "";
                        return (
                            <li key={guest.id} className="py-3">
                                <h3 className="font-display text-xl break-words text-ink">{getGuestDisplayName(guest)}</h3>
                                <EventStatusList guest={guest} />
                                {food ? <p className="text-base break-words text-taupe">{food}</p> : null}
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <div className="mt-6 grid gap-5 md:grid-cols-2">
                    <div>
                        <h3 className="font-medium text-ink">Church ceremony &amp; lunch</h3>
                        <p className="text-ink/80">{churchAttendees.length} attending</p>
                        <ul className="mt-3 space-y-2 text-small text-ink/80">
                            {churchAttendees.map((guest) => (
                                <li key={guest.id} className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium text-ink">
                                        {getGuestDisplayName(guest)}
                                    </span>
                                    {guest.isPlusOne ? (
                                        <span className="rounded-xs border border-apricot/30 bg-blush px-2 py-0 text-xs font-semibold uppercase tracking-[0.12em] text-apricot">
                                            {guest.slotType === "child" ? "Child" : "+1"}
                                        </span>
                                    ) : null}
                                    <span>
                                        — {guest.dietaryPreference || "No dietary preference"}
                                    </span>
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
                                        <span className="font-medium text-ink">
                                            {getGuestDisplayName(guest)}
                                        </span>
                                        {guest.isPlusOne ? (
                                            <span className="rounded-xs border border-apricot/30 bg-blush px-2 py-0 text-xs font-semibold uppercase tracking-[0.12em] text-apricot">
                                                {guest.slotType === "child" ? "Child" : "+1"}
                                            </span>
                                        ) : null}
                                        <span>
                                            — {guest.dinnerMeal}
                                            {guest.dietaryPreference
                                                ? `, ${guest.dietaryPreference}`
                                                : ""}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : null}
                </div>
            )}

            {onSuggestNameFix ? (
                <div className="mt-5 rounded-xs border border-taupe/15 bg-ivory p-4">
                    <h3 className="font-medium text-ink">Names on our list</h3>
                    <ul className="mt-2 divide-y divide-taupe/10">
                        {mainGuests.map((guest) => {
                            const pendingFix = sentFixes[guest.id] ?? guest.suggestedName ?? null;
                            return (
                                <li key={guest.id} className="flex items-center gap-2">
                                    <div className="min-w-0 flex-1 py-2">
                                        <span className="font-medium text-ink">{guest.name}</span>
                                        {pendingFix ? (
                                            <p className="mt-1">
                                                <NameFixTag name={pendingFix} />
                                            </p>
                                        ) : null}
                                    </div>
                                    <NameFixButton
                                        guestName={guest.name}
                                        pendingName={pendingFix}
                                        onSend={async (name) => {
                                            const saved = await onSuggestNameFix(guest.id, name);
                                            setSentFixes((current) => ({ ...current, [guest.id]: saved }));
                                        }}
                                    />
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ) : null}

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
                <p className={`text-small ${canEdit ? "text-ink/80" : "text-plum"}`}>
                    {lockedMessage}
                </p>
            </div>
            {invitePassword ? (
                <div className="mt-6">
                    <PersonalLink invitePassword={invitePassword} canChange={canEdit} />
                </div>
            ) : null}
        </section>
    );
}
