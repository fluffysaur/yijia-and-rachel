import { Fragment } from "react";
import { clsx } from "clsx";
import { EventCard } from "../../EventCard";
import { FlowerDivider } from "../FlowerDivider";
import { useViewRole } from "../../admin/AdminSiteViewContext";
import { useReadyContent } from "../../content/ContentContext";
import { siteConfig } from "../../../content/siteConfig";
import { eventsForSession } from "../../../lib/access";

export function HomeEventsSection() {
    const role = useViewRole();
    const { content } = useReadyContent();
    const events = eventsForSession(content, role);

    return (
        <section
            id="events"
            className="py-16 md:py-20"
        >
            <FlowerDivider number={1} />
            <div className="section-shell">
                <div className="reveal mb-10 text-center md:mb-14">
                    <p className="text-label uppercase tracking-[0.12em] text-apricot">
                        {siteConfig.couple.weekdayLabel}, {siteConfig.couple.dateLabel}
                    </p>
                    <h2 className="mt-2 font-script text-4xl leading-tight text-olive-mid md:text-section">The Celebration</h2>
                </div>
                <div
                    className={clsx(
                        "grid gap-12",
                        events.length > 1 && "lg:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] lg:gap-x-12 lg:gap-y-0",
                    )}
                >
                    {events.map((event, index) => (
                        <Fragment key={event.id}>
                            {index > 0 ? (
                                <div
                                    aria-hidden="true"
                                    className="mx-auto h-px w-24 bg-olive/30 lg:my-4 lg:row-span-9 lg:h-auto lg:w-px lg:self-stretch"
                                />
                            ) : null}
                            <EventCard
                                event={event}
                                partLabel={
                                    events.length > 1
                                        ? `Part ${index === 0 ? "I" : "II"} · ${event.label}`
                                        : undefined
                                }
                            />
                        </Fragment>
                    ))}
                </div>
            </div>
        </section>
    );
}
