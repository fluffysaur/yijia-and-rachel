import {
    Check,
    ChevronDown,
    Church,
    CloudDownload,
    Download,
    List,
    LoaderCircle,
    Maximize2,
    Minimize2,
    MoreHorizontal,
    RefreshCw,
    Search,
    SlidersHorizontal,
    Utensils,
    X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { Button } from "../../Button";
import type { AdminInviteRow } from "../types";
import { Pagination } from "../Pagination";
import { usePagination } from "../../../lib/usePagination";
import { useMediaQuery } from "../../../lib/useMediaQuery";
import { useFullscreenApi } from "../../../lib/useFullscreenApi";
import { useScrollHidden } from "../../../lib/useScrollDirection";
import { prefersReducedMotion } from "../../../lib/reducedMotion";
import {
    dinnerMealOptions,
    getGuestDisplayName,
    getInviteName,
    type CheckInEventType,
    type DinnerMealOption,
    type InviteGuest,
} from "../../../types/rsvp";
import { getInviteStatus, inviteStatusLabels } from "../../../lib/inviteStatus";
import { inviteTemplatesPath } from "../adminPaths";
import { countActiveFilters } from "../../../lib/activeFilterCount";

type TableView = "master" | "church" | "dinner";
type RsvpFilter = "all" | "rsvped" | "pending";
type CheckInFilter = "all" | "checked" | "not_checked";
type DietaryFilter = "all" | "none" | "present";
type MealFilter = "all" | DinnerMealOption;

function joinRemarks(...remarks: Array<string | null | undefined>) {
    return remarks
        .map((remark) => remark?.trim())
        .filter(Boolean)
        .join(" / ");
}

function includesSearch(values: Array<string | number | null | undefined>, search: string) {
    return values
        .map((value) => String(value ?? ""))
        .join(" ")
        .toLowerCase()
        .includes(search);
}

function PlusOneBadge() {
    return (
        <span className="ml-1 inline-block rounded-xs border border-rose/30 bg-blush/30 px-2 py-0 text-xs font-semibold uppercase tracking-[0.12em] text-rose-text">
            +1
        </span>
    );
}

function InviteStatus({
    row,
    onInviteMessage,
    onRetryNotion,
}: {
    row: AdminInviteRow;
    onInviteMessage: (row: AdminInviteRow) => void;
    onRetryNotion?: (row: AdminInviteRow) => void;
}) {
    if (!row.notionSyncPending) return <InviteStatusLabel row={row} onInviteMessage={onInviteMessage} />;
    return (
        <span className="flex flex-col items-start gap-1">
            <InviteStatusLabel row={row} onInviteMessage={onInviteMessage} />
            <span className="inline-flex items-center gap-2 text-sm text-rose-text">
                Not saved to Notion
                {onRetryNotion ? (
                    <button
                        className="inline-flex min-h-11 cursor-pointer items-center font-medium underline decoration-rose/40 underline-offset-4 transition hover:text-ink lg:min-h-0"
                        type="button"
                        onClick={() => onRetryNotion(row)}
                    >
                        Retry
                    </button>
                ) : null}
            </span>
        </span>
    );
}

function InviteStatusLabel({
    row,
    onInviteMessage,
}: {
    row: AdminInviteRow;
    onInviteMessage: (row: AdminInviteRow) => void;
}) {
    const status = getInviteStatus(row);
    const fromNotion = row.rsvp?.source === "notion" || status === "partial";
    const title = fromNotion ? "Recorded from replies marked in Notion" : undefined;

    if (status === "rsvped" || status === "declined") {
        return <span title={title}>{inviteStatusLabels[status]}</span>;
    }

    if (status === "partial") {
        return (
            <span className="font-medium text-ink/80" title={title}>
                {inviteStatusLabels.partial}
            </span>
        );
    }

    if (status === "invited") {
        return <span className="font-medium text-ink/80">{inviteStatusLabels.invited}</span>;
    }

    return (
        <button
            className="inline-flex min-h-11 cursor-pointer items-center text-left text-ink/70 underline decoration-taupe/40 underline-offset-4 transition hover:text-ink lg:min-h-0"
            type="button"
            onClick={() => onInviteMessage(row)}
        >
            Not invited
        </button>
    );
}

function EmptyValue() {
    return <span className="text-ink/40">—</span>;
}

function AttendeeCheckInCheckbox({
    checked,
    attendeeName,
    onToggle,
    sizeClassName = "size-10",
}: {
    checked: boolean;
    attendeeName: string;
    onToggle: () => void;
    sizeClassName?: string;
}) {
    return (
        <div className="flex items-center justify-start">
            <button
                className={`group flex ${sizeClassName} cursor-pointer items-center justify-center rounded-xs transition hover:bg-taupe/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
                type="button"
                role="checkbox"
                aria-checked={checked}
                aria-label={`Check in ${attendeeName}`}
                title={checked ? `Checked in: ${attendeeName}` : `Check in ${attendeeName}`}
                onClick={onToggle}
            >
                <span
                    className={`flex size-5 items-center justify-center rounded-xs border transition ${
                        checked
                            ? "border-sage-text bg-sage-text text-white shadow-xs"
                            : "border-taupe/40 bg-white group-hover:border-ink"
                    }`}
                >
                    {checked ? <Check size={12} strokeWidth={2.5} /> : null}
                </span>
            </button>
        </div>
    );
}

function MobileCardActions({
    row,
    onInviteMessage,
    onEditRsvp,
}: {
    row: AdminInviteRow;
    onInviteMessage: (row: AdminInviteRow) => void;
    onEditRsvp: (row: AdminInviteRow) => void;
}) {
    return (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-taupe/15 pt-3">
            <Button
                variant="secondary"
                className="min-h-11 flex-1 px-4"
                onClick={() => onInviteMessage(row)}
            >
                Invite message
            </Button>
            <Button
                variant="secondary"
                className="min-h-11 px-4"
                onClick={() => onEditRsvp(row)}
            >
                Edit
            </Button>
        </div>
    );
}

function FilterSelect({
    value,
    onChange,
    ariaLabel,
    children,
}: {
    value: string;
    onChange: (value: string) => void;
    ariaLabel: string;
    children: ReactNode;
}) {
    return (
        <div className="relative">
            <select
                className="min-h-11 w-full appearance-none rounded-xs border border-taupe/20 bg-white py-2 pl-3 pr-10 text-sm text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                aria-label={ariaLabel}
            >
                {children}
            </select>
            <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink"
                size={16}
                aria-hidden="true"
            />
        </div>
    );
}

function GuestNameList({ guests }: { guests: InviteGuest[] }) {
    return (
        <>
            {guests.map((guest, index) => (
                <span key={guest.id}>
                    {index > 0 ? ", " : ""}
                    {getGuestDisplayName(guest)}
                    {guest.isPlusOne ? <PlusOneBadge /> : null}
                </span>
            ))}
        </>
    );
}

export function InviteGroupsSection({
    rows,
    filter,
    onFilterChange,
    onSyncNotion,
    onRefresh,
    loading,
    refreshing,
    onExport,
    onToggleCheckIn,
    onInviteMessage,
    onEditRsvp,
    onRetryNotion,
}: {
    rows: AdminInviteRow[];
    filter: string;
    onFilterChange: (value: string) => void;
    onSyncNotion: () => void;
    onRefresh: () => void;
    loading: boolean;
    refreshing: boolean;
    onExport: (rows: AdminInviteRow[]) => void;
    onToggleCheckIn: (row: AdminInviteRow, eventType: CheckInEventType, guestId: string) => void;
    onInviteMessage: (row: AdminInviteRow) => void;
    onEditRsvp: (row: AdminInviteRow) => void;
    onRetryNotion?: (row: AdminInviteRow) => void;
}) {
    const toolbarMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
    const toolbarMenuRef = useRef<HTMLDivElement | null>(null);
    const rowMenuRef = useRef<HTMLDivElement | null>(null);
    const rowActionTriggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
    const [view, setView] = useState<TableView>("master");
    const [rsvpFilter, setRsvpFilter] = useState<RsvpFilter>("all");
    const [checkInFilter, setCheckInFilter] = useState<CheckInFilter>("all");
    const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>("all");
    const [mealFilter, setMealFilter] = useState<MealFilter>("all");
    const [toolbarMenuOpen, setToolbarMenuOpen] = useState(false);
    const [rowMenuOpenKey, setRowMenuOpenKey] = useState<string | null>(null);
    const [rowMenuRow, setRowMenuRow] = useState<AdminInviteRow | null>(null);
    const [toolbarMenuPosition, setToolbarMenuPosition] = useState({ left: 0, top: 0, width: 180 });
    const [rowMenuPosition, setRowMenuPosition] = useState({ left: 0, top: 0, width: 176 });
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [moreMenuOpen, setMoreMenuOpen] = useState(false);
    const filterButtonRef = useRef<HTMLButtonElement | null>(null);
    const moreMenuRef = useRef<HTMLDivElement | null>(null);
    const moreMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
    const sectionRef = useRef<HTMLElement | null>(null);
    const listScrollerRef = useRef<HTMLDivElement | null>(null);
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const [searchOpen, setSearchOpen] = useState(false);
    const isDesktop = useMediaQuery("(min-width: 1024px)");
    // Phones get a slim bar and the browser Fullscreen API; desktop keeps the existing layout.
    const compactFullscreen = isFullscreen && !isDesktop;
    const barHiddenByScroll = useScrollHidden(listScrollerRef, compactFullscreen);
    const barHidden = barHiddenByScroll && !moreMenuOpen && !filtersOpen && !searchOpen;
    const exitFullscreen = () => setIsFullscreen(false);
    useFullscreenApi(sectionRef, compactFullscreen, exitFullscreen);

    const activeFilterCount = countActiveFilters({
        rsvp: rsvpFilter,
        checkIn: checkInFilter,
        dietary: dietaryFilter,
        meal: mealFilter,
    });
    const hasActiveFilters = activeFilterCount > 0 || filter.trim() !== "";

    const clearFilters = () => {
        setRsvpFilter("all");
        setCheckInFilter("all");
        setDietaryFilter("all");
        setMealFilter("all");
        onFilterChange("");
    };

    const closeMoreMenu = (returnFocus: boolean) => {
        setMoreMenuOpen(false);
        if (returnFocus) moreMenuTriggerRef.current?.focus();
    };

    const handleMoreMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
        const items = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='menuitem']:not(:disabled)"),
        );
        const index = items.indexOf(document.activeElement as HTMLButtonElement);

        if (event.key === "ArrowDown") {
            event.preventDefault();
            items[(index + 1) % items.length]?.focus();
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            items[(index - 1 + items.length) % items.length]?.focus();
        } else if (event.key === "Home") {
            event.preventDefault();
            items[0]?.focus();
        } else if (event.key === "End") {
            event.preventDefault();
            items[items.length - 1]?.focus();
        } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closeMoreMenu(true);
        } else if (event.key === "Tab") {
            setMoreMenuOpen(false);
        }
    };

    useEffect(() => {
        if (!moreMenuOpen) return;

        moreMenuRef.current?.querySelector<HTMLButtonElement>("[role='menuitem']:not(:disabled)")?.focus();

        const handlePointerDown = (event: MouseEvent) => {
            if (!moreMenuRef.current?.contains(event.target as Node)) setMoreMenuOpen(false);
        };

        document.addEventListener("mousedown", handlePointerDown);
        return () => document.removeEventListener("mousedown", handlePointerDown);
    }, [moreMenuOpen]);

    useEffect(() => {
        if (!filtersOpen) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setFiltersOpen(false);
                filterButtonRef.current?.focus();
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [filtersOpen]);

    useEffect(() => {
        if (!isFullscreen) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setIsFullscreen(false);
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        const originalHtmlOverflow = document.documentElement.style.overflow;
        const originalBodyOverflow = document.body.style.overflow;
        document.documentElement.style.overflow = "hidden";
        document.body.style.overflow = "hidden";

        return () => {
            setSearchOpen(false);
            window.removeEventListener("keydown", handleKeyDown);
            document.documentElement.style.overflow = originalHtmlOverflow;
            document.body.style.overflow = originalBodyOverflow;
        };
    }, [isFullscreen]);

    useEffect(() => {
        if (searchOpen) searchInputRef.current?.focus();
    }, [searchOpen]);

    const search = filter.trim().toLowerCase();

    const masterRows = useMemo(
        () =>
            rows.filter((row) => {
                const checkedTotal = row.guests.reduce(
                    (count, g) => count + (g.churchCheckedIn ? 1 : 0) + (g.dinnerCheckedIn ? 1 : 0),
                    0,
                );
                const attendeeTotal = row.rsvp
                    ? row.guests.reduce(
                          (count, g) => count + (g.churchAttending ? 1 : 0) + (g.dinnerAttending ? 1 : 0),
                          0,
                      )
                    : 0;
                const groupRemarks = joinRemarks(
                    row.rsvp?.generalNotes,
                    row.notes,
                    ...row.guests.map((g) => g.remarks),
                );
                const hasDietaryPreference = row.guests.some((g) => Boolean(g.dietaryPreference.trim()));
                const hasMatchingMeal =
                    mealFilter === "all" ||
                    Boolean(row.rsvp && row.guests.some((g) => g.dinnerAttending && g.dinnerMeal === mealFilter));

                if (rsvpFilter === "rsvped" && !row.rsvp) return false;
                if (rsvpFilter === "pending" && row.rsvp) return false;
                if (checkInFilter === "checked" && checkedTotal === 0) return false;
                if (checkInFilter === "not_checked" && attendeeTotal > 0 && checkedTotal >= attendeeTotal) return false;
                if (checkInFilter === "not_checked" && attendeeTotal === 0) return false;
                if (dietaryFilter === "present" && !hasDietaryPreference) return false;
                if (dietaryFilter === "none" && hasDietaryPreference) return false;
                if (!hasMatchingMeal) return false;

                if (!search) return true;

                return includesSearch(
                    [
                        getInviteName(row),
                        row.invitePassword,
                        ...row.guests.flatMap((g) => [
                            g.name,
                            g.customName,
                            g.dinnerMeal,
                            g.dietaryPreference,
                            g.remarks,
                        ]),
                        groupRemarks,
                    ],
                    search,
                );
            }),
        [checkInFilter, dietaryFilter, mealFilter, rows, rsvpFilter, search],
    );

    const churchRows = useMemo(
        () =>
            rows.flatMap((row) => {
                if (rsvpFilter === "rsvped" && !row.rsvp) return [];
                if (rsvpFilter === "pending" && row.rsvp) return [];
                if (!row.rsvp) return [];

                return row.guests
                    .filter((guest) => guest.churchAttending)
                    .map((guest) => ({
                        key: `church:${row.id}:${guest.id}`,
                        row,
                        guest,
                        displayName: getGuestDisplayName(guest),
                        checked: guest.churchCheckedIn,
                        remarks: joinRemarks(guest.remarks, row.rsvp?.generalNotes),
                    }))
                    .filter((item) => {
                        if (checkInFilter === "checked" && !item.checked) return false;
                        if (checkInFilter === "not_checked" && item.checked) return false;
                        if (dietaryFilter === "present" && !item.guest.dietaryPreference.trim()) return false;
                        if (dietaryFilter === "none" && item.guest.dietaryPreference.trim()) return false;
                        if (mealFilter !== "all") return false;
                        if (!search) return true;

                        return includesSearch(
                            [
                                item.displayName,
                                item.guest.name,
                                item.guest.dietaryPreference,
                                getInviteName(item.row),
                                item.row.invitePassword,
                                item.remarks,
                            ],
                            search,
                        );
                    });
            }),
        [checkInFilter, dietaryFilter, mealFilter, rows, rsvpFilter, search],
    );

    const dinnerRows = useMemo(
        () =>
            rows.flatMap((row) => {
                if (rsvpFilter === "rsvped" && !row.rsvp) return [];
                if (rsvpFilter === "pending" && row.rsvp) return [];
                if (!row.rsvp) return [];

                return row.guests
                    .filter((guest) => guest.dinnerAttending)
                    .map((guest) => ({
                        key: `dinner:${row.id}:${guest.id}`,
                        row,
                        guest,
                        displayName: getGuestDisplayName(guest),
                        checked: guest.dinnerCheckedIn,
                        remarks: joinRemarks(guest.remarks, row.rsvp?.generalNotes),
                    }))
                    .filter((item) => {
                        if (checkInFilter === "checked" && !item.checked) return false;
                        if (checkInFilter === "not_checked" && item.checked) return false;
                        if (dietaryFilter === "present" && !item.guest.dietaryPreference.trim()) return false;
                        if (dietaryFilter === "none" && item.guest.dietaryPreference.trim()) return false;
                        if (mealFilter !== "all" && item.guest.dinnerMeal !== mealFilter) return false;
                        if (!search) return true;

                        return includesSearch(
                            [
                                item.displayName,
                                item.guest.name,
                                item.guest.dinnerMeal,
                                item.guest.dietaryPreference,
                                getInviteName(item.row),
                                item.row.invitePassword,
                                item.remarks,
                            ],
                            search,
                        );
                    });
            }),
        [checkInFilter, dietaryFilter, mealFilter, rows, rsvpFilter, search],
    );

    const masterPagination = usePagination(masterRows, [view, filter, rsvpFilter, checkInFilter, dietaryFilter, mealFilter]);
    const churchPagination = usePagination(churchRows, [view, filter, rsvpFilter, checkInFilter, dietaryFilter, mealFilter]);
    const dinnerPagination = usePagination(dinnerRows, [view, filter, rsvpFilter, checkInFilter, dietaryFilter, mealFilter]);
    const activePagination =
        view === "master" ? masterPagination : view === "church" ? churchPagination : dinnerPagination;

    const activePage = activePagination.page;

    useEffect(() => {
        if (listScrollerRef.current) listScrollerRef.current.scrollTop = 0;
    }, [activePage, view]);

    const visibleMasterRows = view === "master" ? masterRows : rows;
    const visibleRowCount =
        view === "master" ? masterRows.length : view === "church" ? churchRows.length : dinnerRows.length;
    const tableColSpan = view === "master" ? 5 : view === "church" ? 7 : 8;

    const churchAttendeeCount = useMemo(
        () => rows.reduce((total, row) => total + (row.rsvp ? row.guests.filter((g) => g.churchAttending).length : 0), 0),
        [rows],
    );

    const churchCheckedInCount = useMemo(
        () => rows.reduce((total, row) => total + row.guests.filter((g) => g.churchCheckedIn).length, 0),
        [rows],
    );

    const dinnerAttendeeCount = useMemo(
        () => rows.reduce((total, row) => total + (row.rsvp ? row.guests.filter((g) => g.dinnerAttending).length : 0), 0),
        [rows],
    );

    const dinnerCheckedInCount = useMemo(
        () => rows.reduce((total, row) => total + row.guests.filter((g) => g.dinnerCheckedIn).length, 0),
        [rows],
    );

    const updateToolbarMenuPosition = () => {
        const rect = toolbarMenuTriggerRef.current?.getBoundingClientRect();
        if (!rect) return;

        setToolbarMenuPosition({
            left: rect.right - 180,
            top: rect.bottom + 8,
            width: 180,
        });
    };

    const updateRowMenuPosition = (rowKey: string) => {
        const trigger = rowActionTriggerRefs.current[rowKey];
        const rect = trigger?.getBoundingClientRect();
        if (!rect) return;

        setRowMenuPosition({
            left: rect.right - 176,
            top: rect.bottom + 8,
            width: 176,
        });
    };

    const toggleToolbarMenu = () => {
        updateToolbarMenuPosition();
        setToolbarMenuOpen((value) => !value);
        setRowMenuOpenKey(null);
        setRowMenuRow(null);
    };

    const toggleRowMenu = (rowKey: string, row: AdminInviteRow) => {
        if (rowMenuOpenKey === rowKey) {
            setRowMenuOpenKey(null);
            setRowMenuRow(null);
            return;
        }

        updateRowMenuPosition(rowKey);
        setRowMenuOpenKey(rowKey);
        setRowMenuRow(row);
        setToolbarMenuOpen(false);
    };

    useEffect(() => {
        if (!toolbarMenuOpen && !rowMenuOpenKey) return;

        const handlePointerDown = (event: MouseEvent) => {
            const target = event.target as Node;
            const activeRowTrigger = rowMenuOpenKey ? rowActionTriggerRefs.current[rowMenuOpenKey] : null;

            if (
                toolbarMenuTriggerRef.current?.contains(target) ||
                toolbarMenuRef.current?.contains(target) ||
                activeRowTrigger?.contains(target) ||
                rowMenuRef.current?.contains(target)
            ) {
                return;
            }

            setToolbarMenuOpen(false);
            setRowMenuOpenKey(null);
            setRowMenuRow(null);
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setToolbarMenuOpen(false);
                setRowMenuOpenKey(null);
                setRowMenuRow(null);
            }
        };

        const handleReposition = () => {
            if (toolbarMenuOpen) updateToolbarMenuPosition();
            if (rowMenuOpenKey) updateRowMenuPosition(rowMenuOpenKey);
        };

        document.addEventListener("mousedown", handlePointerDown);
        window.addEventListener("keydown", handleKeyDown);
        window.addEventListener("scroll", handleReposition, true);
        window.addEventListener("resize", handleReposition);

        return () => {
            document.removeEventListener("mousedown", handlePointerDown);
            window.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("scroll", handleReposition, true);
            window.removeEventListener("resize", handleReposition);
        };
    }, [toolbarMenuOpen, rowMenuOpenKey]);

    const renderActionButton = (rowKey: string, row: AdminInviteRow) => (
        <div className="flex justify-end">
            <button
                ref={(node) => {
                    rowActionTriggerRefs.current[rowKey] = node;
                }}
                className="inline-flex size-11 cursor-pointer items-center justify-center rounded-xs border border-taupe/20 text-ink transition hover:border-ink hover:bg-cream"
                aria-label={`Actions for ${getInviteName(row)}`}
                title="Actions"
                type="button"
                onClick={() => toggleRowMenu(rowKey, row)}
            >
                <MoreHorizontal size={16} className="shrink-0" />
            </button>
        </div>
    );

    const renderMasterCards = () => (
        <ul aria-label="Invites list" className="space-y-3">
            {masterPagination.pageItems.map((row) => {
                const churchGuests = row.guests.filter((g) => g.churchInvited);
                const dinnerGuests = row.guests.filter((g) => g.dinnerInvited);
                const remarks = joinRemarks(row.rsvp?.generalNotes, ...row.guests.map((g) => g.remarks));

                return (
                    <li
                        key={row.id}
                        className="rounded-xs border border-taupe/20 bg-cream/30 p-4 shadow-xs"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-taupe/15 pb-3">
                            <p className="min-w-0 flex-1 basis-40 font-display text-xl leading-snug text-ink">
                                {getInviteName(row)}
                            </p>
                            <div className="shrink-0 text-sm text-ink/80">
                                <InviteStatus row={row} onInviteMessage={onInviteMessage} onRetryNotion={onRetryNotion} />
                            </div>
                        </div>

                        <div className="mt-3 space-y-2 text-base leading-relaxed text-ink/80">
                            {churchGuests.length > 0 ? (
                                <p>
                                    <span className="font-medium text-ink">Church: </span>
                                    <GuestNameList guests={churchGuests} />
                                    <span className="ml-2 text-caption text-ink/70">
                                        ({churchGuests.length} invited)
                                    </span>
                                </p>
                            ) : null}
                            {dinnerGuests.length > 0 ? (
                                <p>
                                    <span className="font-medium text-ink">Dinner: </span>
                                    <GuestNameList guests={dinnerGuests} />
                                    <span className="ml-2 text-caption text-ink/70">
                                        ({dinnerGuests.length} invited)
                                    </span>
                                </p>
                            ) : null}
                            {remarks ? (
                                <p className="text-sm text-ink/80">
                                    <span className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                        Remarks:{" "}
                                    </span>
                                    {remarks}
                                </p>
                            ) : null}
                        </div>

                        <MobileCardActions
                            row={row}
                            onInviteMessage={onInviteMessage}
                            onEditRsvp={onEditRsvp}
                        />
                    </li>
                );
            })}
        </ul>
    );

    const renderAttendeeCards = (eventType: CheckInEventType) => {
        const items = eventType === "ceremony" ? churchPagination.pageItems : dinnerPagination.pageItems;
        return (
            <ul aria-label={eventType === "ceremony" ? "Church attendees list" : "Dinner attendees list"} className="space-y-3">
                {items.map(({ key, row, guest, displayName, checked, remarks }) => (
                    <li
                        key={key}
                        className={`rounded-xs border p-4 shadow-xs transition-colors ${
                            checked ? "border-sage/50 bg-sage/10" : "border-taupe/20 bg-cream/30"
                        }`}
                    >
                        <div className="flex items-center justify-between gap-3 border-b border-taupe/15 pb-3">
                            <div className="flex min-w-0 items-center gap-2">
                                <AttendeeCheckInCheckbox
                                    checked={checked}
                                    attendeeName={displayName}
                                    onToggle={() => onToggleCheckIn(row, eventType, guest.id)}
                                    sizeClassName="size-11"
                                />
                                <div className="min-w-0">
                                    <p className="font-medium text-ink">
                                        {displayName}
                                        {guest.isPlusOne ? <PlusOneBadge /> : null}
                                    </p>
                                    <p className="text-sm text-ink/75">{getInviteName(row)}</p>
                                </div>
                            </div>
                            <div className="shrink-0 text-sm text-ink/80">
                                <InviteStatus row={row} onInviteMessage={onInviteMessage} onRetryNotion={onRetryNotion} />
                            </div>
                        </div>

                        <dl className="mt-3 space-y-2 text-sm text-ink/80">
                            {eventType === "dinner" ? (
                                <div className="flex items-start justify-between gap-3">
                                    <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                        Meal
                                    </dt>
                                    <dd className="text-right text-ink">{guest.dinnerMeal}</dd>
                                </div>
                            ) : null}
                            <div className="flex items-start justify-between gap-3">
                                <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                    Dietary
                                </dt>
                                <dd className="text-right text-ink">
                                    {guest.dietaryPreference || <EmptyValue />}
                                </dd>
                            </div>
                            {remarks ? (
                                <div className="flex items-start justify-between gap-3">
                                    <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                        Remarks
                                    </dt>
                                    <dd className="text-right text-ink">{remarks}</dd>
                                </div>
                            ) : null}
                        </dl>

                        <MobileCardActions
                            row={row}
                            onInviteMessage={onInviteMessage}
                            onEditRsvp={onEditRsvp}
                        />
                    </li>
                ))}
            </ul>
        );
    };

    const renderMasterRows = () =>
        masterPagination.pageItems.map((row) => {
            const churchGuests = row.guests.filter((g) => g.churchInvited);
            const dinnerGuests = row.guests.filter((g) => g.dinnerInvited);
            const remarks = joinRemarks(row.rsvp?.generalNotes, ...row.guests.map((g) => g.remarks));

            return (
                <tr key={row.id} className="transition-colors hover:bg-cream/25">
                    <td className="py-3 pl-4 pr-4 sm:pl-6">
                        <span className="block font-medium text-ink">{getInviteName(row)}</span>
                    </td>
                    <td className="py-3 pr-4">
                        <div className="space-y-2">
                            {churchGuests.length > 0 ? (
                                <p>
                                    <span className="font-medium">Church: </span>
                                    <GuestNameList guests={churchGuests} />
                                    <span className="ml-2 text-caption text-ink/65">
                                        ({churchGuests.length} invited)
                                    </span>
                                </p>
                            ) : null}
                            {dinnerGuests.length > 0 ? (
                                <p>
                                    <span className="font-medium">Dinner: </span>
                                    <GuestNameList guests={dinnerGuests} />
                                    <span className="ml-2 text-caption text-ink/65">
                                        ({dinnerGuests.length} invited)
                                    </span>
                                </p>
                            ) : null}
                        </div>
                    </td>
                    <td className="py-3 pr-4">
                        <InviteStatus row={row} onInviteMessage={onInviteMessage} onRetryNotion={onRetryNotion} />
                    </td>
                    <td className="max-w-72 py-3 pr-4 text-ink/80">{remarks || <EmptyValue />}</td>
                    <td className="py-3 pr-4 sm:pr-6">{renderActionButton(row.id, row)}</td>
                </tr>
            );
        });

    const renderChurchRows = () =>
        churchPagination.pageItems.map(({ key, row, guest, displayName, checked, remarks }) => (
            <tr
                key={key}
                className={`transition-colors ${checked ? "bg-sage/10 hover:bg-sage/15" : "hover:bg-cream/25"}`}
            >
                <td className="py-2 pl-4 pr-4 sm:pl-6">
                    <AttendeeCheckInCheckbox
                        checked={checked}
                        attendeeName={displayName}
                        onToggle={() => onToggleCheckIn(row, "ceremony", guest.id)}
                    />
                </td>
                <td className="py-3 pr-4">
                    <span className="font-medium text-ink">
                        {displayName}
                        {guest.isPlusOne ? <PlusOneBadge /> : null}
                    </span>
                </td>
                <td className="py-3 pr-4 text-ink/80">{getInviteName(row)}</td>
                <td className="py-3 pr-4">
                    <InviteStatus row={row} onInviteMessage={onInviteMessage} onRetryNotion={onRetryNotion} />
                </td>
                <td className="py-3 pr-4 text-ink/80">{guest.dietaryPreference || <EmptyValue />}</td>
                <td className="max-w-72 py-3 pr-4 text-ink/80">{remarks || <EmptyValue />}</td>
                <td className="py-3 pr-4 sm:pr-6">{renderActionButton(key, row)}</td>
            </tr>
        ));

    const renderDinnerRows = () =>
        dinnerPagination.pageItems.map(({ key, row, guest, displayName, checked, remarks }) => (
            <tr
                key={key}
                className={`transition-colors ${checked ? "bg-sage/10 hover:bg-sage/15" : "hover:bg-cream/25"}`}
            >
                <td className="py-2 pl-4 pr-4 sm:pl-6">
                    <AttendeeCheckInCheckbox
                        checked={checked}
                        attendeeName={displayName}
                        onToggle={() => onToggleCheckIn(row, "dinner", guest.id)}
                    />
                </td>
                <td className="py-3 pr-4">
                    <span className="font-medium text-ink">
                        {displayName}
                        {guest.isPlusOne ? <PlusOneBadge /> : null}
                    </span>
                </td>
                <td className="py-3 pr-4 text-ink/80">{getInviteName(row)}</td>
                <td className="py-3 pr-4">
                    <InviteStatus row={row} onInviteMessage={onInviteMessage} onRetryNotion={onRetryNotion} />
                </td>
                <td className="py-3 pr-4 text-ink/80">{guest.dinnerMeal}</td>
                <td className="py-3 pr-4 text-ink/80">{guest.dietaryPreference || <EmptyValue />}</td>
                <td className="max-w-72 py-3 pr-4 text-ink/80">{remarks || <EmptyValue />}</td>
                <td className="py-3 pr-4 sm:pr-6">{renderActionButton(key, row)}</td>
            </tr>
        ));

    const renderMoreMenu = () => (
        <div ref={moreMenuRef} className="relative lg:hidden">
            <button
                ref={moreMenuTriggerRef}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xs border border-taupe/20 bg-white px-3 text-ink transition hover:border-ink hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                type="button"
                aria-haspopup="menu"
                aria-expanded={moreMenuOpen}
                aria-label="More actions"
                onClick={() => setMoreMenuOpen((value) => !value)}
            >
                <MoreHorizontal size={16} className="shrink-0" />
            </button>
            {moreMenuOpen ? (
                <div
                    role="menu"
                    aria-label="More actions"
                    className="absolute right-0 top-full z-40 mt-2 w-56 rounded-xs border border-taupe/20 bg-white p-1 shadow-md"
                    onKeyDown={handleMoreMenuKeyDown}
                >
                    {[
                        { label: "Notion Sync", icon: CloudDownload, onSelect: onSyncNotion, disabled: false },
                        { label: "Refresh", icon: RefreshCw, onSelect: onRefresh, disabled: refreshing },
                        {
                            label: isFullscreen ? "Exit fullscreen" : "Fullscreen",
                            icon: isFullscreen ? Minimize2 : Maximize2,
                            onSelect: () => setIsFullscreen((prev) => !prev),
                            disabled: false,
                        },
                        {
                            label: "Export CSV",
                            icon: Download,
                            onSelect: () => onExport(visibleMasterRows),
                            disabled: false,
                        },
                    ].map(({ label, icon: Icon, onSelect, disabled }) => (
                        <button
                            key={label}
                            className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xs px-3 text-left text-sm text-ink transition hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50"
                            type="button"
                            role="menuitem"
                            disabled={disabled}
                            onClick={() => {
                                closeMoreMenu(false);
                                onSelect();
                            }}
                        >
                            <Icon size={16} className="shrink-0" aria-hidden="true" />
                            {label}
                        </button>
                    ))}
                </div>
            ) : null}
        </div>
    );

    const renderFilterPanel = (className: string) => (
        <div id="invite-filters" className={`${className} ${filtersOpen ? "grid" : "hidden"}`}>
            <FilterSelect
                value={rsvpFilter}
                onChange={(value) => setRsvpFilter(value as RsvpFilter)}
                ariaLabel="Filter RSVP status"
            >
                <option value="all">All RSVPs</option>
                <option value="rsvped">RSVPed</option>
                <option value="pending">Pending</option>
            </FilterSelect>
            <FilterSelect
                value={checkInFilter}
                onChange={(value) => setCheckInFilter(value as CheckInFilter)}
                ariaLabel="Filter check-in status"
            >
                <option value="all">All check-ins</option>
                <option value="checked">Checked in</option>
                <option value="not_checked">Not checked in</option>
            </FilterSelect>
            <FilterSelect
                value={dietaryFilter}
                onChange={(value) => setDietaryFilter(value as DietaryFilter)}
                ariaLabel="Filter dietary preference"
            >
                <option value="all">All dietary</option>
                <option value="none">No dietary</option>
                <option value="present">Dietary present</option>
            </FilterSelect>
            <FilterSelect
                value={mealFilter}
                onChange={(value) => setMealFilter(value as MealFilter)}
                ariaLabel="Filter meal option"
            >
                <option value="all">All meals</option>
                {dinnerMealOptions.map((option) => (
                    <option key={option} value={option}>
                        {option}
                    </option>
                ))}
            </FilterSelect>
        </div>
    );

    const reducedMotion = prefersReducedMotion();
    const tabs = [
        { value: "master", label: "Master", icon: List },
        { value: "church", label: "Church", icon: Church },
        { value: "dinner", label: "Dinner", icon: Utensils },
    ] as const;
    const barButtonClass =
        "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xs border text-ink transition hover:border-ink hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

    const renderFullscreenBar = () => (
        <div
            data-testid="fullscreen-bar"
            data-hidden={barHidden}
            className={`absolute inset-x-0 top-0 z-30 border-b border-taupe/15 bg-white px-2 pt-1 ${
                reducedMotion ? "" : "transition-transform duration-200"
            } ${barHidden ? "-translate-y-full" : "translate-y-0"}`}
        >
            <div className="flex items-center gap-1">
                {searchOpen ? (
                    <input
                        ref={searchInputRef}
                        className="min-h-11 min-w-0 flex-1 rounded-xs border border-taupe/20 bg-white px-3 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        value={filter}
                        onChange={(event) => onFilterChange(event.target.value)}
                        placeholder="Filter by name, meal, dietary, remarks"
                        aria-label="Filter invites"
                    />
                ) : (
                    <div className="flex min-w-0 flex-1 items-baseline gap-2 pl-1">
                        <h2 className="font-display text-xl text-ink">Invites</h2>
                        <span
                            className="truncate text-caption text-ink/70"
                            title={
                                view === "master"
                                    ? undefined
                                    : `${visibleRowCount} attendees shown`
                            }
                        >
                            {view === "master"
                                ? `${visibleRowCount} invites`
                                : `${view === "church" ? churchCheckedInCount : dinnerCheckedInCount}/${
                                      view === "church" ? churchAttendeeCount : dinnerAttendeeCount
                                  } checked in`}
                        </span>
                    </div>
                )}
                <button
                    className={`${barButtonClass} border-ink bg-ink text-white hover:bg-ink/90 hover:text-white`}
                    type="button"
                    onClick={exitFullscreen}
                    aria-label="Exit fullscreen (Esc)"
                    title="Exit fullscreen (Esc)"
                >
                    <Minimize2 size={16} className="shrink-0" />
                </button>
                <button
                    className={`${barButtonClass} ${
                        searchOpen || filter.trim() ? "border-ink bg-cream" : "border-taupe/20 bg-white"
                    }`}
                    type="button"
                    aria-expanded={searchOpen}
                    aria-label={searchOpen ? "Close search" : "Search invites"}
                    title={searchOpen ? "Close search" : "Search invites"}
                    onClick={() => setSearchOpen((value) => !value)}
                >
                    {searchOpen ? (
                        <X size={16} className="shrink-0" />
                    ) : (
                        <Search size={16} className="shrink-0" />
                    )}
                </button>
                <button
                    ref={filterButtonRef}
                    className={`${barButtonClass} gap-1 ${
                        activeFilterCount > 0 || filtersOpen ? "border-ink bg-cream" : "border-taupe/20 bg-white"
                    }`}
                    type="button"
                    aria-expanded={filtersOpen}
                    aria-controls="invite-filters"
                    aria-label={activeFilterCount > 0 ? `Filters, ${activeFilterCount} active` : "Filters"}
                    onClick={() => setFiltersOpen((value) => !value)}
                >
                    <SlidersHorizontal size={16} className="shrink-0" />
                    {activeFilterCount > 0 ? (
                        <span className="text-xs font-semibold" data-testid="active-filter-count">
                            {activeFilterCount}
                        </span>
                    ) : null}
                </button>
                {renderMoreMenu()}
            </div>
            <div className="mt-1 grid grid-cols-3 gap-1 pb-1">
                {tabs.map(({ value, label, icon: Icon }) => (
                    <button
                        key={value}
                        className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xs border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                            view === value
                                ? "border-ink bg-ink text-white shadow-xs"
                                : "border-taupe/20 bg-white text-ink/75 hover:border-ink hover:bg-cream hover:text-ink"
                        }`}
                        type="button"
                        aria-pressed={view === value}
                        aria-label={label}
                        title={label}
                        onClick={() => setView(value)}
                    >
                        <Icon size={20} className="shrink-0" aria-hidden="true" />
                    </button>
                ))}
            </div>
            {renderFilterPanel(
                "absolute inset-x-0 top-full grid-cols-2 gap-3 border-b border-taupe/15 bg-white p-3 shadow-md",
            )}
        </div>
    );

    return (
        <section
            ref={sectionRef}
            id="invites"
            className={`scroll-mt-24 transition-all ${
                compactFullscreen
                    ? "fixed inset-0 z-50 flex flex-col overflow-hidden bg-white pb-[env(safe-area-inset-bottom)]"
                    : isFullscreen
                      ? "fixed inset-0 z-50 flex flex-col overflow-hidden bg-white p-6 sm:px-10 sm:py-8 md:px-12 lg:px-16 lg:py-10"
                      : "rounded-xs border border-taupe/15 bg-white/95 p-6 shadow-xs"
            }`}
            aria-busy={loading || refreshing}
        >
            {compactFullscreen ? renderFullscreenBar() : null}

            {compactFullscreen ? null : (
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                        <h2 className="font-display text-3xl text-ink">Invites &amp; RSVP</h2>
                        <p className="mt-1 text-base leading-relaxed text-ink/80">
                            Add and edit guests here, then invite, edit RSVPs, and check in. Notion Sync pulls in Notion-only columns and reviews any Notion edits to guest details.
                        </p>
                    </div>
                    <div className="ml-auto hidden w-full flex-wrap justify-end gap-2 md:w-auto lg:flex">
                        <Button onClick={onSyncNotion}>
                            <CloudDownload size={16} className="shrink-0" />
                            Notion Sync
                        </Button>
                        <Button
                            variant="secondary"
                            className="min-w-11 px-3"
                            onClick={onRefresh}
                            disabled={refreshing}
                            aria-label="Refresh invites"
                            title={refreshing ? "Refreshing" : "Refresh"}
                        >
                            <RefreshCw size={16} className={refreshing ? "shrink-0 animate-spin" : "shrink-0"} />
                        </Button>
                        <button
                            className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xs border px-3 text-sm font-medium transition ${
                                isFullscreen
                                    ? "border-ink bg-ink text-white shadow-xs hover:bg-ink/90"
                                    : "border-taupe/20 bg-white/85 text-ink hover:border-ink hover:bg-cream"
                            }`}
                            type="button"
                            onClick={() => setIsFullscreen((prev) => !prev)}
                            aria-label={isFullscreen ? "Exit fullscreen (Esc)" : "Fullscreen table"}
                            title={isFullscreen ? "Exit fullscreen (Esc)" : "Fullscreen table"}
                        >
                            {isFullscreen ? <Minimize2 size={16} className="shrink-0" /> : <Maximize2 size={16} className="shrink-0" />}
                            <span className={isFullscreen ? "inline" : "hidden sm:inline"}>
                                {isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                            </span>
                        </button>
                        <button
                            ref={toolbarMenuTriggerRef}
                            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xs border border-taupe/20 bg-white/85 px-3 text-ink transition hover:border-ink hover:bg-cream"
                            type="button"
                            aria-expanded={toolbarMenuOpen}
                            aria-label="CSV actions"
                            title="CSV actions"
                            onClick={toggleToolbarMenu}
                        >
                            <MoreHorizontal size={16} className="shrink-0" />
                        </button>
                    </div>
                </div>
            )}

            {compactFullscreen ? null : (
                <div className="sticky top-16 z-30 -mx-2 mt-3 border-b border-taupe/15 bg-white px-2 py-3 lg:static lg:mx-0 lg:mt-5 lg:border-0 lg:p-0">
                    <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
                        {[
                            { value: "master", label: "Master", icon: List },
                            { value: "church", label: "Church", icon: Church },
                            { value: "dinner", label: "Dinner", icon: Utensils },
                        ].map(({ value, label, icon: Icon }) => (
                            <button
                                key={value}
                                className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xs border px-3 text-control font-medium transition sm:px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                    view === value
                                        ? "border-ink bg-ink text-white shadow-xs"
                                        : "border-taupe/20 bg-white text-ink/75 hover:border-ink hover:bg-cream hover:text-ink"
                                }`}
                                type="button"
                                aria-pressed={view === value}
                                onClick={() => setView(value as TableView)}
                            >
                                <Icon size={16} className="shrink-0" aria-hidden="true" />
                                {label}
                            </button>
                        ))}
                    </div>

                    <div className="mt-3 flex gap-2 lg:mt-4">
                        <input
                            className="min-h-11 min-w-0 flex-1 rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                            value={filter}
                            onChange={(event) => onFilterChange(event.target.value)}
                            placeholder="Filter by name, meal, dietary, remarks"
                            aria-label="Filter invites"
                        />
                        <button
                            ref={filterButtonRef}
                            className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-xs border px-3 text-ink transition hover:border-ink hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:hidden ${
                                activeFilterCount > 0 || filtersOpen ? "border-ink bg-cream" : "border-taupe/20 bg-white"
                            }`}
                            type="button"
                            aria-expanded={filtersOpen}
                            aria-controls="invite-filters"
                            aria-label={activeFilterCount > 0 ? `Filters, ${activeFilterCount} active` : "Filters"}
                            onClick={() => setFiltersOpen((value) => !value)}
                        >
                            <SlidersHorizontal size={16} className="shrink-0" />
                            {activeFilterCount > 0 ? (
                                <span className="text-xs font-semibold" data-testid="active-filter-count">
                                    {activeFilterCount}
                                </span>
                            ) : null}
                        </button>
                        {renderMoreMenu()}
                    </div>

                    {renderFilterPanel("mt-3 grid-cols-2 gap-3 md:grid-cols-4 lg:grid")}
                </div>
            )}

            {compactFullscreen ? null : (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="flex flex-wrap items-center gap-x-4 text-sm text-ink/75">
                        <span>
                            <strong className="font-semibold text-ink">{visibleRowCount}</strong>{" "}
                            {view === "master" ? "invites" : "attendees"}
                        </span>
                        <Link
                            to={inviteTemplatesPath}
                            className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-4 transition hover:text-taupe"
                        >
                            Edit templates
                        </Link>
                    </p>
                    {view !== "master" ? (
                        <div className="inline-flex items-center gap-2 rounded-xs border border-sage/40 bg-sage/10 px-3 py-1 text-xs font-medium text-ink">
                            <Check size={12} className="shrink-0 text-sage-text" />
                            <span>
                                {view === "church"
                                    ? `${churchCheckedInCount} of ${churchAttendeeCount} checked in`
                                    : `${dinnerCheckedInCount} of ${dinnerAttendeeCount} checked in`}
                            </span>
                        </div>
                    ) : null}
                </div>
            )}

            {refreshing && !compactFullscreen ? (
                <p className="mt-4 inline-flex items-center gap-2 text-sm text-ink/75">
                    <LoaderCircle size={16} className="animate-spin text-ink" />
                    Refreshing dashboard...
                </p>
            ) : null}

            {/* Mobile stacked cards */}
            <div
                ref={listScrollerRef}
                data-testid="invite-list-scroller"
                className={`lg:hidden ${
                    compactFullscreen
                        ? "min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3 pt-29"
                        : isFullscreen
                          ? "mt-5 min-h-0 flex-1 overflow-y-auto"
                          : "mt-5"
                }`}
            >
                {loading ? (
                    <div className="space-y-3" aria-label="Loading invites">
                        {Array.from({ length: 3 }).map((_, index) => (
                            <div
                                key={index}
                                className="rounded-xs border border-taupe/15 bg-cream/30 p-4"
                            >
                                <div className="h-5 w-1/2 animate-pulse rounded-xs bg-taupe/15" />
                                <div className="mt-3 h-4 w-2/3 animate-pulse rounded-xs bg-taupe/15" />
                                <div className="mt-4 h-11 w-full animate-pulse rounded-xs bg-taupe/15" />
                            </div>
                        ))}
                    </div>
                ) : visibleRowCount === 0 ? (
                    <div className="rounded-xs border border-taupe/15 bg-cream/30 px-4 py-8 text-center italic text-ink/70">
                        No matching records found.
                        {hasActiveFilters ? (
                            <div className="mt-4 not-italic">
                                <Button variant="secondary" className="min-h-11 px-4" onClick={clearFilters}>
                                    Clear filters
                                </Button>
                            </div>
                        ) : null}
                    </div>
                ) : view === "master" ? (
                    renderMasterCards()
                ) : view === "church" ? (
                    renderAttendeeCards("ceremony")
                ) : (
                    renderAttendeeCards("dinner")
                )}
            </div>

            {/* Desktop table */}
            <div
                className={`mt-5 hidden overflow-x-auto lg:block ${
                    isFullscreen ? "min-h-0 flex-1 overflow-y-auto rounded-xs border border-taupe/15" : "overflow-y-visible"
                }`}
            >
                <table className="w-full min-w-180 text-left text-sm">
                    <thead className="sticky top-0 z-10 border-b border-taupe/15 bg-white text-taupe shadow-xs">
                        {view === "master" ? (
                            <tr>
                                <th className="bg-white py-3 pl-4 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe sm:pl-6">Invite</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Guests</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Status</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Remarks</th>
                                <th className="w-16 bg-white py-3 pr-4 text-right text-xs font-semibold uppercase tracking-[0.16em] text-taupe sm:w-20 sm:pr-6">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        ) : view === "church" ? (
                            <tr>
                                <th
                                    className="w-20 whitespace-nowrap bg-white py-3 pl-4 pr-4 text-left text-xs font-semibold uppercase tracking-[0.16em] text-taupe sm:w-24 sm:pl-6"
                                    aria-label="Check-in"
                                >
                                    Check
                                </th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Attendee</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Invite</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Status</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Dietary</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Remarks</th>
                                <th className="w-16 bg-white py-3 pr-4 text-right text-xs font-semibold uppercase tracking-[0.16em] text-taupe sm:w-20 sm:pr-6">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        ) : (
                            <tr>
                                <th
                                    className="w-20 whitespace-nowrap bg-white py-3 pl-4 pr-4 text-left text-xs font-semibold uppercase tracking-[0.16em] text-taupe sm:w-24 sm:pl-6"
                                    aria-label="Check-in"
                                >
                                    Check
                                </th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Attendee</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Invite</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Status</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Meal</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Dietary</th>
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Remarks</th>
                                <th className="w-16 bg-white py-3 pr-4 text-right text-xs font-semibold uppercase tracking-[0.16em] text-taupe sm:w-20 sm:pr-6">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        )}
                    </thead>
                    <tbody className="divide-y divide-taupe/10">
                        {loading
                            ? Array.from({ length: 5 }).map((_, index) => (
                                  <tr key={index}>
                                      {Array.from({ length: tableColSpan }).map((__, cellIndex) => (
                                          <td
                                              key={cellIndex}
                                              className={`py-3 ${
                                                  cellIndex === 0
                                                      ? "pl-4 pr-4 sm:pl-6"
                                                      : cellIndex === tableColSpan - 1
                                                        ? "pr-4 sm:pr-6"
                                                        : "pr-4"
                                              }`}
                                          >
                                              <div className="h-4 w-full max-w-32 animate-pulse rounded-xs bg-taupe/15" />
                                              {cellIndex < 3 ? (
                                                  <div className="mt-2 h-3 w-16 animate-pulse rounded-xs bg-taupe/15" />
                                              ) : null}
                                          </td>
                                      ))}
                                  </tr>
                              ))
                            : null}
                        {!loading && visibleRowCount === 0 ? (
                            <tr>
                                <td
                                    className="px-4 py-8 text-center italic text-ink/60 sm:px-6"
                                    colSpan={tableColSpan}
                                >
                                    No matching records found.
                                    {hasActiveFilters ? (
                                        <div className="mt-4 not-italic">
                                            <Button variant="secondary" className="min-h-11 px-4" onClick={clearFilters}>
                                                Clear filters
                                            </Button>
                                        </div>
                                    ) : null}
                                </td>
                            </tr>
                        ) : null}
                        {!loading && view === "master" ? renderMasterRows() : null}
                        {!loading && view === "church" ? renderChurchRows() : null}
                        {!loading && view === "dinner" ? renderDinnerRows() : null}
                    </tbody>
                </table>
            </div>

            {loading ? null : (
                <Pagination
                    page={activePagination.page}
                    pageCount={activePagination.pageCount}
                    total={activePagination.total}
                    start={activePagination.start}
                    end={activePagination.end}
                    onPageChange={activePagination.setPage}
                    compact={compactFullscreen}
                />
            )}

            {toolbarMenuOpen
                ? createPortal(
                      <div
                          ref={toolbarMenuRef}
                          className="fixed z-100 rounded-xs border border-taupe/20 bg-white p-1 shadow-md"
                          style={{
                              left: toolbarMenuPosition.left,
                              top: toolbarMenuPosition.top,
                              width: toolbarMenuPosition.width,
                          }}
                      >
                          <button
                              className="flex w-full cursor-pointer items-center gap-2 rounded-xs px-3 py-2 text-left text-sm text-ink transition hover:bg-cream"
                              type="button"
                              onClick={() => {
                                  setToolbarMenuOpen(false);
                                  onExport(visibleMasterRows);
                              }}
                          >
                              <Download size={16} className="shrink-0" />
                              Download CSV
                          </button>
                      </div>,
                      document.body,
                  )
                : null}

            {rowMenuOpenKey && rowMenuRow
                ? createPortal(
                      <div
                          ref={rowMenuRef}
                          className="fixed z-100 rounded-xs border border-taupe/20 bg-white p-1 shadow-md"
                          style={{
                              left: rowMenuPosition.left,
                              top: rowMenuPosition.top,
                              width: rowMenuPosition.width,
                          }}
                      >
                          <button
                              className="flex w-full cursor-pointer items-center gap-2 rounded-xs px-3 py-2 text-left text-sm text-ink transition hover:bg-cream"
                              type="button"
                              onClick={() => {
                                  onInviteMessage(rowMenuRow);
                                  setRowMenuOpenKey(null);
                                  setRowMenuRow(null);
                              }}
                          >
                              Invite message
                          </button>
                          <button
                              className="flex w-full cursor-pointer rounded-xs px-3 py-2 text-left text-sm text-ink transition hover:bg-cream"
                              type="button"
                              onClick={() => {
                                  onEditRsvp(rowMenuRow);
                                  setRowMenuOpenKey(null);
                                  setRowMenuRow(null);
                              }}
                          >
                              Edit
                          </button>
                      </div>,
                      document.body,
                  )
                : null}
        </section>
    );
}
