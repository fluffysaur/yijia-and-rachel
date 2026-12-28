import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { controlHeightClass, iconControlClass } from "../controlStyles";
import type { LinksToastState } from "./useGeneralLinks";

const actionClass = `inline-flex ${controlHeightClass} shrink-0 cursor-pointer items-center px-3 text-control font-medium uppercase tracking-[0.14em] text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white`;

/** The dark bar after a change, styled like InviteRemovedBar. It stays until the next change or Dismiss. */
export function LinksToast({
    toast,
    raised,
    onDismiss,
}: {
    toast: LinksToastState | null;
    /** Moves it above the "Removed …" bar, so both Undo buttons stay usable. */
    raised: boolean;
    onDismiss: () => void;
}) {
    const barRef = useRef<HTMLDivElement>(null);

    // The button just pressed is often gone with its card: Tab then starts at this bar.
    useEffect(() => {
        if (toast && document.activeElement === document.body) barRef.current?.focus({ preventScroll: true });
    }, [toast]);

    return (
        <div role="status" className={`fixed inset-x-4 z-40 mx-auto max-w-lg ${raised ? "bottom-20" : "bottom-4"}`}>
            {toast ? (
                <div
                    ref={barRef}
                    tabIndex={-1}
                    className="flex items-center rounded-xs bg-ink py-1 pl-4 pr-1 text-white shadow-[0_8px_24px_rgba(51,43,39,0.25)] focus:outline-none"
                >
                    <p className="min-w-0 flex-1 py-2 pr-2 text-base">{toast.message}</p>
                    {toast.whatsapp ? (
                        <a
                            className={actionClass}
                            href={toast.whatsapp.url}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Message ${toast.whatsapp.name} on WhatsApp`}
                        >
                            Message
                        </a>
                    ) : null}
                    {toast.onUndo ? (
                        <button type="button" className={actionClass} onClick={toast.onUndo}>
                            Undo
                        </button>
                    ) : null}
                    <button
                        type="button"
                        aria-label="Dismiss"
                        onClick={onDismiss}
                        className={`inline-flex ${iconControlClass} shrink-0 cursor-pointer items-center justify-center text-white/70 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white`}
                    >
                        <X size={16} aria-hidden="true" />
                    </button>
                </div>
            ) : null}
        </div>
    );
}
