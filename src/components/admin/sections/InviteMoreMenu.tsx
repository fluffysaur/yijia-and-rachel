import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link } from "react-router";
import { DropdownSurface } from "../../DropdownSurface";
import { useIsSheet } from "../../../lib/useIsSheet";

export type InviteMenuItem = {
    label: string;
    icon: LucideIcon;
    onSelect?: () => void;
    /** Makes the item a link instead of a button. */
    to?: string;
    disabled?: boolean;
};

const itemClass =
    "flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xs px-3 text-left text-sm text-ink transition hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50";
const sheetItemClass =
    "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-none border-b border-taupe/15 px-4 text-left text-base text-ink transition hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50";

/** A "more" menu: arrow keys move between items, Home and End jump, Escape closes and returns focus to the trigger. */
export function InviteMoreMenu({
    items,
    label = "More actions",
    className = "",
    onOpenChange,
}: {
    items: InviteMenuItem[];
    label?: string;
    className?: string;
    onOpenChange?: (open: boolean) => void;
}) {
    const [open, setOpenState] = useState(false);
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

    return (
        <div ref={menuRef} className={`relative ${className}`}>
            <button
                ref={triggerRef}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xs border border-taupe/20 bg-white px-3 text-ink transition hover:border-ink hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                type="button"
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={label}
                title={label}
                onClick={() => setOpen(!open)}
            >
                <MoreHorizontal size={16} className="shrink-0" />
            </button>
            <DropdownSurface
                open={open}
                onClose={() => close(true)}
                title={label}
                popoverClassName="absolute right-0 top-full z-40 mt-2 w-56 rounded-xs border border-taupe/20 bg-white p-1 shadow-md"
                initialFocusSelector="[role='menuitem']:not(:disabled)"
            >
                <div role="menu" aria-label={label} onKeyDown={handleKeyDown}>
                    {items.map(({ label: itemLabel, icon: Icon, onSelect, to, disabled }) =>
                        to ? (
                            <Link
                                key={itemLabel}
                                to={to}
                                role="menuitem"
                                className={rowClass}
                                onClick={() => close(false)}
                            >
                                <Icon size={16} className="shrink-0" aria-hidden="true" />
                                {itemLabel}
                            </Link>
                        ) : (
                            <button
                                key={itemLabel}
                                className={rowClass}
                                type="button"
                                role="menuitem"
                                disabled={disabled}
                                onClick={() => {
                                    close(false);
                                    onSelect?.();
                                }}
                            >
                                <Icon size={16} className="shrink-0" aria-hidden="true" />
                                {itemLabel}
                            </button>
                        ),
                    )}
                </div>
            </DropdownSurface>
        </div>
    );
}
