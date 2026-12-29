// Where one person on a reply to a general link stands, event by event.
import { eventStatuses, longEventNames } from "../../lib/generalReplyForm";
import type { InviteGuest } from "../../types/rsvp";

const tones = { Confirmed: "text-ink", Requested: "text-apricot", "Unable to host": "text-plum" };

export function EventStatusList({ guest }: { guest: InviteGuest }) {
    const statuses = eventStatuses(guest);
    if (!statuses.length) return <p className="text-base text-taupe">Not coming</p>;
    return (
        <dl className="text-base">
            {statuses.map(({ event, status }) => (
                <div key={event} className="flex flex-wrap justify-between gap-x-3">
                    <dt className="text-ink">{longEventNames[event]}</dt>
                    <dd className={tones[status]}>{status}</dd>
                </div>
            ))}
        </dl>
    );
}
