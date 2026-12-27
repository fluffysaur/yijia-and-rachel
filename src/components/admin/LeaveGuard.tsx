import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";

/** Asked before leaving: it decides whether, and when, to call `proceed`. */
type Guard = (proceed: () => void) => void;

type LeaveGuardValue = {
    setGuard: (guard: Guard | null) => void;
    requestLeave: Guard;
};

// Without a provider (guest pages) nothing can be unsaved, so leaving goes straight through.
const LeaveGuardContext = createContext<LeaveGuardValue>({
    setGuard: () => undefined,
    requestLeave: (proceed) => proceed(),
});

/** Lets a dashboard tab with unsaved edits hold back the header's links until the admin confirms. */
export function LeaveGuardProvider({ children }: { children: ReactNode }) {
    const guardRef = useRef<Guard | null>(null);
    const setGuard = useCallback((guard: Guard | null) => {
        guardRef.current = guard;
    }, []);
    const requestLeave = useCallback<Guard>((proceed) => {
        if (guardRef.current) guardRef.current(proceed);
        else proceed();
    }, []);
    const value = useMemo(() => ({ setGuard, requestLeave }), [setGuard, requestLeave]);

    return <LeaveGuardContext.Provider value={value}>{children}</LeaveGuardContext.Provider>;
}

/** Ask before leaving, for anything that navigates away from the current tab. */
// eslint-disable-next-line react-refresh/only-export-components
export function useRequestLeave() {
    return useContext(LeaveGuardContext).requestLeave;
}

/** While `active`, every leave request goes to `guard`, which must be stable between renders. */
// eslint-disable-next-line react-refresh/only-export-components
export function useLeaveGuard(active: boolean, guard: Guard) {
    const { setGuard } = useContext(LeaveGuardContext);
    useEffect(() => {
        if (!active) return;
        setGuard(guard);
        return () => setGuard(null);
    }, [active, guard, setGuard]);
}
