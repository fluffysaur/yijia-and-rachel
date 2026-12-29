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
            className="relative w-full max-w-72"
            onBlur={(blurEvent) => {
                if (!isSheet && !wrapperRef.current?.contains(blurEvent.relatedTarget as Node | null)) setOpen(false);
            }}
        >
            <Button
                ref={triggerRef}
                type="button"
                variant="primary"
                className="w-full max-sm:px-4"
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
                popoverClassName="paper-grain absolute left-1/2 top-full z-20 mt-2 w-full -translate-x-1/2 shadow-[0_12px_32px_rgba(51,43,39,0.14)] sm:w-80"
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

export function EventCard({ event, partLabel }: { event: EventDetails; partLabel?: string }) {
    return (
        <article className="mx-auto flex w-full max-w-lg min-w-0 flex-col text-center lg:row-span-9 lg:grid lg:grid-rows-subgrid">
            <p className="reveal text-label uppercase tracking-[0.12em] text-apricot">{partLabel ?? event.label}</p>
            {/* A reveal or z-index on a parent would stop the drawing blending into the paper. */}
            <img
                {...artwork[event.id]}
                alt=""
                loading="lazy"
                className="reveal mx-auto mb-6 mt-3 h-48 w-auto mix-blend-multiply"
            />
            <h3 className="reveal reveal-delay-1 wrap-break-word text-balance text-2xl text-olive md:text-3xl">
                {event.title}
            </h3>
            <p className="reveal reveal-delay-1 mx-auto mt-4 w-full max-w-72 self-center border-y border-olive/25 px-5 py-2 text-2xl text-olive">
                {event.startTime} – {event.endTime}
            </p>
            <p data-testid="event-venue" className="reveal reveal-delay-1 mt-4 wrap-break-word text-body-lg text-ink">
                {event.venueName}
            </p>
            <p className="reveal reveal-delay-1 wrap-break-word text-base leading-relaxed text-ink/80">
                {event.address}
            </p>
            <p className="reveal reveal-delay-1 mt-4 wrap-break-word text-balance text-base leading-relaxed text-ink/80">
                {event.description}
            </p>
            <p className="reveal reveal-delay-1 mt-4 wrap-break-word text-base leading-relaxed text-ink/80">
                <span className="block text-label uppercase tracking-[0.12em] text-taupe">Attire</span>
                {event.attire}
            </p>
            {/* Raised while its calendar menu is open, so the menu covers what is below. */}
            <div className="reveal reveal-delay-1 relative mt-6 flex flex-col items-center gap-2 has-[[aria-expanded=true]]:z-10">
                <CalendarMenu event={event} />
                <LinkButton
                    href={event.mapUrl}
                    variant="secondary"
                    className="whitespace-nowrap"
                    target="_blank"
                    rel="noreferrer"
                >
                    <MapPin size={16} />
                    Directions
                </LinkButton>
            </div>
        </article>
    );
}
