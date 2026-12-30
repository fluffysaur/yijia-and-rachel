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
    { tab: "links", label: "Links" },
    { tab: "check-in", label: "Check-in" },
    { tab: "content", label: "Content" },
    { tab: "settings", label: "Settings" },
] as const;

export function Header({ linksWaiting = 0 }: { linksWaiting?: number }) {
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
        if (param === "links" || param === "check-in" || param === "content" || param === "settings")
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
            "underline-offset-8 decoration-apricot/70 transition hover:text-olive hover:underline",
            isActive
                ? "font-semibold text-olive underline"
                : "font-medium text-ink/80",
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

    const adminTabLabel = ({ tab, label }: (typeof adminTabs)[number]) =>
        tab === "links" && linksWaiting > 0 ? (
            <>
                {label}{" "}
                <span className="ml-1 inline-flex h-6 min-w-6 items-center justify-center rounded-xs bg-apricot px-1 text-sm font-medium text-ivory tabular-nums">
                    {linksWaiting}
                </span>
                <span className="sr-only"> waiting for you</span>
            </>
        ) : (
            label
        );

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
                "fixed inset-x-0 z-40 transition-colors",
                isAdmin && "border-b",
                underAdminBar ? "top-11" : "top-0",
                backgroundProgress > 0 && "backdrop-blur-md",
            )}
            style={
                isAdmin
                    ? {
                          backgroundColor: `rgba(255, 252, 243, ${backgroundProgress})`,
                          borderColor: `rgba(75, 82, 34, ${backgroundProgress * 0.16})`,
                      }
                    : {
                          backgroundColor: `rgba(255, 252, 243, ${backgroundProgress * 0.96})`,
                          boxShadow:
                              backgroundProgress > 0
                                  ? `0 1px 12px rgba(51, 44, 38, ${backgroundProgress * 0.06})`
                                  : undefined,
                      }
            }
        >
            <div
                className={clsx(
                    "section-shell flex min-h-16 items-center justify-between gap-4",
                    !isAdmin && "lg:grid lg:grid-cols-[1fr_auto_1fr]",
                )}
            >
                <Link
                    to={isAdmin ? "/admin" : "/"}
                    aria-label={brandLabel}
                    className={clsx(
                        "inline-flex min-h-11 min-w-0 items-center gap-2 font-display text-2xl whitespace-nowrap text-olive sm:gap-3 sm:text-3xl",
                        !isAdmin && "lg:justify-self-start",
                    )}
                    onClick={handleBrandClick}
                >
                    <MonogramMark
                        className="h-9 w-auto text-olive sm:h-10"
                        strokeWidth={5}
                    />
                    {isAdmin ? (
                        <span data-brand-name="" className="min-w-0 truncate">
                            Admin
                        </span>
                    ) : null}
                </Link>
                <nav
                    className={clsx(
                        isAdmin
                            ? "ml-8 hidden flex-1 flex-wrap items-center justify-start gap-x-6 gap-y-2 text-small lg:flex"
                            : "hidden items-center justify-center gap-x-6 gap-y-2 text-small lg:flex lg:justify-self-center",
                    )}
                >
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
                                  {adminTabLabel(item)}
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
                <div
                    className={clsx(
                        "flex shrink-0 items-center gap-2",
                        !isAdmin && "lg:justify-self-end",
                    )}
                >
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
                            className={clsx(
                                `hidden ${iconControlClass} cursor-pointer items-center justify-center rounded-xs text-olive transition duration-300 hover:bg-linen lg:inline-flex`,
                                isAdmin && "border border-olive/30 bg-ivory/85 hover:border-olive",
                            )}
                            aria-label="Sign out"
                            onClick={signOut}
                        >
                            <LogOut size={16} />
                        </button>
                    ) : null}
                    <button
                        className={clsx(
                            "relative inline-flex size-11 cursor-pointer items-center justify-center rounded-xs text-olive transition duration-300 hover:bg-linen lg:hidden",
                            isAdmin && "border border-olive/30 bg-ivory/85 hover:border-olive",
                        )}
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
                    "overflow-hidden bg-ivory/95 transition-all duration-500 ease-out lg:hidden",
                    isAdmin ? "border-t border-olive/15 shadow-sm" : "shadow-[0_12px_32px_rgba(51,44,38,0.1)]",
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
                                  {adminTabLabel(item)}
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
                            className="mt-2 cursor-pointer rounded-xs px-2 py-2 text-left font-semibold text-plum transition hover:bg-bloom-blush"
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
