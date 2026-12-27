import { LogOut, Menu, X } from "lucide-react";
import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { clsx } from "clsx";
import { siteConfig } from "../content/siteConfig";
import { Button } from "./Button";
import { MonogramMark } from "./MonogramMark";
import { useRsvpModal } from "./RsvpModalContext";
import { useAdminSiteView } from "./admin/AdminSiteViewContext";
import { iconControlClass } from "./admin/controlStyles";
import { useRequestLeave } from "./admin/LeaveGuard";
import { useAuth } from "./auth/AuthContext";
import { useSiteContent } from "./content/ContentContext";

const clamp = (value: number) => Math.min(1, Math.max(0, value));

const adminTabs = [
    { tab: "overview", label: "Overview" },
    { tab: "check-in", label: "Check-in" },
    { tab: "content", label: "Content" },
    { tab: "settings", label: "Settings" },
] as const;

export function Header() {
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const { openRsvp } = useRsvpModal();
    const { session, signOut } = useAuth();
    const siteContent = useSiteContent();
    const navigate = useNavigate();
    const requestLeave = useRequestLeave();
    const underAdminBar = useAdminSiteView() !== null;
    const isAdmin = location.pathname === "/admin";
    const [menuOpen, setMenuOpen] = useState(false);
    const [observedSection, setObservedSection] = useState("");
    const [backgroundProgress, setBackgroundProgress] = useState(0);

    const activeAdminTab = useMemo(() => {
        const param = searchParams.get("tab");
        if (param === "check-in" || param === "content" || param === "settings")
            return param;
        return "overview";
    }, [searchParams]);

    const navItems = useMemo(() => {
        if (isAdmin) return [];
        // Header sits outside the content gate: FAQ and Q&A links show only once content has loaded with items.
        const content = siteContent.content;
        const hasItems: Record<string, boolean> = {
            "#faq": (content?.faq.length ?? 0) > 0,
            "#qa": (content?.qa.length ?? 0) > 0,
        };
        return siteConfig.navigation
            .filter((item) => hasItems[item.href] !== false)
            .map((item) => ({
                ...item,
                sectionId: item.href.replace("#", ""),
            }));
    }, [isAdmin, siteContent.content]);

    useEffect(() => {
        const updateHeaderState = () => {
            setBackgroundProgress(
                location.pathname === "/" ? clamp(window.scrollY / 96) : 1,
            );

            if (isAdmin) return;

            const probeY =
                window.scrollY + Math.min(window.innerHeight * 0.42, 360);
            const active = navItems.reduce<string>((current, item) => {
                const section = document.getElementById(item.sectionId);
                if (!section) return current;
                return section.offsetTop <= probeY ? item.sectionId : current;
            }, "");

            setObservedSection(active);
        };

        updateHeaderState();
        window.addEventListener("scroll", updateHeaderState, { passive: true });
        window.addEventListener("resize", updateHeaderState);

        return () => {
            window.removeEventListener("scroll", updateHeaderState);
            window.removeEventListener("resize", updateHeaderState);
        };
    }, [isAdmin, location.pathname, navItems]);

    const brandLabel = isAdmin
        ? `${siteConfig.couple.names} Admin`
        : siteConfig.couple.names;
    const navHref = (href: string) =>
        location.pathname === "/" ? href : `/${href}`;
    const activeSection = location.pathname === "/" ? observedSection : "";
    const navLinkClass = (isActive: boolean) =>
        clsx(
            "underline-offset-8 decoration-rose/70 transition hover:text-ink hover:underline",
            isActive
                ? "font-semibold text-ink underline"
                : "font-medium text-ink/80 hover:text-ink",
        );

    const handleSectionClick = (
        event: MouseEvent<HTMLAnchorElement>,
        href: string,
    ) => {
        if (location.pathname !== "/") {
            return;
        }

        const section = document.getElementById(href.replace("#", ""));
        if (!section) {
            return;
        }

        event.preventDefault();
        setMenuOpen(false);
        window.scrollTo({
            top: Math.max(0, section.offsetTop),
            behavior: "smooth",
        });
    };

    const handleAdminTabClick = (tab: (typeof adminTabs)[number]["tab"]) => {
        setMenuOpen(false);
        const openTab = () => {
            if (tab === "overview") {
                setSearchParams({});
            } else {
                setSearchParams({ tab });
            }
            window.scrollTo({ top: 0, behavior: "smooth" });
        };
        // Choosing the open tab again leaves nothing behind.
        if (tab === activeAdminTab) openTab();
        else requestLeave(openTab);
    };

    const handleViewSite = () => {
        setMenuOpen(false);
        requestLeave(() => {
            window.scrollTo({ top: 0, behavior: "instant" });
            navigate("/");
        });
    };

    const handleBrandClick = (event: MouseEvent<HTMLAnchorElement>) => {
        if (isAdmin) {
            event.preventDefault();
            handleAdminTabClick("overview");
            return;
        }

        if (location.pathname !== "/") {
            return;
        }

        event.preventDefault();
        setMenuOpen(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    return (
        <header
            className={clsx(
                "fixed inset-x-0 z-40 border-b transition-colors",
                underAdminBar ? "top-11" : "top-0",
                backgroundProgress > 0 && "backdrop-blur-md",
            )}
            style={{
                backgroundColor: `rgba(255, 255, 255, ${backgroundProgress})`,
                borderColor: `rgba(118, 107, 98, ${backgroundProgress * 0.12})`,
            }}
        >
            <div className="section-shell flex min-h-16 items-center justify-between gap-4">
                <Link
                    to={isAdmin ? "/admin" : "/"}
                    aria-label={brandLabel}
                    className="inline-flex min-h-11 min-w-0 items-center gap-2 font-display text-2xl whitespace-nowrap text-ink sm:gap-3 sm:text-3xl"
                    onClick={handleBrandClick}
                >
                    <MonogramMark
                        className="h-9 w-auto text-sage-deep sm:h-10"
                        strokeWidth={5}
                    />
                    {/* Phones show only the monogram (plus "Admin" on /admin) so the menu button always fits. */}
                    <span
                        data-brand-name=""
                        className="hidden min-w-0 truncate sm:block"
                    >
                        {brandLabel}
                    </span>
                    {isAdmin ? <span className="hidden min-[360px]:inline sm:hidden">Admin</span> : null}
                </Link>
                <nav className="ml-8 hidden flex-1 flex-wrap items-center justify-start gap-x-6 gap-y-2 text-small lg:flex">
                    {isAdmin
                        ? adminTabs.map((item) => (
                              <button
                                  key={item.tab}
                                  type="button"
                                  className={clsx(
                                      "cursor-pointer",
                                      navLinkClass(activeAdminTab === item.tab),
                                  )}
                                  onClick={() => handleAdminTabClick(item.tab)}
                              >
                                  {item.label}
                              </button>
                          ))
                        : navItems.map((item) => (
                              <a
                                  key={item.href}
                                  href={navHref(item.href)}
                                  className={navLinkClass(
                                      activeSection === item.sectionId,
                                  )}
                                  onClick={(event) =>
                                      handleSectionClick(event, item.href)
                                  }
                              >
                                  {item.label}
                              </a>
                          ))}
                </nav>
                <div className="flex shrink-0 items-center gap-2">
                    {!isAdmin ? (
                        <Button
                            className="hidden sm:inline-flex"
                            onClick={openRsvp}
                        >
                            RSVP
                        </Button>
                    ) : (
                        <Button
                            variant="secondary"
                            className="px-4! whitespace-nowrap"
                            onClick={handleViewSite}
                        >
                            View site
                        </Button>
                    )}
                    {session ? (
                        <button
                            className={`hidden ${iconControlClass} cursor-pointer items-center justify-center rounded-xs border border-taupe/20 bg-white/85 text-taupe transition duration-300 hover:border-ink hover:bg-cream hover:text-ink lg:inline-flex`}
                            aria-label="Sign out"
                            onClick={signOut}
                        >
                            <LogOut size={16} />
                        </button>
                    ) : null}
                    <button
                        className="relative inline-flex size-11 cursor-pointer items-center justify-center rounded-xs border border-taupe/20 bg-white/85 text-ink transition duration-300 hover:border-ink hover:bg-cream lg:hidden"
                        aria-label={
                            menuOpen ? "Close navigation" : "Open navigation"
                        }
                        aria-expanded={menuOpen}
                        aria-controls="mobile-navigation"
                        onClick={() => setMenuOpen((value) => !value)}
                    >
                        <Menu
                            size={20}
                            className={clsx(
                                "absolute transition-all duration-300",
                                menuOpen
                                    ? "rotate-90 scale-75 opacity-0"
                                    : "rotate-0 scale-100 opacity-100",
                            )}
                        />
                        <X
                            size={20}
                            className={clsx(
                                "absolute transition-all duration-300",
                                menuOpen
                                    ? "rotate-0 scale-100 opacity-100"
                                    : "-rotate-90 scale-75 opacity-0",
                            )}
                        />
                    </button>
                </div>
            </div>
            <div
                id="mobile-navigation"
                aria-hidden={!menuOpen}
                inert={!menuOpen}
                className={clsx(
                    "overflow-hidden border-t border-taupe/10 bg-white/95 shadow-sm transition-all duration-500 ease-out lg:hidden",
                    menuOpen
                        ? "visible max-h-96 opacity-100"
                        : "invisible pointer-events-none max-h-0 opacity-0",
                )}
            >
                <nav className="section-shell grid gap-2 py-4 text-small">
                    {isAdmin
                        ? adminTabs.map((item) => (
                              <button
                                  key={item.tab}
                                  type="button"
                                  className={clsx(
                                      "cursor-pointer rounded-xs px-2 py-2 text-left",
                                      navLinkClass(activeAdminTab === item.tab),
                                  )}
                                  onClick={() => handleAdminTabClick(item.tab)}
                              >
                                  {item.label}
                              </button>
                          ))
                        : navItems.map((item) => (
                              <a
                                  key={item.href}
                                  href={navHref(item.href)}
                                  className={clsx(
                                      "rounded-xs px-2 py-2",
                                      navLinkClass(
                                          activeSection === item.sectionId,
                                      ),
                                  )}
                                  onClick={(event) =>
                                      handleSectionClick(event, item.href)
                                  }
                              >
                                  {item.label}
                              </a>
                          ))}
                    {!isAdmin ? (
                        <Button
                            className="mt-2 w-full sm:hidden"
                            onClick={() => {
                                setMenuOpen(false);
                                openRsvp();
                            }}
                        >
                            RSVP
                        </Button>
                    ) : null}
                    {session ? (
                        <button
                            className="mt-2 cursor-pointer rounded-xs px-2 py-2 text-left font-semibold text-rose-text transition hover:bg-rose/10"
                            type="button"
                            onClick={() => {
                                setMenuOpen(false);
                                signOut();
                            }}
                        >
                            Sign out
                        </button>
                    ) : null}
                </nav>
            </div>
        </header>
    );
}
