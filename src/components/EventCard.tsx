import { useEffect, useId, useRef, useState } from "react";
import { CalendarPlus, ChevronDown, MapPin } from "lucide-react";
import { clsx } from "clsx";
import type { EventDetails } from "../types/wedding";
import { googleCalendarUrl, icsCalendarDataUrl } from "../lib/calendar";
import { Button, LinkButton } from "./Button";
import { DropdownSurface } from "./DropdownSurface";
import { useIsSheet } from "../lib/useIsSheet";

const menuRowClass =
    "flex min-h-11 items-center px-4 py-2 text-small text-ink transition-colors duration-300 hover:bg-cream/60 focus-visible:bg-cream/60";

function CalendarMenu({ event }: { event: EventDetails }) {
    const [open, setOpen] = useState(false);
    const menuId = useId();
    const wrapperRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const isSheet = useIsSheet();

    useEffect(() => {
        // The bottom sheet is a modal portal that handles its own Escape, focus and backdrop.
        if (!open || isSheet) return;

        const handleKeyDown = (keyEvent: KeyboardEvent) => {
            if (keyEvent.key !== "Escape") return;
            setOpen(false);
            triggerRef.current?.focus();
        };
        const handlePointerDown = (pointerEvent: MouseEvent) => {
            if (!wrapperRef.current?.contains(pointerEvent.target as Node)) setOpen(false);
        };

        document.addEventListener("keydown", handleKeyDown);
        document.addEventListener("mousedown", handlePointerDown);
        return () => {
            document.removeEventListener("keydown", handleKeyDown);
            document.removeEventListener("mousedown", handlePointerDown);
        };
    }, [open, isSheet]);

    const closeAndRefocus = () => {
        setOpen(false);
        triggerRef.current?.focus();
    };

    return (
        <div
            ref={wrapperRef}
            className="relative w-full sm:w-auto"
            onBlur={(blurEvent) => {
                if (!isSheet && !wrapperRef.current?.contains(blurEvent.relatedTarget as Node | null)) setOpen(false);
            }}
        >
            <Button
                ref={triggerRef}
                type="button"
                variant="primary"
                className="w-full max-sm:px-4 sm:w-auto"
                aria-expanded={open}
                aria-controls={menuId}
                onClick={() => setOpen((value) => !value)}
            >
                <CalendarPlus size={16} className="shrink-0" />
                Add to calendar
                <ChevronDown
                    size={16}
                    className={clsx("shrink-0 transition-transform duration-300", open && "rotate-180")}
                />
            </Button>
            <DropdownSurface
                open={open}
                onClose={closeAndRefocus}
                title="Add to calendar"
                id={menuId}
                popoverClassName="absolute left-0 top-full z-20 mt-1 w-full border border-taupe/20 bg-white shadow-xs sm:w-80"
            >
                <ul>
                    <li>
                        <a
                            href={googleCalendarUrl(event)}
                            target="_blank"
                            rel="noreferrer"
                            className={menuRowClass}
                            onClick={closeAndRefocus}
                        >
                            Google Calendar
                        </a>
                    </li>
                    <li className="border-t border-taupe/15">
                        <a
                            href={icsCalendarDataUrl(event)}
                            download={`yijia-rachel-${event.id}.ics`}
                            className={menuRowClass}
                            onClick={closeAndRefocus}
                        >
                            Apple, Outlook &amp; others (.ics file)
                        </a>
                    </li>
                </ul>
            </DropdownSurface>
        </div>
    );
}

export function EventCard({ event }: { event: EventDetails }) {
    return (
        <article className="reveal relative flex flex-col border border-taupe/20 bg-white shadow-xs before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10 has-[[aria-expanded=true]]:z-10 lg:grid lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="relative h-40 border-b border-taupe/15 bg-cream lg:order-last lg:h-auto lg:border-b-0 lg:border-l">
                <iframe
                    title={`${event.title} map`}
                    src={event.mapEmbedUrl}
                    className="absolute inset-0 size-full border-0"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    allowFullScreen
                />
            </div>
            <div className="p-6 md:p-10">
                <div className="mb-6">
                    <p className="text-label uppercase tracking-[0.24em] text-rose-text font-medium">
                        {event.label}
                    </p>
                    <h3 className="mt-2 font-display text-4xl text-ink">{event.title}</h3>
                </div>
                <p className="text-ink/80 leading-relaxed">{event.description}</p>
                <dl className="mt-6 grid gap-4 text-small">
                    <div>
                        <dt className="font-semibold text-ink">Time</dt>
                        <dd className="text-ink/75 mt-0.5">
                            {event.startTime} - {event.endTime}
                        </dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-ink">Venue</dt>
                        <dd className="text-ink/75 mt-0.5">{event.venueName}</dd>
                        <dd className="text-ink/75">{event.address}</dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-ink">Suggested attire</dt>
                        <dd className="text-ink/75 mt-0.5">{event.attire}</dd>
                    </div>
                </dl>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                    <CalendarMenu event={event} />
                    <LinkButton
                        href={event.mapUrl}
                        variant="secondary"
                        className="w-full whitespace-nowrap sm:w-auto"
                        target="_blank"
                        rel="noreferrer"
                    >
                        <MapPin size={16} />
                        Directions
                    </LinkButton>
                </div>
            </div>
        </article>
    );
}
