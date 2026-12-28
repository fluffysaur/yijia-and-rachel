import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { dismissGeneralDuplicate, getGeneralInvitesOverview } from "../../../lib/generalInvites";
import type { LinkRow, OverviewDuplicate } from "../../../lib/linksTab";
import { getRsvpSettings } from "../../../lib/rsvpRepository";
import type { GeneralInvitesOverview } from "../../../types/generalInvite";
import { REMOVE_UNDO_MS } from "../useDelayedInviteRemoval";

export type LinksToastState = {
    message: string;
    onUndo?: () => void;
    whatsapp?: { url: string; name: string };
    /** The "Different people" answer its Undo would take back. */
    keptKey?: string;
};

/** What /api/admin/settings/general-invites answers before the general links migration has run. */
const notReadyMessage = "General links need a database update first.";

const pairKey = (pair: OverviewDuplicate) => `${pair.inviteGroupId}:${pair.otherInviteGroupId}`;
const errorText = (error: unknown) => (error instanceof Error ? error.message : "That did not save. Please try again.");

/**
 * The general links, and what waits for the couple. `rows` are the page's invites (pending removals left out),
 * so anything about a removed invite disappears with it. `refreshPage` reloads those invites.
 */
export function useGeneralLinks(rows: LinkRow[], refreshPage: () => Promise<void>) {
    const [overview, setOverview] = useState<GeneralInvitesOverview | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [notReady, setNotReady] = useState<string | null>(null);
    const [rsvpDeadline, setRsvpDeadline] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [toast, setToast] = useState<LinksToastState | null>(null);
    const [keptKeys, setKeptKeys] = useState<Set<string>>(new Set());
    const busyRef = useRef(false);
    const latestLoad = useRef(0);
    const keptRef = useRef(new Map<string, { timer: number; pair: OverviewDuplicate }>());

    /** Only the newest load may land, so a slow one never brings an answered request back. */
    const reload = useCallback(async () => {
        const load = ++latestLoad.current;
        try {
            const [next, settings] = await Promise.all([
                getGeneralInvitesOverview(),
                // Only for "Closed" and the date in a new message, so a failure here must not hide the links.
                getRsvpSettings().catch(() => null),
            ]);
            if (load !== latestLoad.current) return;
            setOverview(next);
            if (settings) setRsvpDeadline(settings.rsvpDeadline);
            setLoadFailed(false);
            setNotReady(null);
        } catch (failure) {
            if (load !== latestLoad.current) return;
            setLoadFailed(true);
            // Only the server's "run the database update" answer is shown as is; anything else reads as offline.
            setNotReady(failure instanceof Error && failure.message === notReadyMessage ? failure.message : null);
        }
    }, []);

    useEffect(() => {
        void reload();
    }, [reload]);

    const refresh = useCallback(async () => {
        const [, invitesLoaded] = await Promise.all([
            reload(),
            refreshPage().then(
                () => true,
                () => false,
            ),
        ]);
        if (!invitesLoaded) setLoadFailed(true);
    }, [reload, refreshPage]);

    const retry = useCallback(() => {
        setLoadFailed(false);
        void refresh();
    }, [refresh]);

    /**
     * Run one change at a time, then reload, whether it worked or not. Resolves null when saved, the error
     * message when not, and undefined when another change was still on its way (a double tap).
     */
    const run = useCallback(
        async (change: () => Promise<unknown>): Promise<string | null | undefined> => {
            if (busyRef.current) return undefined;
            busyRef.current = true;
            setBusy(true);
            setError(null);
            setToast(null);
            try {
                await change();
                return null;
            } catch (failure) {
                return errorText(failure);
            } finally {
                await refresh();
                busyRef.current = false;
                setBusy(false);
            }
        },
        [refresh],
    );

    const releasePair = useCallback((key: string) => {
        setKeptKeys((current) => {
            const next = new Set(current);
            next.delete(key);
            return next;
        });
    }, []);

    /** Saves a "Different people" answer once its Undo has run out. */
    const sendKept = useCallback(
        async (key: string) => {
            const kept = keptRef.current.get(key);
            if (!kept) return;
            window.clearTimeout(kept.timer);
            keptRef.current.delete(key);
            setToast((current) => (current?.keptKey === key ? { message: current.message } : current));
            try {
                await dismissGeneralDuplicate(kept.pair.inviteGroupId, kept.pair.otherInviteGroupId);
                await refresh();
            } catch (failure) {
                setError(errorText(failure));
            } finally {
                releasePair(key);
            }
        },
        [refresh, releasePair],
    );

    const keepBoth = useCallback(
        (pair: OverviewDuplicate) => {
            const key = pairKey(pair);
            setKeptKeys((current) => new Set(current).add(key));
            keptRef.current.set(key, { pair, timer: window.setTimeout(() => void sendKept(key), REMOVE_UNDO_MS) });
            setError(null);
            setToast({
                message: "Kept both",
                keptKey: key,
                onUndo: () => {
                    window.clearTimeout(keptRef.current.get(key)?.timer);
                    keptRef.current.delete(key);
                    releasePair(key);
                    setToast(null);
                },
            });
        },
        [releasePair, sendKept],
    );

    // Leaving the page doesn't wait for the Undo window.
    useEffect(() => {
        const kept = keptRef.current;
        const flush = () => [...kept.keys()].forEach((key) => void sendKept(key));
        window.addEventListener("pagehide", flush);
        return () => {
            window.removeEventListener("pagehide", flush);
            flush();
        };
    }, [sendKept]);

    const waiting = useMemo(() => {
        const ids = new Set(rows.map((row) => row.id));
        const requests = (overview?.requests ?? []).filter((request) => ids.has(request.inviteGroupId));
        const duplicates = (overview?.duplicates ?? []).filter(
            (pair) => ids.has(pair.inviteGroupId) && ids.has(pair.otherInviteGroupId) && !keptKeys.has(pairKey(pair)),
        );
        return { requests, duplicates, count: requests.length + duplicates.length };
    }, [overview, rows, keptKeys]);

    return {
        overview,
        loadFailed,
        notReady,
        rsvpDeadline,
        busy,
        error,
        setError,
        toast,
        setToast,
        waiting,
        reload,
        refresh,
        retry,
        run,
        keepBoth,
    };
}

export type GeneralLinks = ReturnType<typeof useGeneralLinks>;
