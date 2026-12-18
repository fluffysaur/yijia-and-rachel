import { LoaderCircle, MoreHorizontal, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link } from "react-router";
import { DropdownSurface } from "../../DropdownSurface";
import { useIsSheet } from "../../../lib/useIsSheet";
import { controlHeightClass, controlMinWidthClass } from "../controlStyles";

export type InviteMenuItem = {
    label: string;
    icon: LucideIcon;
    onSelect?: () => void;
    /** Makes the item a link instead of a button. */
    to?: string;
    disabled?: boolean;
    /** Shows a spinner in place of the icon. */
    busy?: boolean;
    /** Rose text, for an action that failed. */
    alert?: boolean;
    /** A trailing count or note, such as "2 to send". */
    chip?: { text: string; tone: "cream" | "rose"; label?: string };
    /** Consecutive items with the same group sit under its heading; a divider separates groups. */
    group?: string;
};

/** The count on the menu trigger: a number, or "!" for something that needs a look. */
export type InviteMenuBadge = { text: string; label: string };

const chipToneClass = {
    cream: "bg-cream text-ink",
    rose: "bg-rose-text text-white",
};

const itemClass = `flex ${controlHeightClass} w-full cursor-pointer items-center gap-2 rounded-xs px-3 text-left text-sm text-ink transition hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50`;
const sheetItemClass =
    "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-none border-b border-taupe/15 px-4 text-left text-base text-ink transition hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50";

/** A "more" menu: arrow keys move between items, Home and End jump, Escape closes and returns focus to the trigger. */
export function InviteMoreMenu({
    items,
    label = "More actions",
    className = "",
    onOpenChange,
    badge,
}: {
    items: InviteMenuItem[];
    label?: string;
    className?: string;
    onOpenChange?: (open: boolean) => void;
    badge?: InviteMenuBadge | null;
}) {
    const [open, setOpenState] = useState(false);
    const headingId = useId();
    const menuRef = useRef<HTMLDivElement | null>(null);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const isSheet = useIsSheet();
    const rowClass = isSheet ? sheetItemClass : itemClass;

    const setOpen = (next: boolean) => {
        setOpenState(next);
        onOpenChange?.(next);
    };

    const close = (returnFocus: boolean) => {
        setOpen(false);
        if (returnFocus) triggerRef.current?.focus();
    };

    const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
        const found = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>("[role='menuitem']:not(:disabled)"),
        );
        const index = found.indexOf(document.activeElement as HTMLElement);

        if (event.key === "ArrowDown") {
            event.preventDefault();
            found[(index + 1) % found.length]?.focus();
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            found[(index - 1 + found.length) % found.length]?.focus();
        } else if (event.key === "Home") {
            event.preventDefault();
            found[0]?.focus();
        } else if (event.key === "End") {
            event.preventDefault();
            found[found.length - 1]?.focus();
        } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close(true);
        } else if (event.key === "Tab" && !isSheet) {
            setOpen(false);
        }
    };

    useEffect(() => {
        // The sheet is a modal portal with its own backdrop, so only the popover closes on outside clicks.
        if (!open || isSheet) return;

        const handlePointerDown = (event: MouseEvent) => {
            if (!menuRef.current?.contains(event.target as Node)) {
                setOpenState(false);
                onOpenChange?.(false);
            }
        };

        document.addEventListener("mousedown", handlePointerDown);
        return () => document.removeEventListener("mousedown", handlePointerDown);
    }, [open, isSheet, onOpenChange]);

    const renderItem = ({ label: itemLabel, icon: Icon, onSelect, to, disabled, busy, alert, chip }: InviteMenuItem) => {
        const content = (
            <>
                {busy ? (
                    <LoaderCircle size={16} className="shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                    <Icon size={16} className="shrink-0" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1">{itemLabel}</span>
                {chip ? (
                    <span
                        className={`inline-flex shrink-0 items-center rounded-xs px-2 text-xs font-semibold leading-5 ${chipToneClass[chip.tone]}`}
                        aria-label={chip.label}
                    >
                        {chip.text}
                    </span>
                ) : null}
            </>
        );
        const rowClassName = alert ? rowClass.replace(" text-ink ", " text-rose-text ") : rowClass;
        return to ? (
            <Link key={itemLabel} to={to} role="menuitem" className={rowClassName} onClick={() => close(false)}>
                {content}
            </Link>
        ) : (
            <button
                key={itemLabel}
                className={rowClassName}
                type="button"
                role="menuitem"
                disabled={disabled}
                aria-busy={busy || undefined}
                onClick={() => {
                    close(false);
                    onSelect?.();
                }}
            >
                {content}
            </button>
        );
    };

    return (
        <div ref={menuRef} className={`relative ${className}`}>
            <button
                ref={triggerRef}
                className={`relative inline-flex ${controlHeightClass} ${controlMinWidthClass} cursor-pointer items-center justify-center rounded-xs border border-taupe/20 bg-white px-3 text-ink transition hover:border-ink hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
                type="button"
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={label}
                aria-describedby={badge ? `${headingId}-badge` : undefined}
                title={label}
                onClick={() => setOpen(!open)}
            >
                <MoreHorizontal size={16} className="shrink-0" />
                {badge ? (
                    <span
                        data-testid="menu-badge"
                        className="absolute -right-2 -top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-xs bg-rose-text px-1 text-xs font-semibold leading-none text-white"
                        aria-hidden="true"
                    >
                        {badge.text}
                    </span>
                ) : null}
                {badge ? (
                    <span id={`${headingId}-badge`} className="sr-only">
                        {badge.label}
                    </span>
                ) : null}
            </button>
            <DropdownSurface
                open={open}
                onClose={() => close(true)}
                title={label}
                popoverClassName="absolute right-0 top-full z-40 mt-2 w-64 rounded-xs border border-taupe/20 bg-white p-1 shadow-md"
                initialFocusSelector="[role='menuitem']:not(:disabled)"
            >
                <div role="menu" aria-label={label} onKeyDown={handleKeyDown}>
                    {groupRuns(items).map((run, runIndex) => {
                        const rows = run.items.map((item) => renderItem(item));
                        const divider =
                            runIndex > 0 && !isSheet ? (
                                <div role="separator" className="my-1 border-t border-taupe/15" />
                            ) : null;
                        if (!run.group) {
                            return (
                                <div key={`run-${runIndex}`} role="none">
                                    {divider}
                                    {rows}
                                </div>
                            );
                        }
                        const id = `${headingId}-${runIndex}`;
                        return (
                            <div key={`run-${runIndex}`} role="none">
                                {divider}
                                <div role="group" aria-labelledby={id}>
                                    <div
                                        id={id}
                                        className={`${isSheet ? "px-4" : "px-3"} pb-1 pt-2 text-xs font-semibold uppercase tracking-[0.16em] text-ink/60`}
                                    >
                                        {run.group}
                                    </div>
                                    {rows}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </DropdownSurface>
        </div>
    );
}

/** Splits the items into runs of the same group, in order. */
function groupRuns(items: InviteMenuItem[]) {
    const runs: { group?: string; items: InviteMenuItem[] }[] = [];
    for (const item of items) {
        const last = runs[runs.length - 1];
        if (last && last.group === item.group) last.items.push(item);
        else runs.push({ group: item.group, items: [item] });
    }
    return runs;
}
