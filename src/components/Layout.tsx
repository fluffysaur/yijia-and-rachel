import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { siteConfig } from "../content/siteConfig";
import { Header } from "./Header";

export function Layout({ children, showHeader = true }: { children: ReactNode; showHeader?: boolean }) {
    const location = useLocation();
    const shouldShowHeader = showHeader && location.pathname !== "/check-in";

    return (
        <div className="relative min-h-screen bg-white text-ink">
            {shouldShowHeader ? <Header /> : null}
            {children}
            <footer className="relative border-t border-taupe/10 bg-white py-10">
                <div className="section-shell flex flex-col gap-3 text-small text-taupe md:flex-row md:items-center md:justify-between">
                    <p className="font-display text-2xl text-ink">{siteConfig.couple.names}</p>
                    <p>
                        {siteConfig.couple.dateLabel} · {siteConfig.couple.locationLabel}
                    </p>
                </div>
            </footer>
        </div>
    );
}
