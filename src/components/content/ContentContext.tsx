import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { buildDemoContent, fetchSiteContent, isDemoContentFailureForced, type SiteContentResult } from "../../lib/siteContent";
import { isDemoMode } from "../../lib/supabase";
import type { SiteContent, SiteSectionKey, SiteSectionMeta } from "../../types/wedding";
import { useAuth } from "../auth/AuthContext";

type Meta = Partial<Record<SiteSectionKey, SiteSectionMeta>>;

type SiteContentState =
    | { status: "loading"; content: null; meta: null; retry: () => void }
    | { status: "error"; content: null; meta: null; retry: () => void }
    | { status: "ready"; content: SiteContent; meta: Meta; retry: () => void };

type Outcome = { requestKey: string; result: SiteContentResult | null };

const ContentContext = createContext<SiteContentState | null>(null);

/**
 * Loads the editable site copy for the signed-in session. It refetches when the session changes and
 * never falls back to bundled text: a failed load is an error state with a retry. Demo mode serves the
 * bundled demo copy without any request.
 */
export function ContentProvider({ children }: { children: ReactNode }) {
    const { token, role } = useAuth();
    const demo = isDemoMode();
    const [attempt, setAttempt] = useState(0);
    const [outcome, setOutcome] = useState<Outcome | null>(null);
    const requestKey = `${token}:${attempt}`;

    useEffect(() => {
        if (demo || !token) return;

        const controller = new AbortController();
        fetchSiteContent(token, controller.signal).then(
            (result) => setOutcome({ requestKey, result }),
            () => {
                if (!controller.signal.aborted) setOutcome({ requestKey, result: null });
            },
        );
        return () => controller.abort();
    }, [demo, requestKey, token]);

    // Demo only: the switch is read at load and again on Try again, so a test can clear it and retry.
    const [demoFailed, setDemoFailed] = useState(() => demo && isDemoContentFailureForced());

    const retry = useCallback(() => {
        setDemoFailed(demo && isDemoContentFailureForced());
        setAttempt((value) => value + 1);
    }, [demo]);

    const value = useMemo<SiteContentState>(() => {
        if (!token) return { status: "loading", content: null, meta: null, retry };
        if (demo) {
            return demoFailed
                ? { status: "error", content: null, meta: null, retry }
                : { status: "ready", content: buildDemoContent(role), meta: {}, retry };
        }
        // A result for another session or an earlier attempt is stale: that load is still pending.
        if (outcome?.requestKey !== requestKey) return { status: "loading", content: null, meta: null, retry };
        return outcome.result
            ? { status: "ready", content: outcome.result.content, meta: outcome.result.meta, retry }
            : { status: "error", content: null, meta: null, retry };
    }, [demo, demoFailed, outcome, requestKey, retry, role, token]);

    return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSiteContent() {
    const value = useContext(ContentContext);
    if (!value) {
        throw new Error("useSiteContent must be used within ContentProvider.");
    }
    return value;
}

/** For components rendered inside ContentGate, which only mounts them once the content is ready. */
// eslint-disable-next-line react-refresh/only-export-components
export function useReadyContent() {
    const value = useSiteContent();
    if (value.status !== "ready") {
        throw new Error("useReadyContent must be used inside ContentGate.");
    }
    return value;
}
