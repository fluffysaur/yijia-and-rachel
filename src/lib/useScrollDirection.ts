import { useEffect, useState } from "react";
import type { RefObject } from "react";

/**
 * True while a bar should be tucked away: scrolling down hides it, and it returns once the reader
 * has scrolled back up by `revealAfter` px (or reached the top). Always false while `enabled` is false.
 */
export function useScrollHidden(
    ref: RefObject<HTMLElement | null>,
    enabled: boolean,
    revealAfter = 24,
) {
    const [hidden, setHidden] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (!enabled || !element) return;

        let lastTop = element.scrollTop;
        let upTravel = 0;

        const handleScroll = () => {
            const top = element.scrollTop;
            const delta = top - lastTop;
            lastTop = top;

            if (top <= 0) {
                upTravel = 0;
                setHidden(false);
            } else if (delta > 0) {
                upTravel = 0;
                setHidden(true);
            } else if (delta < 0) {
                upTravel -= delta;
                if (upTravel >= revealAfter) setHidden(false);
            }
        };

        element.addEventListener("scroll", handleScroll, { passive: true });
        return () => {
            element.removeEventListener("scroll", handleScroll);
            setHidden(false);
        };
    }, [enabled, ref, revealAfter]);

    return enabled && hidden;
}
