import { EventCard } from "../../EventCard";
import { useViewRole } from "../../admin/AdminSiteViewContext";
import { useReadyContent } from "../../content/ContentContext";
import { eventsForSession } from "../../../lib/access";

export function HomeEventsSection() {
    const role = useViewRole();
    const { content } = useReadyContent();
    const events = eventsForSession(content, role);

    return (
        <section
            id="events"
            className="bg-cream/35 py-20"
        >
            <div className="section-shell">
                <div className="reveal mb-10 max-w-2xl">
                    <p className="text-label uppercase tracking-[0.24em] text-rose-text font-medium">The day</p>
                    <h2 className="mt-2 font-display text-5xl">Wedding Details</h2>
                    <p className="mt-4 text-ink/80 text-base">Time, location, dress code, and directions for our special day.</p>
                </div>
                <div className="grid gap-8">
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
