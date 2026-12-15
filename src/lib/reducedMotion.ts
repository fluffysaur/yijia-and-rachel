/** True when the visitor asked for less motion. Safe where `matchMedia` is missing (tests, old in-app browsers). */
export function prefersReducedMotion(): boolean {
    return typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
        : false;
}
