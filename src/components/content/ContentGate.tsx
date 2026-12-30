import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "../Button";
import { MonogramRing } from "../MonogramRing";
import { useSiteContent } from "./ContentContext";

/** Shows the page once the site copy has loaded: the monogram ring while loading, a retry if it fails. */
export function ContentGate({ children }: { children: ReactNode }) {
    const { status, retry } = useSiteContent();
    const alertRef = useRef<HTMLParagraphElement | null>(null);

    useEffect(() => {
        if (status === "error") alertRef.current?.focus();
    }, [status]);

    if (status === "ready") return <>{children}</>;

    if (status === "error") {
        return (
            <main className="paper-grain flex min-h-screen items-center justify-center px-4 py-12 text-ink">
                <section className="paper-grain relative grid w-full max-w-md gap-4 rounded-xs p-8 text-center shadow-[0_20px_60px_rgba(0,0,0,0.12)] md:p-10">
                    <p
                        ref={alertRef}
                        role="alert"
                        tabIndex={-1}
                        className="rounded-xs bg-bloom-blush p-3 text-small text-plum outline-none"
                    >
                        We couldn't load the wedding details. Check your connection and try again.
                    </p>
                    <Button
                        type="button"
                        onClick={retry}
                    >
                        Try again
                    </Button>
                </section>
            </main>
        );
    }

    return (
        <main
            aria-busy="true"
            className="paper-grain flex min-h-screen items-center justify-center text-taupe"
        >
            <div className="content-loading-spinner flex flex-col items-center gap-4">
                <MonogramRing />
                <p
                    role="status"
                    className="font-display text-xl"
                >
                    Loading…
                </p>
            </div>
        </main>
    );
}
