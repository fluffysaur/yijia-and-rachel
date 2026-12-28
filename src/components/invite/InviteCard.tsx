import { forwardRef } from "react";
import { clsx } from "clsx";
import { siteConfig } from "../../content/siteConfig";
import type { Invitation } from "../../lib/inviteOpening";

type InviteCardProps = Pick<Invitation, "addressee" | "events">;

const inviteEventLabels: Record<string, string> = {
    ceremony: "Church Ceremony",
    dinner: "Dinner Banquet",
};

function BotanicalCornerSprig({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 48 48"
            fill="none"
            stroke="currentColor"
            strokeWidth={1}
            strokeLinecap="round"
            aria-hidden="true"
            className={clsx("pointer-events-none absolute size-10 text-olive-mid/25", className)}
        >
            <path d="M6 42 C10 26, 20 14, 38 7" />
            <path d="M14 25 C10 20, 10 14, 15 12 C18 16, 17 21, 14 25 Z" />
            <path d="M22 17 C25 22, 31 22, 34 18 C30 14, 25 14, 22 17 Z" />
            <path d="M11 33 C7 31, 5 26, 8 23 C12 26, 13 30, 11 33 Z" />
            <path d="M27 12 C27 8, 30 5, 34 5 C34 9, 31 12, 27 12 Z" />
        </svg>
    );
}

function LeafStemDivider() {
    return (
        <svg
            width={64}
            height={16}
            viewBox="0 0 64 16"
            fill="none"
            stroke="currentColor"
            strokeWidth={1}
            strokeLinecap="round"
            aria-hidden="true"
            className="h-4 w-16 text-apricot/60"
        >
            <path
                d="M6 8 H58"
                strokeOpacity={0.55}
            />
            <path d="M32 8 C29 4, 25 4, 24 7 C27 9, 30 9, 32 8 Z" />
            <path d="M32 8 C35 12, 39 12, 40 9 C37 7, 34 7, 32 8 Z" />
        </svg>
    );
}

function splitCoupleNames(names: string): [string, string] | null {
    const parts = names.split(" & ");
    if (parts.length !== 2) return null;
    return [parts[0], parts[1]];
}

/**
 * The invitation: a 9:14 card folded in half into a note card. Folded, the lower panel sits up over the
 * upper half and shows the cover ("To …"); it swings down on the crease to open (see `inviteEnvelope.css`).
 * The upper half carries the invitation, the lower half the events. Its heading takes focus once open.
 */
export const InviteCard = forwardRef<HTMLHeadingElement, InviteCardProps>(function InviteCard(
    { addressee, events },
    headingRef,
) {
    const partnerNames = splitCoupleNames(siteConfig.couple.names);

    return (
        <div className="invite-sheet">
            <div className="invite-card-top invite-paper">
                <BotanicalCornerSprig className="top-3 left-3" />
                <h1
                    ref={headingRef}
                    tabIndex={-1}
                    className="outline-none"
                >
                    <span className="block pl-[0.2em] text-caption font-medium uppercase tracking-[0.2em] text-ink/60">
                        You are warmly invited
                    </span>
                    {partnerNames ? (
                        <span className="mt-6 mb-3 flex flex-col items-center">
                            <span className="block -translate-x-3 font-script text-[2.75rem] leading-none text-ink">
                                {partnerNames[0]}
                            </span>{" "}
                            <span className="-my-1 block font-display text-xl italic leading-none text-apricot">
                                &amp;
                            </span>{" "}
                            <span className="block translate-x-3 font-script text-[2.75rem] leading-none text-ink">
                                {partnerNames[1]}
                            </span>
                        </span>
                    ) : (
                        <span className="mt-4 block font-script text-[2.75rem] leading-tight text-ink">
                            {siteConfig.couple.names}
                        </span>
                    )}
                </h1>
                <div className="flex items-center justify-center gap-3">
                    <span
                        aria-hidden="true"
                        className="h-px w-4 bg-bloom-coral/55"
                    />
                    <p className="whitespace-nowrap pl-[0.04em] font-display text-base font-medium tracking-[0.04em] text-apricot">
                        {siteConfig.couple.weekdayLabel}, {siteConfig.couple.dateLabel}
                    </p>
                    <span
                        aria-hidden="true"
                        className="h-px w-4 bg-bloom-coral/55"
                    />
                </div>
            </div>

            <div className="invite-card-panel">
                <div className="invite-card-bottom invite-paper">
                    <BotanicalCornerSprig className="right-3 bottom-3 rotate-180" />
                    <ul className="m-0 flex list-none flex-col items-center gap-5 p-0">
                        {events.map((event, index) => (
                            <li
                                key={event.id}
                                className="flex flex-col items-center gap-5"
                            >
                                {index > 0 && <LeafStemDivider />}
                                <div className="flex flex-col items-center">
                                    <p className="pl-[0.2em] text-caption font-semibold uppercase tracking-[0.2em] text-olive">
                                        {inviteEventLabels[event.id] ?? event.label}
                                    </p>
                                    <p className="mt-1 text-balance font-display text-xl font-medium leading-snug text-ink">
                                        {event.venueName}
                                    </p>
                                    <p className="mt-1 text-caption tabular-nums tracking-[0.06em] text-ink/60">
                                        {event.startTime} – {event.endTime}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="invite-card-cover">
                    <BotanicalCornerSprig className="top-3 left-3" />
                    <BotanicalCornerSprig className="right-3 bottom-3 rotate-180" />
                    <p className="font-display text-lg italic text-ink/70">To</p>
                    <p className="mt-1 text-balance font-script text-3xl leading-tight text-ink">{addressee}</p>
                </div>
            </div>
        </div>
    );
});
