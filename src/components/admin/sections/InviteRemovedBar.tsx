import { REMOVE_UNDO_MS, type PendingRemoval } from "../useDelayedInviteRemoval";
import { controlHeightClass } from "../controlStyles";

/** Dark bar shown while a removed invite can still be brought back; the line runs out when the delete is sent. */
export function InviteRemovedBar({ removal, onUndo }: { removal: PendingRemoval; onUndo: () => void }) {
    return (
        <div
            role="status"
            className="fixed inset-x-4 bottom-4 z-60 mx-auto max-w-lg overflow-hidden rounded-xs bg-ink text-white shadow-[0_8px_24px_rgba(51,43,39,0.25)]"
        >
            <div className="flex items-center gap-3 pl-4">
                <p className="min-w-0 flex-1 truncate py-3 text-base">{`Removed ${removal.name}`}</p>
                <button
                    type="button"
                    onClick={onUndo}
                    className={`${controlHeightClass} shrink-0 cursor-pointer px-4 text-control font-medium uppercase tracking-[0.14em] text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white`}
                >
                    Undo
                </button>
            </div>
            <div
                aria-hidden="true"
                className="h-0.5 origin-left bg-white/70 motion-safe:animate-[undo-countdown_linear_forwards]"
                style={{ animationDuration: `${REMOVE_UNDO_MS}ms` }}
            />
        </div>
    );
}
