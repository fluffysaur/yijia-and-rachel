import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "../../../lib/useDialogFocus";
import { Button } from "../../Button";

/** A bottom sheet on a phone, a centred dialog from `sm` up, with Cancel at the foot. */
export function AdminSheet({
    title,
    children,
    onClose,
    closeDisabled = false,
}: {
    title: string;
    children: ReactNode;
    onClose: () => void;
    closeDisabled?: boolean;
}) {
    const dialogRef = useRef<HTMLDivElement>(null);
    const titleId = useId();

    useDialogFocus({ open: true, containerRef: dialogRef, onClose, closeDisabled });

    useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = previous;
        };
    }, []);

    return createPortal(
        <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="fixed inset-0 z-70 flex items-end justify-center bg-ink/30 focus:outline-none sm:items-center sm:p-6"
            onClick={(event) => {
                if (event.target === event.currentTarget && !closeDisabled) onClose();
            }}
        >
            <div className="max-h-[92dvh] w-full overflow-y-auto border-t border-taupe/20 bg-white px-4 pb-4 pt-6 shadow-[0_-12px_40px_rgba(51,43,39,0.12)] motion-safe:animate-[sheet-up_200ms_ease-out] sm:max-w-lg sm:rounded-xs sm:border sm:px-6">
                <h2 id={titleId} className="font-display text-2xl font-semibold text-ink">
                    {title}
                </h2>
                {children}
                <Button variant="ghost" className="mt-2 w-full" onClick={onClose} disabled={closeDisabled}>
                    Cancel
                </Button>
            </div>
        </div>,
        document.body,
    );
}
