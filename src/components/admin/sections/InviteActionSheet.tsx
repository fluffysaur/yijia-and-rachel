import { useEffect, useId, useRef } from "react";
import { Button } from "../../Button";
import { getInviteName } from "../../../types/rsvp";
import { getTableStatus, tableStatusLabels } from "../../../lib/inviteStatus";
import { useDialogFocus } from "../../../lib/useDialogFocus";
import type { AdminInviteRow } from "../types";

const actionClass =
    "flex min-h-12 w-full cursor-pointer items-center border-t border-taupe/15 px-1 text-left text-base text-ink transition hover:bg-cream/50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40";

/** Phone bottom sheet with everything you can do to one invite; opened by tapping its row. */
export function InviteActionSheet({
    row,
    onClose,
    onInviteMessage,
    onEditRsvp,
    onMoveUp,
    onMoveDown,
}: {
    row: AdminInviteRow;
    onClose: () => void;
    onInviteMessage: (row: AdminInviteRow) => void;
    onEditRsvp: (row: AdminInviteRow) => void;
    /** Left out when ordering is off (a search or filter is active). */
    onMoveUp?: (() => void) | null;
    onMoveDown?: (() => void) | null;
}) {
    const dialogRef = useRef<HTMLDivElement>(null);
    const titleId = useId();
    const name = getInviteName(row);
    const churchCount = row.guests.filter((guest) => guest.churchInvited).length;
    const dinnerCount = row.guests.filter((guest) => guest.dinnerInvited).length;
    const table = row.guests.find((guest) => guest.tableName)?.tableName;

    useDialogFocus({ open: true, containerRef: dialogRef, onClose });

    useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = previous;
        };
    }, []);

    const hasMove = onMoveUp !== undefined || onMoveDown !== undefined;

    return (
        <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="fixed inset-0 z-50 flex items-end bg-ink/30 focus:outline-none"
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div className="max-h-[85dvh] w-full overflow-y-auto border-t border-taupe/20 bg-white px-6 pb-6 pt-3 shadow-[0_-12px_40px_rgba(51,43,39,0.12)] motion-safe:animate-[sheet-up_200ms_ease-out]">
                <div className="mx-auto mb-4 h-1 w-10 rounded-xs bg-taupe/40" aria-hidden="true" />
                <h2 id={titleId} className="font-display text-3xl text-ink">
                    {name}
                </h2>
                <p className="mt-1 text-table text-ink/70">
                    {[
                        tableStatusLabels[getTableStatus(row)],
                        `Church ${churchCount}`,
                        `Dinner ${dinnerCount}`,
                        table || null,
                    ]
                        .filter(Boolean)
                        .join(", ")}
                </p>
                <Button
                    className="mt-4 w-full"
                    onClick={() => {
                        onClose();
                        onInviteMessage(row);
                    }}
                >
                    Send invite message
                </Button>
                <div className="mt-4">
                    <button
                        type="button"
                        className={actionClass}
                        onClick={() => {
                            onClose();
                            onEditRsvp(row);
                        }}
                    >
                        Edit invite and guests
                    </button>
                    {hasMove ? (
                        <>
                            <button type="button" className={actionClass} disabled={!onMoveUp} onClick={() => onMoveUp?.()}>
                                Move up
                            </button>
                            <button type="button" className={actionClass} disabled={!onMoveDown} onClick={() => onMoveDown?.()}>
                                Move down
                            </button>
                        </>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
