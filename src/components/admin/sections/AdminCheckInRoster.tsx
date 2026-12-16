import { Check, Maximize2, Minimize2, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "../../Button";
import { getGuestDisplayName, getInviteName, type CheckInEventType, type InviteGuest } from "../../../types/rsvp";
import type { AdminInviteRow } from "../types";
import { AdminInlineStatus } from "../AdminInlineStatus";
import { Pagination } from "../Pagination";
import { usePagination } from "../../../lib/usePagination";

type CheckInStatusFilter = "all" | "checked" | "not_checked";

const tableCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function TableCell({
    guest,
    displayName,
    listId,
    onSave,
    inputClassName = "h-11 w-28",
}: {
    guest: InviteGuest;
    displayName: string;
    listId: string;
    onSave?: (guestId: string, tableName: string | null) => Promise<void>;
    inputClassName?: string;
}) {
    const saved = guest.tableName ?? "";
    const [draft, setDraft] = useState(saved);
    const [saving, setSaving] = useState(false);

    if (!onSave) {
        return saved ? <span>{saved}</span> : <span className="text-ink/40">—</span>;
    }

    const commit = async () => {
        if (draft.trim() === saved) {
            setDraft(saved);
            return;
        }
        setSaving(true);
        try {
            await onSave(guest.id, draft.trim() || null);
        } finally {
            setSaving(false);
        }
    };

    return (
        <input
            className={`${inputClassName} rounded-xs border border-taupe/20 bg-white px-2 text-sm text-ink placeholder:text-ink/40 focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-60`}
            value={draft}
            list={listId}
            placeholder="—"
            disabled={saving}
            aria-label={`Table for ${displayName}`}
            title={guest.notionPageId ? "Saved to Notion; moves everyone on this guest's Notion row" : undefined}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => void commit()}
            onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
                if (event.key === "Escape") {
                    event.stopPropagation();
                    setDraft(saved);
                }
            }}
        />
    );
}

export function AdminCheckInRoster({
    rows,
    activeEvent,
    onEventChange,
    savingEvent,
    refreshing,
    onRefresh,
    onToggleCheckIn,
    onTableChange,
    checkInError,
}: {
    rows: AdminInviteRow[];
    activeEvent: CheckInEventType;
    onEventChange?: (event: CheckInEventType) => Promise<void>;
    savingEvent?: boolean;
    refreshing: boolean;
    onRefresh: () => void;
    onToggleCheckIn: (row: AdminInviteRow, eventType: CheckInEventType, guestId: string) => void;
    onTableChange?: (guestId: string, tableName: string | null) => Promise<void>;
    checkInError?: string | null;
}) {
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<CheckInStatusFilter>("all");
    const [isFullscreen, setIsFullscreen] = useState(false);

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
            window.removeEventListener("keydown", handleKeyDown);
            document.documentElement.style.overflow = originalHtmlOverflow;
            document.body.style.overflow = originalBodyOverflow;
        };
    }, [isFullscreen]);

    const allAttendees = useMemo(() => {
        return rows.flatMap((row) => {
            if (!row.rsvp) return [];
            return row.guests
                .filter((guest) => (activeEvent === "ceremony" ? guest.churchAttending : guest.dinnerAttending))
                .map((guest) => ({
                    row,
                    guest,
                    displayName: getGuestDisplayName(guest),
                    checked: activeEvent === "ceremony" ? guest.churchCheckedIn : guest.dinnerCheckedIn,
                }));
        });
    }, [rows, activeEvent]);

    const tableOptions = useMemo(
        () =>
            [...new Set(rows.flatMap((row) => row.guests.map((guest) => guest.tableName ?? "")).filter(Boolean))].sort(
                tableCollator.compare,
            ),
        [rows],
    );

    const checkedInCount = useMemo(
        () => allAttendees.filter((item) => item.checked).length,
        [allAttendees],
    );

    const filteredAttendees = useMemo(() => {
        const query = search.trim().toLowerCase();
        return allAttendees.filter((item) => {
            if (statusFilter === "checked" && !item.checked) return false;
            if (statusFilter === "not_checked" && item.checked) return false;
            if (!query) return true;

            return [
                item.displayName,
                getInviteName(item.row),
                item.guest.dietaryPreference,
                item.guest.dinnerMeal,
                activeEvent === "dinner" ? item.guest.tableName : "",
            ]
                .join(" ")
                .toLowerCase()
                .includes(query);
        });
    }, [allAttendees, search, statusFilter, activeEvent]);

    const pagination = usePagination(filteredAttendees, [search, statusFilter, activeEvent]);

    return (
        <section
            className={`transition-all ${
                isFullscreen
                    ? "fixed inset-0 z-50 flex flex-col overflow-hidden bg-white p-6 sm:px-10 sm:py-8 md:px-12 lg:px-16 lg:py-10"
                    : "rounded-xs border border-taupe/15 bg-white/95 p-6 shadow-xs"
            }`}
        >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="font-display text-3xl text-ink">
                        {activeEvent === "ceremony" ? "Church & Lunch" : "Dinner Banquet"} Check-In Roster
                    </h2>
                    <p className="mt-1 text-base leading-relaxed text-ink/80">
                        Live arrival list synced with guest self-check-in.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {isFullscreen && onEventChange ? (
                        <div className="inline-flex rounded-xs border border-taupe/20 bg-taupe/10 p-1">
                            <button
                                type="button"
                                disabled={savingEvent}
                                aria-pressed={activeEvent === "ceremony"}
                                onClick={() => void onEventChange("ceremony")}
                                className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xs px-4 text-xs font-semibold uppercase tracking-[0.14em] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                    activeEvent === "ceremony"
                                        ? "bg-white text-ink shadow-xs"
                                        : "text-ink/75 hover:text-ink"
                                }`}
                            >
                                Church
                            </button>
                            <button
                                type="button"
                                disabled={savingEvent}
                                aria-pressed={activeEvent === "dinner"}
                                onClick={() => void onEventChange("dinner")}
                                className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xs px-4 text-xs font-semibold uppercase tracking-[0.14em] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                    activeEvent === "dinner"
                                        ? "bg-white text-ink shadow-xs"
                                        : "text-ink/75 hover:text-ink"
                                }`}
                            >
                                Dinner
                            </button>
                        </div>
                    ) : null}

                    <div className="inline-flex min-h-11 items-center gap-2 rounded-xs border border-sage/40 bg-sage/10 px-4 text-xs font-semibold uppercase tracking-[0.16em] text-ink">
                        <Check size={16} className="text-sage-text" />
                        <span>
                            {checkedInCount} of {allAttendees.length} arrived
                        </span>
                    </div>

                    <Button
                        variant="secondary"
                        className="min-w-11 px-3"
                        onClick={onRefresh}
                        disabled={refreshing}
                        aria-label="Refresh check-in roster"
                    >
                        <RefreshCw size={16} className={refreshing ? "animate-spin" : undefined} />
                    </Button>

                    <button
                        className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xs border px-3 text-sm font-medium transition ${
                            isFullscreen
                                ? "border-ink bg-ink text-white shadow-xs hover:bg-ink/90"
                                : "border-taupe/20 bg-white/85 text-ink hover:border-ink hover:bg-cream"
                        }`}
                        type="button"
                        onClick={() => setIsFullscreen((prev) => !prev)}
                        aria-label={isFullscreen ? "Exit fullscreen (Esc)" : "Fullscreen check-in table"}
                        title={isFullscreen ? "Exit fullscreen (Esc)" : "Fullscreen check-in table"}
                    >
                        {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                        <span className={isFullscreen ? "inline" : "hidden sm:inline"}>
                            {isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                        </span>
                    </button>
                </div>
            </div>

            {checkInError ? (
                <AdminInlineStatus
                    variant="error"
                    className="mt-5"
                >
                    {checkInError}
                </AdminInlineStatus>
            ) : null}

            <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto]">
                <input
                    className="w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={activeEvent === "dinner" ? "Search guest, invite or table..." : "Search guest or invite name..."}
                />
                <div className="inline-flex rounded-xs border border-taupe/20 bg-taupe/10 p-1">
                    {(
                        [
                            { value: "all", label: "All" },
                            { value: "not_checked", label: "Pending" },
                            { value: "checked", label: "Arrived" },
                        ] as const
                    ).map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            aria-pressed={statusFilter === option.value}
                            onClick={() => setStatusFilter(option.value)}
                            className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xs px-3 text-xs font-semibold uppercase tracking-[0.14em] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                statusFilter === option.value
                                    ? "bg-white text-ink shadow-xs"
                                    : "text-ink/75 hover:text-ink"
                            }`}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Mobile stacked cards */}
            <div
                className={`mt-5 md:hidden ${
                    isFullscreen ? "min-h-0 flex-1 overflow-y-auto" : ""
                }`}
            >
                {filteredAttendees.length ? (
                    <ul aria-label="Check-in roster list" className="space-y-3">
                        {pagination.pageItems.map(
                            ({
                                row,
                                guest,
                                displayName,
                                checked,
                            }: {
                                row: AdminInviteRow;
                                guest: InviteGuest;
                                displayName: string;
                                checked: boolean;
                            }) => (
                                <li
                                    key={guest.id}
                                    className={`rounded-xs border p-4 shadow-xs transition-colors ${
                                        checked ? "border-sage/50 bg-sage/10" : "border-taupe/20 bg-cream/30"
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-3 border-b border-taupe/15 pb-3">
                                        <div className="flex min-w-0 items-center gap-2">
                                            <button
                                                className="group flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xs transition hover:bg-taupe/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                                                type="button"
                                                role="checkbox"
                                                aria-checked={checked}
                                                aria-label={`Check in ${displayName}`}
                                                onClick={() => onToggleCheckIn(row, activeEvent, guest.id)}
                                            >
                                                <span
                                                    className={`flex size-5 items-center justify-center rounded-xs border transition ${
                                                        checked
                                                            ? "border-sage bg-sage text-white shadow-xs"
                                                            : "border-taupe/40 bg-white group-hover:border-ink"
                                                    }`}
                                                >
                                                    {checked ? <Check size={12} strokeWidth={2.5} /> : null}
                                                </span>
                                            </button>
                                            <div className="min-w-0">
                                                <p className="inline-flex flex-wrap items-center gap-2 font-medium text-ink">
                                                    <span>{displayName}</span>
                                                    {guest.isPlusOne ? (
                                                        <span className="rounded-xs border border-rose/30 bg-blush/30 px-2 py-0 text-xs font-semibold uppercase tracking-[0.12em] text-rose">
                                                            +1
                                                        </span>
                                                    ) : null}
                                                </p>
                                                <p className="text-sm text-ink/75">{getInviteName(row)}</p>
                                            </div>
                                        </div>
                                        <span
                                            className={`shrink-0 rounded-xs border px-2 py-1 text-xs font-semibold uppercase tracking-[0.12em] ${
                                                checked
                                                    ? "border-sage/40 bg-sage/15 text-ink"
                                                    : "border-taupe/20 bg-white/80 text-ink/70"
                                            }`}
                                        >
                                            {checked ? "Arrived" : "Pending"}
                                        </span>
                                    </div>

                                    {activeEvent === "dinner" || guest.dietaryPreference ? (
                                        <dl className="mt-3 space-y-2 text-sm text-ink/80">
                                            {activeEvent === "dinner" ? (
                                                <div className="flex items-center justify-between gap-3">
                                                    <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                                        Table
                                                    </dt>
                                                    <dd className="text-right text-ink">
                                                        <TableCell
                                                            key={guest.tableName ?? ""}
                                                            guest={guest}
                                                            displayName={displayName}
                                                            listId="check-in-table-options"
                                                            onSave={onTableChange}
                                                            inputClassName="min-h-11 w-36"
                                                        />
                                                    </dd>
                                                </div>
                                            ) : null}
                                            {activeEvent === "dinner" ? (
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
                                                    {guest.dietaryPreference || (
                                                        <span className="text-ink/40">—</span>
                                                    )}
                                                </dd>
                                            </div>
                                        </dl>
                                    ) : null}
                                </li>
                            ),
                        )}
                    </ul>
                ) : (
                    <div className="rounded-xs border border-taupe/15 bg-cream/30 px-4 py-8 text-center italic text-ink/70">
                        No matching attendees for this check-in view.
                    </div>
                )}
            </div>

            {/* Desktop table */}
            <div
                className={`mt-5 hidden overflow-x-auto md:block ${
                    isFullscreen
                        ? "min-h-0 flex-1 overflow-y-auto rounded-xs border border-taupe/15"
                        : "overflow-y-visible"
                }`}
            >
                <table className="w-full min-w-160 text-left text-sm">
                    <thead className="sticky top-0 z-10 border-b border-taupe/15 bg-white text-taupe shadow-xs">
                        <tr>
                            <th className="bg-white py-3 pl-4 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                Arrived
                            </th>
                            <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                Guest
                            </th>
                            {activeEvent === "dinner" ? (
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                    Table
                                </th>
                            ) : null}
                            <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                Invite
                            </th>
                            {activeEvent === "dinner" ? (
                                <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                    Meal
                                </th>
                            ) : null}
                            <th className="bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                Dietary
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-taupe/10">
                        {filteredAttendees.length ? (
                            pagination.pageItems.map(
                                ({
                                    row,
                                    guest,
                                    displayName,
                                    checked,
                                }: {
                                    row: AdminInviteRow;
                                    guest: InviteGuest;
                                    displayName: string;
                                    checked: boolean;
                                }) => (
                                    <tr
                                        key={guest.id}
                                        className={`transition-colors ${
                                            checked ? "bg-sage/10 hover:bg-sage/15" : "hover:bg-cream/25"
                                        }`}
                                    >
                                        <td className="py-2 pl-4 pr-4">
                                            <button
                                                className="group flex size-10 cursor-pointer items-center justify-center rounded-xs transition hover:bg-taupe/10"
                                                type="button"
                                                role="checkbox"
                                                aria-checked={checked}
                                                aria-label={`Check in ${displayName}`}
                                                onClick={() => onToggleCheckIn(row, activeEvent, guest.id)}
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
                                        </td>
                                        <td className="py-3 pr-4">
                                            <span className="inline-flex items-center gap-2 font-medium text-ink">
                                                {displayName}
                                                {guest.isPlusOne ? (
                                                    <span className="rounded-xs border border-rose/30 bg-blush/30 px-2 py-0 text-xs font-semibold uppercase tracking-[0.12em] text-rose-text">
                                                        +1
                                                    </span>
                                                ) : null}
                                            </span>
                                        </td>
                                        {activeEvent === "dinner" ? (
                                            <td className="py-2 pr-4 text-ink/80">
                                                <TableCell
                                                    key={guest.tableName ?? ""}
                                                    guest={guest}
                                                    displayName={displayName}
                                                    listId="check-in-table-options"
                                                    onSave={onTableChange}
                                                />
                                            </td>
                                        ) : null}
                                        <td className="py-3 pr-4 text-ink/80">{getInviteName(row)}</td>
                                        {activeEvent === "dinner" ? (
                                            <td className="py-3 pr-4 text-ink/80">{guest.dinnerMeal}</td>
                                        ) : null}
                                        <td className="py-3 pr-4 text-ink/80">
                                            {guest.dietaryPreference || <span className="text-ink/40">—</span>}
                                        </td>
                                    </tr>
                                ),
                            )
                        ) : (
                            <tr>
                                <td
                                    colSpan={activeEvent === "dinner" ? 6 : 4}
                                    className="py-8 text-center text-ink/60"
                                >
                                    No matching attendees for this check-in view.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            <datalist id="check-in-table-options">
                {tableOptions.map((name) => (
                    <option key={name} value={name} />
                ))}
            </datalist>

            <Pagination
                page={pagination.page}
                pageCount={pagination.pageCount}
                total={pagination.total}
                start={pagination.start}
                end={pagination.end}
                onPageChange={pagination.setPage}
            />
        </section>
    );
}
