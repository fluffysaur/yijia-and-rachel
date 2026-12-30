import {
    Check,
    ChevronDown,
    Church,
    CloudDownload,
    CloudUpload,
    Download,
    FileText,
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
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../Button";
import type { AdminInviteRow } from "../types";
import { Pagination } from "../Pagination";
import {
    CardField,
    NotInvitedTag,
    NotionChangedTag,
    InviteLegend,
    NotionWaitingTag,
    SlotTag,
    StatusLabel,
} from "./inviteEditorParts";
import {
    cardSubClass,
    tableHeadClass,
    tableHeadGroupClass,
    tableNameClass,
} from "./tableStyles";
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
import { getInviteStatus } from "../../../lib/inviteStatus";
import { inviteTemplatesPath } from "../adminPaths";
import { countActiveFilters } from "../../../lib/activeFilterCount";
import { currentPosition, noCategoryLabel, orderInvites, positionFor, stepTarget } from "../../../lib/inviteList";
import {
    categoryExists,
    categoryStats,
    matchesCategory,
    movedMessage,
    type CategoryFilter,
} from "../../../lib/inviteCategories";
import type { DropMark } from "../useInviteDrag";
import { InviteListEditor } from "./InviteListEditor";
import type { NameFixDecision } from "./NameFixReview";
import { InviteEditorTable } from "./InviteEditorTable";
import { SendInvitesMode } from "./SendInvitesMode";
import { buildSendQueue } from "../../../lib/sendQueue";
import { InviteCategoryPicker, InviteCategoryRail } from "./InviteCategoryRail";
import { InviteMoreMenu, type InviteMenuBadge, type InviteMenuItem } from "./InviteMoreMenu";
import { InviteMoveNotice, type MoveNotice } from "./InviteMoveNotice";
import { controlHeightClass, controlMinWidthClass, controlPadYClass, iconControlClass } from "../controlStyles";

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

function InviteStatus({
    row,
    onInviteMessage,
}: {
    row: AdminInviteRow;
    onInviteMessage: (row: AdminInviteRow) => void;
}) {
    if (!row.notionChanged && !row.notionSyncPending) {
        return <InviteStatusLabel row={row} onInviteMessage={onInviteMessage} />;
    }
    return (
        <span className="flex flex-col items-start gap-1">
            <InviteStatusLabel row={row} onInviteMessage={onInviteMessage} />
            {row.notionChanged ? <NotionChangedTag /> : <NotionWaitingTag />}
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

    if (status !== "notInvited") return <StatusLabel kind={status} title={title} />;

    return <NotInvitedTag className="lg:min-h-0" onClick={() => onInviteMessage(row)} />;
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
                            ? "border-olive bg-olive text-white shadow-xs"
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
                className="flex-1 px-4"
                onClick={() => onInviteMessage(row)}
            >
                Invite message
            </Button>
            <Button
                variant="secondary"
                className="px-4"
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
                className={`${controlHeightClass} w-full appearance-none rounded-xs border border-taupe/20 bg-white ${controlPadYClass} pl-3 pr-10 text-sm text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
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

export function InviteGroupsSection({
    rows,
    filter,
    onFilterChange,
    onSyncNotion,
    onUpdateNotion,
    updatingNotion = false,
    notionUpdateFailed = false,
    onRefresh,
    loading,
    refreshing,
    onExport,
    onToggleCheckIn,
    onInviteMessage,
    onPreviewInvite,
    onEditRsvp,
    onMoveInvite,
    onAddInvite,
    onToggleGuestInvited,
    onRemoveGuest,
    onRemoveInvite,
    onResolveNameFix,
    onMarkInvited,
    onClearInvited,
}: {
    rows: AdminInviteRow[];
    filter: string;
    onFilterChange: (value: string) => void;
    onSyncNotion: () => void;
    /** Sends every waiting change to Notion. */
    onUpdateNotion?: () => void;
    updatingNotion?: boolean;
    /** The last Update Notion failed, so the menu offers to try again. */
    notionUpdateFailed?: boolean;
    onRefresh: () => void;
    loading: boolean;
    refreshing: boolean;
    onExport: (rows: AdminInviteRow[]) => void;
    onToggleCheckIn: (row: AdminInviteRow, eventType: CheckInEventType, guestId: string) => void;
    onInviteMessage: (row: AdminInviteRow) => void;
    onPreviewInvite?: (row: AdminInviteRow) => void;
    onEditRsvp: (row: AdminInviteRow) => void;
    /** Resolves false, or the reason as text, when the save failed and the invite is back where it was. */
    onMoveInvite?: (
        id: string,
        category: string | null,
        position: number,
    ) => void | boolean | string | Promise<boolean | string | void>;
    onAddInvite?: (name: string, category: string | null, position: number) => void | Promise<void>;
    onToggleGuestInvited?: (row: AdminInviteRow, guest: InviteGuest, event: "church" | "dinner", value: boolean) => void;
    onRemoveGuest?: (row: AdminInviteRow, guest: InviteGuest) => void;
    /** Removes a whole invite (the page shows an Undo bar before the delete is sent). */
    onRemoveInvite?: (row: AdminInviteRow) => void;
    /** Accepts (renames the guest) or dismisses a guest's suggested name fix; rejects if it could not be saved. */
    onResolveNameFix?: (row: AdminInviteRow, guest: InviteGuest, decision: NameFixDecision) => Promise<void>;
    /** Saves the invited date; with `onClearInvited` this turns on the Send invites mode. */
    onMarkInvited?: (row: AdminInviteRow) => Promise<void>;
    onClearInvited?: (row: AdminInviteRow) => Promise<void>;
}) {
    const [sendOpen, setSendOpen] = useState(false);
    const rowMenuRef = useRef<HTMLDivElement | null>(null);
    const rowActionTriggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
    const [view, setView] = useState<TableView>("master");
    const [rsvpFilter, setRsvpFilter] = useState<RsvpFilter>("all");
    const [checkInFilter, setCheckInFilter] = useState<CheckInFilter>("all");
    const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>("all");
    const [mealFilter, setMealFilter] = useState<MealFilter>("all");
    const [rowMenuOpenKey, setRowMenuOpenKey] = useState<string | null>(null);
    const [rowMenuRow, setRowMenuRow] = useState<AdminInviteRow | null>(null);
    const [rowMenuPosition, setRowMenuPosition] = useState({ left: 0, top: 0, width: 176 });
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [moreMenuOpen, setMoreMenuOpen] = useState(false);
    const filterButtonRef = useRef<HTMLButtonElement | null>(null);
    const sectionRef = useRef<HTMLElement | null>(null);
    const listScrollerRef = useRef<HTMLDivElement | null>(null);
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const [searchOpen, setSearchOpen] = useState(false);
    // A layout effect: with useEffect, a move made as soon as the list shows would find no invite and be dropped.
    const rowsRef = useRef(rows);
    useLayoutEffect(() => {
        rowsRef.current = rows;
    }, [rows]);
    const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>(null);
    const [dragMark, setDragMark] = useState<DropMark | null>(null);
    const [moveNotice, setMoveNotice] = useState<MoveNotice | null>(null);
    const isDesktop = useMediaQuery("(min-width: 1024px)");
    // The category rail needs the room; below xl a picker opens the same list.
    const isXl = useMediaQuery("(min-width: 1280px)");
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
    // Reordering and adding stay on while only a category is chosen; search or any other filter turns them off.
    const canReorder = activeFilterCount === 0 && filter.trim() === "";
    const categories = useMemo(() => categoryStats(rows), [rows]);
    const selectedCategory = categoryExists(categories, categoryFilter) ? categoryFilter : null;
    const hasActiveFilters = !canReorder || selectedCategory !== null;
    const sendLeft = useMemo(() => buildSendQueue(rows, selectedCategory).length, [rows, selectedCategory]);

    useEffect(() => {
        // The chosen category emptied out (its last invite moved away), so go back to every invite.
        if (!loading && rows.length > 0 && !categoryExists(categories, categoryFilter)) setCategoryFilter(null);
    }, [categories, categoryFilter, loading, rows.length]);

    const clearFilters = () => {
        setCategoryFilter(null);
        setRsvpFilter("all");
        setCheckInFilter("all");
        setDietaryFilter("all");
        setMealFilter("all");
        onFilterChange("");
    };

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
            orderInvites(rows).filter((row) => {
                if (!matchesCategory(row, selectedCategory)) return false;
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
        [checkInFilter, dietaryFilter, mealFilter, rows, rsvpFilter, search, selectedCategory],
    );

    const churchRows = useMemo(
        () =>
            rows.flatMap((row) => {
                if (!matchesCategory(row, selectedCategory)) return [];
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
        [checkInFilter, dietaryFilter, mealFilter, rows, rsvpFilter, search, selectedCategory],
    );

    const dinnerRows = useMemo(
        () =>
            rows.flatMap((row) => {
                if (!matchesCategory(row, selectedCategory)) return [];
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
        [checkInFilter, dietaryFilter, mealFilter, rows, rsvpFilter, search, selectedCategory],
    );

    const masterPagination = usePagination(masterRows, [view, filter, rsvpFilter, checkInFilter, dietaryFilter, mealFilter, selectedCategory]);
    const churchPagination = usePagination(churchRows, [view, filter, rsvpFilter, checkInFilter, dietaryFilter, mealFilter, selectedCategory]);
    const dinnerPagination = usePagination(dinnerRows, [view, filter, rsvpFilter, checkInFilter, dietaryFilter, mealFilter, selectedCategory]);
    const activePagination =
        view === "master" ? masterPagination : view === "church" ? churchPagination : dinnerPagination;

    const activePage = activePagination.page;

    useEffect(() => {
        if (listScrollerRef.current) listScrollerRef.current.scrollTop = 0;
    }, [activePage, view]);

    const visibleMasterRows = view === "master" ? masterRows : rows;
    // Invites with a Notion edit waiting in the Notion Sync review.
    const notionChangedCount = useMemo(() => rows.filter((row) => row.notionChanged).length, [rows]);
    // Saved changes "Update Notion" will send; invites Notion also edited wait for the review instead.
    const notionWaitingCount = useMemo(
        () => rows.filter((row) => row.notionSyncPending && !row.notionChanged).length,
        [rows],
    );
    const visibleRowCount =
        view === "master" ? masterRows.length : view === "church" ? churchRows.length : dinnerRows.length;
    const emptyMessage = view === "master" ? "No invites match" : "No matching records found.";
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

    const toggleRowMenu = (rowKey: string, row: AdminInviteRow) => {
        if (rowMenuOpenKey === rowKey) {
            setRowMenuOpenKey(null);
            setRowMenuRow(null);
            return;
        }

        updateRowMenuPosition(rowKey);
        setRowMenuOpenKey(rowKey);
        setRowMenuRow(row);
    };

    useEffect(() => {
        if (!rowMenuOpenKey) return;

        const handlePointerDown = (event: MouseEvent) => {
            const target = event.target as Node;
            const activeRowTrigger = rowMenuOpenKey ? rowActionTriggerRefs.current[rowMenuOpenKey] : null;

            if (activeRowTrigger?.contains(target) || rowMenuRef.current?.contains(target)) {
                return;
            }

            setRowMenuOpenKey(null);
            setRowMenuRow(null);
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setRowMenuOpenKey(null);
                setRowMenuRow(null);
            }
        };

        const handleReposition = () => {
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
    }, [rowMenuOpenKey]);

    /** Move up and Move down show on the master table while ordering is allowed (no search or filter). */
    const moveItems =
        view === "master" && canReorder && onMoveInvite
            ? ([
                  { label: "Move up", direction: -1 },
                  { label: "Move down", direction: 1 },
              ] as const)
            : [];
    const stepFor = (row: AdminInviteRow, direction: -1 | 1) =>
        stepTarget(rows, row.id, direction, selectedCategory !== null);
    const stepInvite = (row: AdminInviteRow, direction: -1 | 1) => {
        const target = stepFor(row, direction);
        if (target) void moveInvite(row.id, target.category, target.position);
    };

    const renderActionButton = (rowKey: string, row: AdminInviteRow) => (
        <div className="flex justify-end">
            <button
                ref={(node) => {
                    rowActionTriggerRefs.current[rowKey] = node;
                }}
                className={`inline-flex ${iconControlClass} cursor-pointer items-center justify-center rounded-xs text-ink/50 transition hover:text-ink focus-visible:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink`}
                aria-label={`Actions for ${getInviteName(row)}`}
                title="Actions"
                type="button"
                onClick={() => toggleRowMenu(rowKey, row)}
            >
                <MoreHorizontal size={16} className="shrink-0" />
            </button>
        </div>
    );

    const renderAttendeeCards = (eventType: CheckInEventType) => {
        const items = eventType === "ceremony" ? churchPagination.pageItems : dinnerPagination.pageItems;
        return (
            <ul aria-label={eventType === "ceremony" ? "Church attendees list" : "Dinner attendees list"} className="space-y-3">
                {items.map(({ key, row, guest, displayName, checked, remarks }) => (
                    <li
                        key={key}
                        className={`rounded-xs border p-4 shadow-xs transition-colors ${
                            checked ? "border-olive/50 bg-olive/5" : "border-taupe/20 bg-linen/30"
                        }`}
                    >
                        <div className="flex items-center justify-between gap-3 border-b border-taupe/15 pb-3">
                            <div className="flex min-w-0 items-center gap-2">
                                <AttendeeCheckInCheckbox
                                    checked={checked}
                                    attendeeName={displayName}
                                    onToggle={() => onToggleCheckIn(row, eventType, guest.id)}
                                    sizeClassName={iconControlClass}
                                />
                                <div className="min-w-0">
                                    <p className={`inline-flex flex-wrap items-center gap-2 ${tableNameClass}`}>
                                        <span>{displayName}</span>
                                        <SlotTag guest={guest} className="" />
                                    </p>
                                    <p className={cardSubClass}>{getInviteName(row)}</p>
                                </div>
                            </div>
                            <div className="shrink-0">
                                <InviteStatus row={row} onInviteMessage={onInviteMessage} />
                            </div>
                        </div>

                        <dl className="mt-3 space-y-2">
                            {eventType === "dinner" ? <CardField label="Meal">{guest.dinnerMeal}</CardField> : null}
                            <CardField label="Dietary">{guest.dietaryPreference || <EmptyValue />}</CardField>
                            {remarks ? <CardField label="Remarks">{remarks}</CardField> : null}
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

    const renderChurchRows = () =>
        churchPagination.pageItems.map(({ key, row, guest, displayName, checked, remarks }) => (
            <tr
                key={key}
                className={`transition-colors ${checked ? "bg-olive/5 hover:bg-olive/10" : "hover:bg-linen/25"}`}
            >
                <td className="py-2 pl-4 pr-4 sm:pl-6">
                    <AttendeeCheckInCheckbox
                        checked={checked}
                        attendeeName={displayName}
                        onToggle={() => onToggleCheckIn(row, "ceremony", guest.id)}
                    />
                </td>
                <td className="py-3 pr-4">
                    <span className={tableNameClass}>
                        {displayName}
                        <SlotTag guest={guest} />
                    </span>
                </td>
                <td className="py-3 pr-4 text-ink/80">{getInviteName(row)}</td>
                <td className="py-3 pr-4">
                    <InviteStatus row={row} onInviteMessage={onInviteMessage} />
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
                className={`transition-colors ${checked ? "bg-olive/5 hover:bg-olive/10" : "hover:bg-linen/25"}`}
            >
                <td className="py-2 pl-4 pr-4 sm:pl-6">
                    <AttendeeCheckInCheckbox
                        checked={checked}
                        attendeeName={displayName}
                        onToggle={() => onToggleCheckIn(row, "dinner", guest.id)}
                    />
                </td>
                <td className="py-3 pr-4">
                    <span className={tableNameClass}>
                        {displayName}
                        <SlotTag guest={guest} />
                    </span>
                </td>
                <td className="py-3 pr-4 text-ink/80">{getInviteName(row)}</td>
                <td className="py-3 pr-4">
                    <InviteStatus row={row} onInviteMessage={onInviteMessage} />
                </td>
                <td className="py-3 pr-4 text-ink/80">{guest.dinnerMeal}</td>
                <td className="py-3 pr-4 text-ink/80">{guest.dietaryPreference || <EmptyValue />}</td>
                <td className="max-w-72 py-3 pr-4 text-ink/80">{remarks || <EmptyValue />}</td>
                <td className="py-3 pr-4 sm:pr-6">{renderActionButton(key, row)}</td>
            </tr>
        ));

    const moveInvite = async (id: string, category: string | null, position: number) => {
        if (!onMoveInvite) return;
        // Undo and Try again outlive the render that made them, so read the current rows.
        const latest = rowsRef.current;
        const row = latest.find((item) => item.id === id);
        if (!row) return;
        const name = getInviteName(row);
        const from = { category: row.category ?? null, position: currentPosition(latest, id) };
        setMoveNotice(null);
        const result = await onMoveInvite(id, category, position);
        if (result === false || typeof result === "string") {
            setMoveNotice({
                kind: "failed",
                message: `Could not move ${name}${typeof result === "string" ? `: ${result}` : ""}. It is back where it was.`,
                onRetry: () => void moveInvite(id, category, position),
            });
            return;
        }
        if (from.category !== category) {
            setMoveNotice({
                kind: "moved",
                message: movedMessage(name, category ?? noCategoryLabel),
                onUndo: () => void undoMove(id, name, from),
            });
        }
    };

    /** Puts an invite back in its old category and place. */
    const undoMove = async (id: string, name: string, from: { category: string | null; position: number }) => {
        if (!onMoveInvite) return;
        setMoveNotice(null);
        const result = await onMoveInvite(id, from.category, from.position);
        if (result === false || typeof result === "string") {
            setMoveNotice({
                kind: "failed",
                message: `Could not undo moving ${name}${typeof result === "string" ? `: ${result}` : ""}. It is still where you moved it.`,
                onRetry: () => void undoMove(id, name, from),
            });
        }
    };

    /** A new category only exists through its invites, so it is created with the first one. */
    const addCategory = async (category: string, firstInvite: string) => {
        if (!onAddInvite) return;
        await onAddInvite(firstInvite, category, positionFor(rows, "", category, null));
        setView("master");
        setCategoryFilter({ category });
    };

    const railProps = {
        stats: categories,
        total: rows.length,
        replied: rows.filter((row) => row.rsvp).length,
        selected: selectedCategory,
        onSelect: setCategoryFilter,
        dropTarget: dragMark,
        onAddCategory: onAddInvite ? addCategory : undefined,
        addDisabledReason: canReorder ? null : "Clear search and filters first.",
    };

    const plural = (count: number) => `${count} invite${count === 1 ? "" : "s"}`;
    const menuItems: Record<"update" | "sync" | "refresh" | "fullscreen" | "export" | "templates", InviteMenuItem> = {
        update: {
            label: updatingNotion
                ? "Updating Notion…"
                : notionUpdateFailed
                  ? "Update failed · Try again"
                  : "Update Notion",
            icon: CloudUpload,
            onSelect: onUpdateNotion,
            disabled: updatingNotion,
            busy: updatingNotion,
            alert: notionUpdateFailed && !updatingNotion,
            chip:
                notionWaitingCount && !updatingNotion
                    ? {
                          text: `${notionWaitingCount} to send`,
                          tone: "linen",
                          label: `${plural(notionWaitingCount)} not in Notion yet`,
                      }
                    : undefined,
            group: "Notion",
        },
        sync: {
            label: "Review Notion edits",
            icon: CloudDownload,
            onSelect: onSyncNotion,
            chip: notionChangedCount
                ? {
                      text: String(notionChangedCount),
                      tone: "apricot",
                      label: `${plural(notionChangedCount)} changed in Notion`,
                  }
                : undefined,
            group: "Notion",
        },
        refresh: { label: "Refresh", icon: RefreshCw, onSelect: onRefresh, disabled: refreshing },
        fullscreen: {
            label: isFullscreen ? "Exit fullscreen" : "Fullscreen",
            icon: isFullscreen ? Minimize2 : Maximize2,
            onSelect: () => setIsFullscreen((prev) => !prev),
        },
        export: { label: "Export CSV", icon: Download, onSelect: () => onExport(visibleMasterRows) },
        templates: { label: "Edit templates", icon: FileText, to: inviteTemplatesPath },
    };
    const notionItems = onUpdateNotion ? [menuItems.update, menuItems.sync] : [menuItems.sync];
    const notionTotal = notionWaitingCount + notionChangedCount;
    // The ⋯ badge: "!" after a failed update, otherwise everything still waiting in Notion.
    const menuBadge: InviteMenuBadge | null = notionUpdateFailed
        ? { text: "!", label: "Notion update failed" }
        : notionTotal
          ? { text: String(notionTotal), label: `${plural(notionTotal)} waiting in Notion` }
          : null;

    /** The phone and compact-fullscreen menu: every action, since the buttons only show from lg up. */
    const renderMoreMenu = () => (
        <InviteMoreMenu
            className="lg:hidden"
            onOpenChange={setMoreMenuOpen}
            badge={menuBadge}
            items={[
                ...notionItems,
                menuItems.refresh,
                menuItems.fullscreen,
                menuItems.export,
                menuItems.templates,
            ]}
        />
    );

    const renderFilterPanel = (className: string, withCategory = false) => (
        <div id="invite-filters" className={`${className} ${filtersOpen ? "grid" : "hidden"}`}>
            {withCategory ? (
                <FilterSelect
                    value={selectedCategory === null ? "all" : `c:${selectedCategory.category ?? ""}`}
                    onChange={(value) =>
                        setCategoryFilter(value === "all" ? null : { category: value.slice(2) || null })
                    }
                    ariaLabel="Filter category"
                >
                    <option value="all">All categories</option>
                    {categories.map((stat) => (
                        <option key={stat.category ?? ""} value={`c:${stat.category ?? ""}`}>
                            {stat.label}
                        </option>
                    ))}
                </FilterSelect>
            ) : null}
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
        `inline-flex ${iconControlClass} shrink-0 cursor-pointer items-center justify-center rounded-xs border text-ink transition hover:border-ink hover:bg-linen focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`;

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
                        className={`${controlHeightClass} min-w-0 flex-1 rounded-xs border border-taupe/20 bg-white px-3 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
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
                        searchOpen || filter.trim() ? "border-ink bg-linen" : "border-taupe/20 bg-white"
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
                        activeFilterCount > 0 || filtersOpen ? "border-ink bg-linen" : "border-taupe/20 bg-white"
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
                        className={`inline-flex ${controlHeightClass} cursor-pointer items-center justify-center rounded-xs border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                            view === value
                                ? "border-ink bg-ink text-white shadow-xs"
                                : "border-taupe/20 bg-white text-ink/75 hover:border-ink hover:bg-linen hover:text-ink"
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
                true,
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
                      : "lg:rounded-xs lg:border lg:border-taupe/15 lg:bg-white/95 lg:p-6 lg:shadow-xs"
            }`}
            aria-busy={loading || refreshing}
        >
            {compactFullscreen ? renderFullscreenBar() : null}

            {compactFullscreen ? null : (
                <div className="flex flex-wrap items-center gap-3">
                    <h2 className="min-w-0 flex-1 font-display text-3xl text-ink lg:shrink-0 lg:whitespace-nowrap">
                        Invites
                    </h2>
                    <div className="hidden items-center gap-2 lg:flex">
                        {onMarkInvited && onClearInvited ? (
                            <Button
                                disabled={loading || sendLeft === 0}
                                onClick={() => {
                                    setIsFullscreen(false);
                                    setSendOpen(true);
                                }}
                            >
                                {sendLeft === 0 ? (
                                    "All sent"
                                ) : (
                                    <>
                                        Send
                                        <span
                                            className="inline-flex min-w-6 items-center justify-center rounded-xs bg-ivory px-1 text-xs font-semibold tracking-normal text-ink"
                                            aria-label={`${plural(sendLeft)} left to send`}
                                        >
                                            {sendLeft}
                                        </span>
                                    </>
                                )}
                            </Button>
                        ) : null}
                        <button
                            className={`inline-flex ${iconControlClass} shrink-0 cursor-pointer items-center justify-center rounded-xs border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                isFullscreen
                                    ? "border-ink bg-ink text-white shadow-xs hover:bg-ink/90"
                                    : "border-taupe/20 bg-white/85 text-ink hover:border-ink hover:bg-linen"
                            }`}
                            type="button"
                            onClick={() => setIsFullscreen((prev) => !prev)}
                            aria-pressed={isFullscreen}
                            aria-label="Fullscreen table (Esc to exit)"
                            title="Fullscreen table (Esc to exit)"
                        >
                            {isFullscreen ? <Minimize2 size={16} className="shrink-0" /> : <Maximize2 size={16} className="shrink-0" />}
                        </button>
                        <InviteMoreMenu
                            label="More invite actions"
                            badge={menuBadge}
                            items={[...notionItems, menuItems.refresh, menuItems.export, menuItems.templates]}
                        />
                    </div>
                    {onMarkInvited && onClearInvited ? (
                        <Button
                            className="w-full lg:hidden"
                            disabled={loading || sendLeft === 0}
                            onClick={() => {
                                setIsFullscreen(false);
                                setSendOpen(true);
                            }}
                        >
                            {`Send invites (${sendLeft} left)`}
                        </Button>
                    ) : null}
                </div>
            )}

            <div
                className={
                    compactFullscreen
                        ? "contents"
                        : `mt-3 lg:mt-5 ${isFullscreen ? "flex min-h-0 flex-1 gap-6" : isXl ? "flex gap-6" : ""}`
                }
            >
                {isXl && !compactFullscreen ? <InviteCategoryRail {...railProps} /> : null}
                <div
                    className={
                        compactFullscreen ? "contents" : `min-w-0 flex-1 ${isFullscreen ? "flex min-h-0 flex-col" : ""}`
                    }
                >
            {compactFullscreen ? null : (
                <div className="sticky top-16 z-30 -mx-2 border-b border-taupe/15 bg-white px-2 py-3 lg:static lg:mx-0 lg:border-0 lg:p-0">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                        <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap lg:shrink-0 lg:flex-nowrap">
                            {[
                                { value: "master", label: "Master", icon: List },
                                { value: "church", label: "Church", icon: Church },
                                { value: "dinner", label: "Dinner", icon: Utensils },
                            ].map(({ value, label, icon: Icon }) => (
                                <button
                                    key={value}
                                    className={`inline-flex ${controlHeightClass} cursor-pointer items-center justify-center gap-2 rounded-xs border px-3 text-control font-medium transition sm:px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                        view === value
                                            ? "border-ink bg-ink text-white shadow-xs"
                                            : "border-taupe/20 bg-white text-ink/75 hover:border-ink hover:bg-linen hover:text-ink"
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

                        <div className="flex min-w-0 flex-1 gap-2">
                            <input
                                className={`${controlHeightClass} min-w-0 flex-1 rounded-xs border border-taupe/20 bg-white px-3 ${controlPadYClass} text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
                                value={filter}
                                onChange={(event) => onFilterChange(event.target.value)}
                                placeholder="Filter by name, meal, dietary, remarks"
                                aria-label="Filter invites"
                            />
                            <button
                                ref={filterButtonRef}
                                className={`inline-flex ${controlHeightClass} ${controlMinWidthClass} cursor-pointer items-center justify-center gap-1 rounded-xs border px-3 text-ink transition hover:border-ink hover:bg-linen focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                    activeFilterCount > 0 || filtersOpen ? "border-ink bg-linen" : "border-taupe/20 bg-white"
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
                    </div>

                    {isXl ? null : <InviteCategoryPicker {...railProps} />}

                    {renderFilterPanel("mt-3 grid-cols-2 gap-3 md:grid-cols-4")}
                </div>
            )}

            {compactFullscreen ? null : (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-ink/75">
                        <strong className="font-semibold text-ink">{visibleRowCount}</strong>{" "}
                        {view === "master" ? "invites" : "attendees"}
                    </p>
                    {view !== "master" ? (
                        <div className="inline-flex items-center gap-2 rounded-xs border border-olive/40 bg-olive/5 px-3 py-1 text-xs font-medium text-ink">
                            <Check size={12} className="shrink-0 text-olive" />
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

            {moveNotice ? <InviteMoveNotice notice={moveNotice} onDismiss={() => setMoveNotice(null)} /> : null}

            {view === "master" && !canReorder && onMoveInvite && onAddInvite && !compactFullscreen ? (
                <p className="mt-3 hidden text-sm text-ink/70 lg:block">
                    Clear the search and filters to reorder or add invites.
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
                                className="rounded-xs border border-taupe/15 bg-linen/30 p-4"
                            >
                                <div className="h-5 w-1/2 animate-pulse rounded-xs bg-taupe/15" />
                                <div className="mt-3 h-4 w-2/3 animate-pulse rounded-xs bg-taupe/15" />
                                <div className="mt-4 h-11 w-full animate-pulse rounded-xs bg-taupe/15" />
                            </div>
                        ))}
                    </div>
                ) : visibleRowCount === 0 ? (
                    <div className="rounded-xs border border-taupe/15 bg-linen/30 px-4 py-8 text-center italic text-ink/70">
                        {emptyMessage}
                        {hasActiveFilters ? (
                            <div className="mt-4 not-italic">
                                <Button variant="secondary" className="px-4" onClick={clearFilters}>
                                    Clear filters
                                </Button>
                            </div>
                        ) : null}
                    </div>
                ) : view === "master" ? (
                    <InviteListEditor
                        pageRows={masterPagination.pageItems}
                        allRows={rows}
                        canEdit={canReorder}
                        showCategoryHeadings={selectedCategory === null}
                        onEditRsvp={onEditRsvp}
                        onInviteMessage={onInviteMessage}
                        onPreviewInvite={onPreviewInvite}
                        onMoveInvite={onMoveInvite ? moveInvite : undefined}
                        onAddInvite={onAddInvite}
                        onRemoveInvite={onRemoveInvite}
                        onResolveNameFix={onResolveNameFix}
                    />
                ) : view === "church" ? (
                    renderAttendeeCards("ceremony")
                ) : (
                    renderAttendeeCards("dinner")
                )}
            </div>

            {/* Desktop table */}
            <div
                className={`mt-5 hidden overflow-x-auto lg:block ${
                    isFullscreen ? "min-h-0 flex-1 overflow-y-auto rounded-xs border border-taupe/15" : "overflow-y-hidden pb-4"
                }`}
            >
                {view === "master" ? (
                    <InviteEditorTable
                        pageRows={masterPagination.pageItems}
                        allRows={rows}
                        canEdit={canReorder}
                        loading={loading}
                        showCategoryHeadings={selectedCategory === null}
                        stepWithinCategory={selectedCategory !== null}
                        onDragMarkChange={setDragMark}
                        renderActions={(row) => renderActionButton(row.id, row)}
                        onInviteMessage={onInviteMessage}
                        onMoveInvite={onMoveInvite ? moveInvite : undefined}
                        onAddInvite={onAddInvite}
                        onToggleGuestInvited={onToggleGuestInvited}
                        onRemoveGuest={onRemoveGuest}
                        onResolveNameFix={onResolveNameFix}
                        emptyState={
                            <>
                                {emptyMessage}
                                {hasActiveFilters ? (
                                    <div className="mt-4 not-italic">
                                        <Button variant="secondary" className="px-4" onClick={clearFilters}>
                                            Clear filters
                                        </Button>
                                    </div>
                                ) : null}
                            </>
                        }
                    />
                ) : (
                <table className="w-full min-w-180 text-left text-table">
                    <thead className={tableHeadGroupClass}>
                        {view === "church" ? (
                            <tr>
                                <th
                                    className={`${tableHeadClass} w-20 whitespace-nowrap pl-4 sm:w-24 sm:pl-6`}
                                    aria-label="Check-in"
                                >
                                    Check
                                </th>
                                <th className={tableHeadClass}>Attendee</th>
                                <th className={tableHeadClass}>Invite</th>
                                <th className={tableHeadClass}>Status</th>
                                <th className={tableHeadClass}>Dietary</th>
                                <th className={tableHeadClass}>Remarks</th>
                                <th className={`${tableHeadClass} w-16 text-right sm:w-20 sm:pr-6`}>
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        ) : (
                            <tr>
                                <th
                                    className={`${tableHeadClass} w-20 whitespace-nowrap pl-4 sm:w-24 sm:pl-6`}
                                    aria-label="Check-in"
                                >
                                    Check
                                </th>
                                <th className={tableHeadClass}>Attendee</th>
                                <th className={tableHeadClass}>Invite</th>
                                <th className={tableHeadClass}>Status</th>
                                <th className={tableHeadClass}>Meal</th>
                                <th className={tableHeadClass}>Dietary</th>
                                <th className={tableHeadClass}>Remarks</th>
                                <th className={`${tableHeadClass} w-16 text-right sm:w-20 sm:pr-6`}>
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
                                            <Button variant="secondary" className="px-4" onClick={clearFilters}>
                                                Clear filters
                                            </Button>
                                        </div>
                                    ) : null}
                                </td>
                            </tr>
                        ) : null}
                        {!loading && view === "church" ? renderChurchRows() : null}
                        {!loading && view === "dinner" ? renderDinnerRows() : null}
                    </tbody>
                </table>
                )}
            </div>

            {view === "master" && !compactFullscreen ? (
                <div className="mt-3">
                    <InviteLegend />
                </div>
            ) : null}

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
                </div>
            </div>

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
                              className="flex w-full cursor-pointer items-center gap-2 rounded-xs px-3 py-2 text-left text-sm text-ink transition hover:bg-linen"
                              type="button"
                              onClick={() => {
                                  onInviteMessage(rowMenuRow);
                                  setRowMenuOpenKey(null);
                                  setRowMenuRow(null);
                              }}
                          >
                              Invite message
                          </button>
                          {onPreviewInvite ? (
                              <button
                                  className="flex w-full cursor-pointer items-center gap-2 rounded-xs px-3 py-2 text-left text-sm text-ink transition hover:bg-linen"
                                  type="button"
                                  onClick={() => {
                                      onPreviewInvite(rowMenuRow);
                                      setRowMenuOpenKey(null);
                                      setRowMenuRow(null);
                                  }}
                              >
                                  Preview card
                              </button>
                          ) : null}
                          <button
                              className="flex w-full cursor-pointer rounded-xs px-3 py-2 text-left text-sm text-ink transition hover:bg-linen"
                              type="button"
                              onClick={() => {
                                  onEditRsvp(rowMenuRow);
                                  setRowMenuOpenKey(null);
                                  setRowMenuRow(null);
                              }}
                          >
                              Edit
                          </button>
                          {moveItems.map(({ label, direction }) => (
                              <button
                                  key={label}
                                  className="flex w-full cursor-pointer rounded-xs px-3 py-2 text-left text-sm text-ink transition hover:bg-linen disabled:cursor-not-allowed disabled:opacity-50"
                                  type="button"
                                  disabled={!stepFor(rowMenuRow, direction)}
                                  onClick={() => {
                                      stepInvite(rowMenuRow, direction);
                                      setRowMenuOpenKey(null);
                                      setRowMenuRow(null);
                                  }}
                              >
                                  {label}
                              </button>
                          ))}
                      </div>,
                      document.body,
                  )
                : null}

            {sendOpen && onMarkInvited && onClearInvited ? (
                <SendInvitesMode
                    rows={rows}
                    category={selectedCategory}
                    onClose={() => setSendOpen(false)}
                    onMarkInvited={onMarkInvited}
                    onClearInvited={onClearInvited}
                    onEditMessage={onInviteMessage}
                    onEditInvite={onEditRsvp}
                />
            ) : null}
        </section>
    );
}
