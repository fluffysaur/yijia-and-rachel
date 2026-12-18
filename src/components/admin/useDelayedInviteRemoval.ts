import { useCallback, useEffect, useRef, useState } from "react";
import { deleteAdminInvite } from "../../lib/rsvpRepository";

/** How long the Undo bar stays up before the invite is really deleted. */
export const REMOVE_UNDO_MS = 6000;

export type PendingRemoval = { id: string; name: string };

/**
 * Removes an invite after a short Undo window. The row is hidden at once, and the real DELETE is sent only when the
 * window ends. Leaving or hiding the page sends it right away, and a failed delete brings the row back.
 */
export function useDelayedInviteRemoval({
    onRemoved,
    onFailed,
    delayMs = REMOVE_UNDO_MS,
}: {
    onRemoved: () => Promise<void> | void;
    onFailed: (message: string) => void;
    delayMs?: number;
}) {
    const [pending, setPending] = useState<PendingRemoval | null>(null);
    const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
    const pendingRef = useRef<PendingRemoval | null>(null);
    const timerRef = useRef<number | null>(null);
    const callbacksRef = useRef({ onRemoved, onFailed });
    useEffect(() => {
        callbacksRef.current = { onRemoved, onFailed };
    }, [onRemoved, onFailed]);

    const show = useCallback((id: string) => {
        setHiddenIds((current) => new Set(current).add(id));
    }, []);
    const hide = useCallback((id: string) => {
        setHiddenIds((current) => {
            const next = new Set(current);
            next.delete(id);
            return next;
        });
    }, []);

    const commit = useCallback(
        async (item: PendingRemoval, keepalive: boolean) => {
            try {
                await deleteAdminInvite(item.id, { keepalive });
                await callbacksRef.current.onRemoved();
            } catch (error) {
                callbacksRef.current.onFailed(error instanceof Error ? error.message : "Unable to remove the invite.");
            } finally {
                hide(item.id);
            }
        },
        [hide],
    );

    /** Sends the waiting delete now (the window ended, a second removal began, or the page is going away). */
    const flush = useCallback(
        (keepalive = false) => {
            const item = pendingRef.current;
            if (!item) return;
            if (timerRef.current !== null) window.clearTimeout(timerRef.current);
            timerRef.current = null;
            pendingRef.current = null;
            setPending(null);
            void commit(item, keepalive);
        },
        [commit],
    );

    const schedule = useCallback(
        (item: PendingRemoval) => {
            flush();
            pendingRef.current = item;
            setPending(item);
            show(item.id);
            timerRef.current = window.setTimeout(() => flush(), delayMs);
        },
        [delayMs, flush, show],
    );

    const undo = useCallback(() => {
        const item = pendingRef.current;
        if (!item) return;
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = null;
        pendingRef.current = null;
        setPending(null);
        hide(item.id);
    }, [hide]);

    useEffect(() => {
        const onHide = () => flush(true);
        const onVisibility = () => {
            if (document.visibilityState === "hidden") flush(true);
        };
        window.addEventListener("pagehide", onHide);
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            window.removeEventListener("pagehide", onHide);
            document.removeEventListener("visibilitychange", onVisibility);
            flush(true);
        };
    }, [flush]);

    return { pending, hiddenIds, schedule, undo };
}
