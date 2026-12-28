import type { ReactNode } from "react";
import { useLocation } from "react-router";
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
    const shouldShowHeader = showHeader && location.pathname !== "/check-in";

    return (
        <div className="relative min-h-screen bg-ivory text-ink">
            {shouldShowHeader ? <Header linksWaiting={linksWaiting} /> : null}
            {children}
            <footer className="relative border-t border-olive/15 bg-ivory py-10">
                <div className="section-shell flex flex-col gap-3 text-small text-taupe md:flex-row md:items-center md:justify-between">
                    <p className="font-display text-2xl text-olive">{siteConfig.couple.names}</p>
                    <div className="md:text-right">
                        <p>{siteConfig.couple.dateLabel}</p>
                        <p>{siteConfig.couple.locationLabel}</p>
                    </div>
                </div>
            </footer>
        </div>
    );
}
