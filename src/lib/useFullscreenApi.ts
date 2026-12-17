import { useEffect, useRef } from "react";
import type { RefObject } from "react";

/**
 * Asks the browser to fullscreen `ref` while `active`, hiding the address and navigation bars where the
 * Fullscreen API exists. Browsers without it (iOS Safari on iPhone) or that reject the request keep the
 * CSS fixed layout as the fallback. A native exit (swipe, system back) calls `onNativeExit` so React state follows.
 */
export function useFullscreenApi(
    ref: RefObject<HTMLElement | null>,
    active: boolean,
    onNativeExit: () => void,
) {
    const onNativeExitRef = useRef(onNativeExit);

    useEffect(() => {
        onNativeExitRef.current = onNativeExit;
    }, [onNativeExit]);

    useEffect(() => {
        const element = ref.current;
        if (!active || !element || typeof element.requestFullscreen !== "function") return;

        const handleChange = () => {
            if (!document.fullscreenElement) onNativeExitRef.current();
        };

        document.addEventListener("fullscreenchange", handleChange);

        try {
            Promise.resolve(element.requestFullscreen()).catch(() => {
                // Rejected (no user gesture, policy): the CSS fullscreen layout stays in place.
            });
        } catch {
            // Synchronous throw on very old engines: same fallback.
        }

        return () => {
            document.removeEventListener("fullscreenchange", handleChange);
            if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
                Promise.resolve(document.exitFullscreen()).catch(() => {});
            }
        };
    }, [active, ref]);
}
