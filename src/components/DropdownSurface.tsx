import { X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "../lib/useDialogFocus";
import { useIsSheet } from "../lib/useIsSheet";

/** Locks background page scroll while `active`, restoring whatever was set before. */
function useScrollLock(active: boolean) {
    useEffect(() => {
        if (!active) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = previous;
        };
    }, [active]);
}

type DropdownSurfaceProps = {
    open: boolean;
    onClose: () => void;
    /** Sheet heading and dialog name. */
    title: string;
    /** Id of the surface, so the trigger can point `aria-controls` at it. */
    id?: string;
    /** Classes for the anchored popover (sm and above); the caller positions it. */
    popoverClassName: string;
    /** Focused on open when it matches inside the surface (popover and sheet). */
    initialFocusSelector?: string;
    children: ReactNode;
};

function Sheet({
    onClose,
    title,
    id,
    initialFocusSelector,
    children,
}: Omit<DropdownSurfaceProps, "open" | "popoverClassName">) {
    const sheetRef = useRef<HTMLDivElement>(null);
    const [entered, setEntered] = useState(false);

    useDialogFocus({ open: true, containerRef: sheetRef, onClose });
    useScrollLock(true);

    useEffect(() => {
        if (initialFocusSelector) {
            sheetRef.current?.querySelector<HTMLElement>(initialFocusSelector)?.focus();
        }
    }, [initialFocusSelector]);

    useEffect(() => {
        const frame = requestAnimationFrame(() => setEntered(true));
        return () => cancelAnimationFrame(frame);
    }, []);

    return createPortal(
        <div className="fixed inset-0 z-50">
            <div
                aria-hidden="true"
                data-testid="dropdown-sheet-backdrop"
                className={`absolute inset-0 bg-ink/30 transition-opacity duration-300 motion-reduce:transition-none ${
                    entered ? "opacity-100" : "opacity-0"
                }`}
                onClick={onClose}
            />
            <div
                ref={sheetRef}
                id={id}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                tabIndex={-1}
                className={`absolute inset-x-0 bottom-0 flex max-h-[75dvh] flex-col rounded-none border-t border-taupe/25 bg-white pb-[env(safe-area-inset-bottom)] transition-transform duration-300 focus:outline-none motion-reduce:transition-none ${
                    entered ? "translate-y-0" : "translate-y-full"
                }`}
            >
                <div className="flex shrink-0 items-center justify-between gap-4 border-b border-taupe/15 py-2 pl-4 pr-2">
                    <h2 className="font-display text-2xl text-ink">{title}</h2>
                    <button
                        type="button"
                        aria-label={`Close ${title}`}
                        onClick={onClose}
                        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-none text-ink transition hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
            </div>
        </div>,
        document.body,
    );
}

function Popover({
    id,
    popoverClassName,
    initialFocusSelector,
    children,
}: Pick<DropdownSurfaceProps, "id" | "popoverClassName" | "initialFocusSelector" | "children">) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (initialFocusSelector) {
            ref.current?.querySelector<HTMLElement>(initialFocusSelector)?.focus();
        }
    }, [initialFocusSelector]);

    return (
        <div ref={ref} id={id} className={popoverClassName}>
            {children}
        </div>
    );
}

/**
 * Responsive dropdown container: an anchored popover from `sm` up, and a full-width
 * bottom sheet (portal, scroll lock, focus trap, backdrop/x/Escape dismiss) below it.
 * Callers keep popover-only behaviour (outside-click close) off while `useIsSheet()` is true.
 */
export function DropdownSurface({ open, popoverClassName, ...rest }: DropdownSurfaceProps) {
    const isSheet = useIsSheet();
    if (!open) return null;
    return isSheet ? (
        <Sheet {...rest} />
    ) : (
        <Popover
            id={rest.id}
            popoverClassName={popoverClassName}
            initialFocusSelector={rest.initialFocusSelector}
        >
            {rest.children}
        </Popover>
    );
}
