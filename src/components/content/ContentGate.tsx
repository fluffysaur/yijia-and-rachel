import { useEffect, useRef, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "../Button";
import { useSiteContent } from "./ContentContext";

/** Shows the page once the site copy has loaded: a neutral blank screen while loading, a retry if it fails. */
export function ContentGate({ children }: { children: ReactNode }) {
    const { status, retry } = useSiteContent();
    const alertRef = useRef<HTMLParagraphElement | null>(null);

    useEffect(() => {
        if (status === "error") alertRef.current?.focus();
    }, [status]);

    if (status === "ready") return <>{children}</>;

    if (status === "error") {
        return (
            <main className="flex min-h-screen items-center justify-center bg-ivory px-4 py-12 text-ink">
                <section className="relative grid w-full max-w-md gap-4 border border-taupe/15 bg-white p-8 text-center shadow-[0_20px_60px_rgba(0,0,0,0.08)] before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/15 md:p-10">
                    <p
                        ref={alertRef}
                        role="alert"
                        tabIndex={-1}
                        className="border border-rose/30 bg-white p-3 text-small text-rose-text outline-none"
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
            className="flex min-h-screen items-center justify-center bg-white text-ink/60"
        >
            <p
                role="status"
                className="content-loading-spinner inline-flex items-center gap-2 text-small"
            >
                <LoaderCircle
                    aria-hidden="true"
                    className="size-4 motion-safe:animate-spin"
                />
                Loading…
            </p>
        </main>
    );
}
