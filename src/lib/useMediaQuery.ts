import { useSyncExternalStore } from "react";

/** Subscribes to a CSS media query. Reports false where `matchMedia` is missing (tests, old in-app browsers). */
export function useMediaQuery(query: string): boolean {
    return useSyncExternalStore(
        (onChange) => {
            if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
                return () => {};
            }
            const list = window.matchMedia(query);
            list.addEventListener("change", onChange);
            return () => list.removeEventListener("change", onChange);
        },
        () =>
            typeof window !== "undefined" && typeof window.matchMedia === "function"
                ? window.matchMedia(query).matches
                : false,
        () => false,
    );
}
