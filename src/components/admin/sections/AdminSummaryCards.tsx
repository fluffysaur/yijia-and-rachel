import { arrivedPercent, eventReplyRatio } from "../../../lib/adminSummary";
import type { AdminEventSummary, AdminSummary } from "../../../types/rsvp";

const cardClass =
    "relative rounded-xs border border-taupe/15 bg-white/95 p-6 shadow-xs before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10 sm:p-8";
const eyebrowClass = "text-xs font-medium uppercase tracking-[0.16em] text-taupe whitespace-nowrap";
const figureClass = "font-display text-ink lining-nums tabular-nums";

type Stat = { label: string; value: number | string; note?: string };

type SummaryCardProps = {
    title: string;
    headline: Stat;
    /** Line under the headline figure, e.g. "of 415 invited". */
    context: string;
    stats: Stat[];
    progress: { ratio: number; caption: string };
    className?: string;
};

function SummaryCard({ title, headline, context, stats, progress, className = "" }: SummaryCardProps) {
    const percent = Math.round(progress.ratio * 100);
    return (
        <article className={`${cardClass} ${className}`}>
            <h2 className="font-display text-2xl text-ink">{title}</h2>
            <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-end">
                <div className="sm:flex-1">
                    <p className={eyebrowClass}>{headline.label}</p>
                    <p className={`mt-2 text-6xl leading-none ${figureClass}`}>{headline.value}</p>
                    <p className="mt-2 text-base text-ink/80">{context}</p>
                </div>
                <dl className="flex divide-x divide-taupe/15 border-t border-taupe/15 pt-4 sm:border-t-0 sm:border-l sm:pt-0">
                    {stats.map((stat) => (
                        <div key={stat.label} className="px-6 first:pl-0 sm:first:pl-6">
                            <dt className={eyebrowClass}>{stat.label}</dt>
                            <dd className={`mt-2 text-4xl leading-none ${figureClass}`}>{stat.value}</dd>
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
    const { totalInviteGroups, repliedGroups, declinedGroups, church, dinner } = summary;
    const events = [
        { title: "Church", event: church, arrived: churchCheckedIn },
        { title: "Dinner", event: dinner, arrived: dinnerCheckedIn },
    ];

    return (
        <section id="summary" className="grid gap-4 scroll-mt-24 lg:grid-cols-2">
            <SummaryCard
                className="lg:col-span-2"
                title="Invite Groups"
                headline={{ label: "Replied", value: repliedGroups }}
                context={`of ${totalInviteGroups} groups`}
                stats={[{ label: "Declined", value: declinedGroups }]}
                progress={{
                    ratio: totalInviteGroups === 0 ? 0 : repliedGroups / totalInviteGroups,
                    caption: `${totalInviteGroups - repliedGroups} groups yet to reply`,
                }}
            />
            {events.map(({ title, event, arrived }) => {
                const percent = arrivedPercent(arrived, event.attending);
                return (
                    <SummaryCard
                        key={title}
                        title={title}
                        headline={{ label: "Attending", value: event.attending }}
                        context={`of ${event.invited} invited`}
                        stats={[
                            { label: "Declined", value: event.declined },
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
        </section>
    );
}
