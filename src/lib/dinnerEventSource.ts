import { siteContent } from "../content/wedding";
import type { EventDetails } from "../types/wedding";

/**
 * TEMPORARY: the one place that finds the dinner event for invite messages.
 * Issue #40 moves dinner details into the login session (session.dinnerEvent);
 * when it merges, change only this function.
 */
export function getDinnerEvent(): EventDetails | null {
    return siteContent.events.find((event) => event.id === "dinner") ?? null;
}
