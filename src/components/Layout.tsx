import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { clsx } from "clsx";
import { siteConfig } from "../content/siteConfig";
import { Header } from "./Header";

export function Layout({
    children,
    showHeader = true,
    linksWaiting,
}: {
    children: ReactNode;
    showHeader?: boolean;
    /** Requests waiting for the couple, shown on the admin Links tab. */
    linksWaiting?: number;
}) {
    const location = useLocation();
    const isAdmin = location.pathname === "/admin" || location.pathname === "/check-in";
    const shouldShowHeader = showHeader && location.pathname !== "/check-in";

    return (
        <div className={clsx("relative min-h-screen text-ink", isAdmin ? "bg-ivory" : "paper-grain")}>
            {shouldShowHeader ? <Header linksWaiting={linksWaiting} /> : null}
            {children}
            {isAdmin ? (
                <footer className="relative border-t border-olive/15 bg-ivory py-10">
                    <div className="section-shell flex flex-col gap-3 text-small text-taupe md:flex-row md:items-center md:justify-between">
                        <p className="font-script text-3xl leading-tight text-olive-mid">{siteConfig.couple.names}</p>
                        <div className="md:text-right">
                            <p>{siteConfig.couple.dateLabel}</p>
                            <p>{siteConfig.couple.locationLabel}</p>
                        </div>
                    </div>
                </footer>
            ) : (
                <footer className="relative py-10 text-center text-small text-taupe">
                    <div className="section-shell">
                        <p className="font-script text-3xl leading-tight text-olive-mid">{siteConfig.couple.names}</p>
                        <p className="mt-1">{siteConfig.couple.locationLabel}</p>
                    </div>
                </footer>
            )}
        </div>
    );
}
