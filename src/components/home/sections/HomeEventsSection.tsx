import { clsx } from "clsx";
import { EventCard } from "../../EventCard";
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
            className="bg-butter py-20"
        >
            <div className="section-shell">
                <div className="reveal mb-10 text-center">
                    <p className="text-label uppercase tracking-[0.12em] text-apricot">
                        {siteConfig.couple.weekdayLabel}, {siteConfig.couple.dateLabel}
                    </p>
                    <h2 className="mt-2 font-script text-4xl leading-tight md:text-6xl text-olive-mid">The Celebration</h2>
                </div>
                <div className={clsx("grid gap-12", events.length > 1 && "lg:grid-cols-2")}>
                    {events.map((event) => (
                        <EventCard
                            key={event.id}
                            event={event}
                        />
                    ))}
                </div>
            </div>
        </section>
    );
}
