import { forwardRef } from "react";
import { siteContent } from "../../content/wedding";
import type { Invitation } from "../../lib/inviteOpening";

type InviteCardProps = Pick<Invitation, "addressee" | "events">;

/**
 * The invitation: a 5:7 card folded in half into a note card. Folded, the lower panel sits up over the
 * upper half and shows the cover ("To …"); it swings down on the crease to open (see `inviteEnvelope.css`).
 * The upper half carries the invitation, the lower half the events. Its heading takes focus once open.
 */
export const InviteCard = forwardRef<HTMLHeadingElement, InviteCardProps>(function InviteCard(
    { addressee, events },
    headingRef,
) {
    return (
        <div className="invite-sheet">
            <div className="invite-card-top invite-paper">
                <h1
                    ref={headingRef}
                    tabIndex={-1}
                    className="outline-none"
                >
                    <span className="block text-balance px-4 font-display text-lg italic leading-normal text-ink/80">
                        You are warmly invited to celebrate the wedding of
                    </span>
                    <span className="mt-1 block whitespace-nowrap font-script text-4xl leading-tight text-ink">
                        {siteContent.couple.names}
                    </span>
                </h1>
                <p className="mt-3 text-caption font-medium uppercase tracking-[0.28em] text-rose-text">
                    {siteContent.couple.weekdayLabel} · {siteContent.couple.dateLabel}
                </p>
            </div>

            <div className="invite-card-panel">
                <ul className="invite-card-bottom invite-paper">
                    {events.map((event) => (
                        <li key={event.id}>
                            <p className="text-caption font-medium uppercase tracking-[0.24em] text-sage-text">{event.label}</p>
                            <p className="mt-1 font-display text-xl leading-snug text-ink">{event.venueName}</p>
                            <p className="text-base leading-normal text-ink/70">
                                {event.startTime} – {event.endTime}
                            </p>
                        </li>
                    ))}
                </ul>
                <div className="invite-card-cover">
                    <p className="font-display text-lg italic text-ink/70">To</p>
                    <p className="mt-1 text-balance px-6 font-script text-3xl leading-tight text-ink">{addressee}</p>
                </div>
            </div>
        </div>
    );
});
