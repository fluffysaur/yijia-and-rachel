import { useEffect, useRef, type RefObject } from "react";

const TABBABLE_SELECTOR = [
    "a[href]",
    "area[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "iframe",
    "summary",
    "[contenteditable]:not([contenteditable='false'])",
    "[tabindex]",
].join(", ");

type UseDialogFocusOptions = {
    open: boolean;
    containerRef: RefObject<HTMLElement | null>;
    onClose: () => void;
    closeDisabled?: boolean;
};

function isElementTabbable(element: HTMLElement): boolean {
    if (element.matches(":disabled")) {
        return false;
    }

    if (element.getAttribute("tabindex") === "-1") {
        return false;
    }

    // jsdom reports tabIndex = -1 on contenteditable elements without an explicit tabindex attribute.
    if (!element.isContentEditable && element.tabIndex < 0) {
        return false;
    }

    if (element.closest("[hidden], [inert]")) {
        return false;
    }

    let current: HTMLElement | null = element;
    while (current) {
        const style = window.getComputedStyle(current);
        if (style.display === "none" || style.visibility === "hidden") {
            return false;
        }
        current = current.parentElement;
    }

    return true;
}

/**
 * Returns keyboard-tabbable elements within `container`, excluding disabled,
 * `inert`, `hidden`, and visually hidden descendants.
 */
export function getTabbableElements(container: HTMLElement): HTMLElement[] {
    if (container.closest("[hidden], [inert]")) {
        return [];
    }

    return Array.from(container.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR)).filter(
        isElementTabbable,
    );
}

/**
 * Shared modal focus manager: moves focus into the dialog on open, traps Tab
 * and Shift+Tab inside it, closes on Escape (unless `closeDisabled`), and
 * restores focus to the triggering element on close or unmount.
 */
export function useDialogFocus({
    open,
    containerRef,
    onClose,
    closeDisabled = false,
}: UseDialogFocusOptions) {
    const previousFocusRef = useRef<HTMLElement | null>(null);
    const onCloseRef = useRef(onClose);
    const closeDisabledRef = useRef(closeDisabled);

    useEffect(() => {
        onCloseRef.current = onClose;
        closeDisabledRef.current = closeDisabled;
    });

    useEffect(() => {
        if (!open) {
            return;
        }

        const container = containerRef.current;
        if (!container) {
            return;
        }

        const activeElement =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (activeElement && !container.contains(activeElement)) {
            previousFocusRef.current = activeElement;
        }

        if (!container.contains(document.activeElement)) {
            const tabbable = getTabbableElements(container);
            const initialTarget = tabbable[0] ?? container;
            initialTarget.focus();
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.isComposing) {
                return;
            }

            if (event.key === "Escape") {
                if (!closeDisabledRef.current) {
                    event.preventDefault();
                    onCloseRef.current();
                }
                return;
            }

            if (event.key !== "Tab") {
                return;
            }

            const tabbable = getTabbableElements(container);
            if (tabbable.length === 0) {
                event.preventDefault();
                container.focus();
                return;
            }

            const first = tabbable[0];
            const last = tabbable[tabbable.length - 1];
            const current = document.activeElement;

            if (
                !(current instanceof HTMLElement) ||
                !container.contains(current) ||
                current === container
            ) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
                return;
            }

            if (event.shiftKey) {
                if (current === first || !tabbable.includes(current)) {
                    event.preventDefault();
                    last.focus();
                }
                return;
            }

            if (current === last || !tabbable.includes(current)) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("keydown", handleKeyDown);

            const restoreTarget = previousFocusRef.current;
            previousFocusRef.current = null;
            if (
                restoreTarget &&
                restoreTarget.isConnected &&
                !restoreTarget.closest("[inert], [hidden]")
            ) {
                restoreTarget.focus();
            }
        };
    }, [containerRef, open]);
}
