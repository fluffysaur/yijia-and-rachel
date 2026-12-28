import { X } from "lucide-react";
import { Button } from "../../Button";
import { iconControlClass } from "../controlStyles";

/** What happened to the last move: it worked (Undo), or it failed and the row is back where it was (Try again). */
export type MoveNotice =
    | { kind: "moved"; message: string; onUndo: () => void }
    | { kind: "failed"; message: string; onRetry: () => void };

export function InviteMoveNotice({ notice, onDismiss }: { notice: MoveNotice; onDismiss: () => void }) {
    const failed = notice.kind === "failed";
    return (
        <div
            role={failed ? "alert" : "status"}
            className={`mt-4 flex flex-wrap items-center gap-3 rounded-xs border px-4 py-2 ${
                failed ? "border-plum/30 bg-bloom-blush" : "border-taupe/20 bg-linen/40"
            }`}
        >
            <p className="min-w-0 flex-1 text-base leading-relaxed text-ink">{notice.message}</p>
            <Button
                variant="secondary"
                className="px-4"
                onClick={failed ? notice.onRetry : notice.onUndo}
            >
                {failed ? "Try again" : "Undo"}
            </Button>
            <button
                type="button"
                aria-label="Dismiss"
                title="Dismiss"
                onClick={onDismiss}
                className={`inline-flex ${iconControlClass} shrink-0 cursor-pointer items-center justify-center rounded-xs text-ink/60 transition hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
            >
                <X size={16} aria-hidden="true" />
            </button>
        </div>
    );
}
