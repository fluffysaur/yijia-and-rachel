import { useRef, useState } from "react";
import {
    arrivedPercent,
    eventReplyRatio,
    eventResponseTally,
    inviteResponseTally,
    type ResponseTally,
} from "../../../lib/adminSummary";
import { prefersReducedMotion } from "../../../lib/reducedMotion";
import type { AdminEventSummary, AdminSummary } from "../../../types/rsvp";
import { AdminMealCounts } from "./AdminMealCounts";

const cardClass =
    "relative rounded-xs border border-taupe/15 bg-white/95 p-6 shadow-xs before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10 sm:p-8";
const eyebrowClass = "text-xs font-medium uppercase tracking-[0.16em] text-taupe whitespace-nowrap";
const figureClass = "font-display text-ink lining-nums tabular-nums";

type Stat = { label: string; value: number | string; note?: string; muted?: boolean };

type SummaryCardProps = {
    title: string;
    tally: ResponseTally;
    /** Singular noun for the total, e.g. "invited". */
    totalNoun: string;
    stats: Stat[];
    progress: { ratio: number; caption: string };
    className?: string;
};

function SummaryCard({ title, tally, totalNoun, stats, progress, className = "" }: SummaryCardProps) {
    const percent = Math.round(progress.ratio * 100);
    return (
        <article className={`${cardClass} ${className}`}>
            <h2 className="font-display text-2xl text-ink">{title}</h2>
            <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-end">
                <div className="sm:flex-1">
                    <p className={eyebrowClass}>Responses</p>
                    <p className="mt-2 flex items-baseline gap-2">
                        <span className={`text-6xl leading-none ${figureClass}`}>{tally.responded}</span>
                        <span className="text-base text-ink/80 lining-nums tabular-nums">
                            / {tally.total} {totalNoun}
                        </span>
                    </p>
                </div>
                <dl className="flex divide-x divide-taupe/15 border-t border-taupe/15 pt-4 sm:border-t-0 sm:border-l sm:pt-0">
                    {stats.map((stat) => (
                        <div key={stat.label} className="px-6 first:pl-0 sm:first:pl-6">
                            <dt className={eyebrowClass}>{stat.label}</dt>
                            <dd className={`mt-2 text-4xl leading-none ${figureClass} ${stat.muted ? notComingClass : ""}`}>
                                {stat.value}
                            </dd>
                            {stat.note && (
                                <dd className="mt-2 text-xs text-taupe lining-nums tabular-nums">{stat.note}</dd>
                            )}
                        </div>
                    ))}
                </dl>
            </div>
            <div className="mt-6">
                <div
                    className="h-0.5 bg-taupe/15"
                    role="progressbar"
                    aria-label={`${title} replies`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                >
                    <div className="h-full bg-ink/80" style={{ width: `${percent}%` }} />
                </div>
                <p className="mt-2 text-xs text-taupe lining-nums tabular-nums">{progress.caption}</p>
            </div>
        </article>
    );
}

const notComingClass = "text-taupe";

function eventCaption(event: AdminEventSummary) {
    const answered = event.attending + event.declined;
    return `${answered} of ${answered + event.awaiting} replies in`;
}

export function AdminSummaryCards({
    summary,
    churchCheckedIn,
    dinnerCheckedIn,
}: {
    summary: AdminSummary;
    churchCheckedIn: number;
    dinnerCheckedIn: number;
}) {
    const { repliedGroups, totalInviteGroups, church, dinner } = summary;
    const invites = inviteResponseTally(summary);
    const events = [
        { title: "Church", event: church, arrived: churchCheckedIn },
        { title: "Dinner", event: dinner, arrived: dinnerCheckedIn },
    ];
    const cardNames = ["Invites", "Church", "Dinner", "Dinner meals"];
    const trackRef = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(0);
    // Below lg every card is one swipe stop; from lg up the track is a plain grid.
    const slideClass = "w-[85%] shrink-0 snap-start lg:w-auto";

    const syncActive = () => {
        const track = trackRef.current;
        const first = track?.firstElementChild as HTMLElement | null;
        if (!track || !first) return;
        const stride = first.offsetWidth + 16;
        setActive(Math.min(cardNames.length - 1, Math.max(0, Math.round(track.scrollLeft / stride))));
    };

    const goTo = (index: number) => {
        const track = trackRef.current;
        const card = track?.children[index] as HTMLElement | undefined;
        if (!track || !card) return;
        track.scrollTo({
            left: card.offsetLeft - track.offsetLeft,
            behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
    };

    return (
        <section id="summary" aria-label="Summary" className="scroll-mt-24">
            <div
                ref={trackRef}
                onScroll={syncActive}
                className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-2 lg:overflow-visible lg:pb-0"
                style={{ scrollbarWidth: "none" }}
            >
                <SummaryCard
                    className={`${slideClass} lg:col-span-2`}
                    title="Invites"
                    tally={invites}
                    totalNoun="invites"
                    stats={[
                        { label: "Coming", value: invites.coming },
                        { label: "Not coming", value: invites.declined, muted: true },
                    ]}
                    progress={{
                        ratio: totalInviteGroups === 0 ? 0 : repliedGroups / totalInviteGroups,
                        caption: `${totalInviteGroups - repliedGroups} invites yet to reply`,
                    }}
                />
                {events.map(({ title, event, arrived }) => {
                    const percent = arrivedPercent(arrived, event.attending);
                    return (
                        <SummaryCard
                            key={title}
                            className={slideClass}
                            title={title}
                            tally={eventResponseTally(event)}
                            totalNoun="invited"
                            stats={[
                                { label: "Coming", value: event.attending },
                                {
                                    label: "Arrived",
                                    value: percent === null ? "\u2014" : `${percent}%`,
                                    note: `${arrived} of ${event.attending} attending`,
                                },
                            ]}
                            progress={{ ratio: eventReplyRatio(event), caption: eventCaption(event) }}
                        />
                    );
                })}
                <AdminMealCounts summary={summary} className={`${slideClass} lg:col-span-2`} />
            </div>
            <div className="mt-2 flex justify-center lg:hidden" role="group" aria-label="Summary cards">
                {cardNames.map((name, index) => (
                    <button
                        key={name}
                        type="button"
                        aria-label={`Show ${name} card`}
                        aria-current={index === active ? "true" : undefined}
                        onClick={() => goTo(index)}
                        className="group flex size-6 items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        <span
                            className={`size-2 rounded-full ${index === active ? "bg-ink/80" : "bg-taupe/30"}`}
                        />
                    </button>
                ))}
            </div>
        </section>
    );
}
