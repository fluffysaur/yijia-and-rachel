import { useEffect, useId, useRef, useState } from "react";
import { CalendarPlus, ChevronDown, MapPin } from "lucide-react";
import { clsx } from "clsx";
import cake from "../assets/art-cake.webp";
import chapel from "../assets/art-chapel.webp";
import type { EventDetails } from "../types/wedding";
import { googleCalendarUrl, icsCalendarDataUrl } from "../lib/calendar";
import { Button, LinkButton } from "./Button";
import { DropdownSurface } from "./DropdownSurface";
import { useIsSheet } from "../lib/useIsSheet";

const menuRowClass =
    "flex min-h-11 items-center px-4 py-2 text-small text-ink transition-colors duration-300 hover:bg-linen/60 focus-visible:bg-linen/60";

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

const artwork = {
    ceremony: { src: chapel, width: 473, height: 593 },
    dinner: { src: cake, width: 571, height: 522 },
};

export function EventCard({ event }: { event: EventDetails }) {
    const [mapOpen, setMapOpen] = useState(false);
    const mapId = useId();

    return (
        <article className="min-w-0 text-center not-first:border-t not-first:border-olive/15 not-first:pt-12 lg:not-first:border-t-0 lg:not-first:pt-0">
            {/* A reveal or z-index on a parent would stop the drawing blending into the paper. */}
            <img
                {...artwork[event.id]}
                alt=""
                loading="lazy"
                className="reveal mx-auto h-48 w-auto mix-blend-multiply"
            />
            {/* Raised while its calendar menu is open, so the menu covers what is below. */}
            <div className="reveal reveal-delay-1 relative mx-auto mt-6 max-w-lg has-[[aria-expanded=true]]:z-10">
                <p className="text-label uppercase tracking-[0.12em] text-apricot">{event.label}</p>
                <h3 className="mt-2 wrap-break-word text-2xl text-olive md:text-3xl">{event.title}</h3>
                <dl className="mt-4 grid gap-4 text-base leading-relaxed text-ink/80 *:min-w-0">
                    <div>
                        <dt className="sr-only">Time</dt>
                        <dd className="text-body-lg text-olive">
                            {event.startTime} – {event.endTime}
                        </dd>
                    </div>
                    <div>
                        <dt className="sr-only">Venue</dt>
                        <dd data-testid="event-venue" className="wrap-break-word text-body-lg text-ink">
                            {event.venueName}
                        </dd>
                        <dd className="wrap-break-word">{event.address}</dd>
                    </div>
                    <div>
                        <dt className="sr-only">About</dt>
                        <dd className="wrap-break-word">{event.description}</dd>
                    </div>
                    <div>
                        <dt className="text-label uppercase tracking-[0.12em] text-taupe">Attire</dt>
                        <dd className="wrap-break-word">{event.attire}</dd>
                    </div>
                </dl>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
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
                <Button
                    type="button"
                    variant="ghost"
                    className="mt-3 w-full sm:w-auto"
                    aria-expanded={mapOpen}
                    aria-controls={mapId}
                    onClick={() => setMapOpen((value) => !value)}
                >
                    {mapOpen ? "Hide map" : "Show map"}
                    <ChevronDown
                        size={16}
                        className={clsx("shrink-0 transition-transform duration-300", mapOpen && "rotate-180")}
                    />
                </Button>
                <div id={mapId}>
                    {/* Google is contacted only once a guest asks for the map. */}
                    {mapOpen && (
                        <iframe
                            title={`${event.title} map`}
                            src={event.mapEmbedUrl}
                            className="mt-3 h-64 w-full border border-olive/15 bg-linen p-2"
                            referrerPolicy="no-referrer-when-downgrade"
                            allowFullScreen
                        />
                    )}
                </div>
            </div>
        </article>
    );
}
