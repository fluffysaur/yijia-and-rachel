import { ArrowRight } from "lucide-react";
import { clsx } from "clsx";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { readDashboardPath, readGuestView, saveGuestView, type GuestView } from "../../lib/adminView";
import { AdminSiteViewContext } from "./AdminSiteViewContext";

const guestViews: { view: GuestView; label: string }[] = [
    { view: "full", label: "Dinner" },
    { view: "lunch", label: "Lunch" },
];

const barControlClass =
    "inline-flex h-11 shrink-0 cursor-pointer items-center gap-1 px-2 text-base underline-offset-8 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white";

/**
 * The wedding site as an admin sees it: the guest pages under a slim bar that picks the guest version and
 * leads back to the dashboard. It wraps the content gate, so the bar also shows while loading or on an error.
 */
export function AdminSiteView({ children }: { children: ReactNode }) {
    const [guestView, setGuestView] = useState<GuestView>(readGuestView);

    // Anchor links must stop below the bar (see styles.css).
    useEffect(() => {
        document.documentElement.dataset.adminSite = "";
        return () => {
            delete document.documentElement.dataset.adminSite;
        };
    }, []);

    const pick = (view: GuestView) => {
        saveGuestView(view);
        setGuestView(view);
    };

    return (
        <AdminSiteViewContext.Provider value={guestView}>
            <div role="region" aria-label="Admin view" className="admin-fonts fixed inset-x-0 top-0 z-40 h-11 bg-ink text-white">
                <div className="section-shell flex items-center justify-between gap-2">
                    <div role="group" aria-label="View as" className="flex items-center">
                        <span aria-hidden="true" className="mr-1 hidden whitespace-nowrap min-[360px]:inline">
                            View as
                        </span>
                        {guestViews.map(({ view, label }) => (
                            <button
                                key={view}
                                type="button"
                                aria-pressed={guestView === view}
                                onClick={() => pick(view)}
                                className={clsx(
                                    barControlClass,
                                    guestView === view ? "font-semibold text-white underline" : "font-medium text-white/80",
                                )}
                            >
                                <span>
                                    {label}
                                    <span className="hidden sm:inline"> guest</span>
                                </span>
                            </button>
                        ))}
                    </div>
                    <Link
                        to={readDashboardPath()}
                        className={clsx(barControlClass, "-mr-2 font-medium text-white")}
                        onClick={() => window.scrollTo({ top: 0, behavior: "instant" })}
                    >
                        <span className="sm:hidden">Dashboard</span>
                        <span className="hidden sm:inline">Back to dashboard</span>
                        <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                </div>
            </div>
            <div className="pt-11">{children}</div>
        </AdminSiteViewContext.Provider>
    );
}
