import { forwardRef } from "react";
import tablescape from "../../assets/art-tablescape.webp";
import { siteConfig } from "../../content/siteConfig";
import type { Invitation } from "../../lib/inviteOpening";
import { Monogram } from "./Monogram";

type InviteCardProps = Pick<Invitation, "addressee" | "events">;

const inviteEventLabels: Record<string, string> = {
    ceremony: "Church Ceremony",
    dinner: "Dinner Banquet",
};

/**
 * The invitation: a 9:14 card folded in half into a note card. Folded, the lower panel sits up over the
 * upper half and shows the cover ("To …"); it swings down on the crease to open (see `inviteEnvelope.css`).
 * The upper half carries the drawing, the names and the date, the lower half the events. Its heading takes focus once open.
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
                    className="flex flex-col items-center outline-none"
                >
                    <span className="block pl-[0.2em] text-caption uppercase tracking-[0.2em] text-olive">
                        You are warmly invited
                    </span>{" "}
                    <img
                        src={tablescape}
                        alt=""
                        width={836}
                        height={518}
                        className="mt-2 h-auto w-2/5 mix-blend-multiply min-[360px]:w-1/2"
                    />
                    <span className="mt-1 block whitespace-nowrap font-script text-[2.25rem] leading-tight text-olive-mid min-[360px]:text-[2.75rem]">
                        {siteConfig.couple.names}
                    </span>
                </h1>
                <p className="whitespace-nowrap font-display text-base tracking-[0.04em] text-apricot">
                    {siteConfig.couple.weekdayLabel}, {siteConfig.couple.dateLabel}
                </p>
            </div>

            <div className="invite-card-panel">
                <div className="invite-card-bottom invite-paper">
                    <ul className="m-0 flex list-none flex-col items-center gap-2 p-0 min-[360px]:gap-5">
                        {events.map((event, index) => (
                            <li
                                key={event.id}
                                className="flex flex-col items-center gap-2 min-[360px]:gap-5"
                            >
                                {index > 0 && (
                                    <span
                                        aria-hidden="true"
                                        className="h-px w-8 bg-olive/30"
                                    />
                                )}
                                <div className="flex flex-col items-center">
                                    <p className="pl-[0.2em] text-caption uppercase tracking-[0.2em] text-olive">
                                        {inviteEventLabels[event.id] ?? event.label}
                                    </p>
                                    <p className="mt-1 text-balance font-display text-xl leading-snug text-ink">
                                        {event.venueName}
                                    </p>
                                    <p className="mt-1 text-caption tabular-nums tracking-[0.06em] text-taupe">
                                        {event.startTime} – {event.endTime}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="invite-card-cover">
                    {addressee ? (
                        <>
                            <p className="font-display text-lg text-taupe">To</p>
                            <p className="mt-1 max-w-full text-balance wrap-break-word font-display text-2xl leading-snug text-ink">{addressee}</p>
                        </>
                    ) : (
                        // A general link has no name to write on the card.
                        <Monogram className="size-16 bg-olive" />
                    )}
                </div>
            </div>
        </div>
    );
});
