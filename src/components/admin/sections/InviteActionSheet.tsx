import { Church, Utensils } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../Button";
import { getGuestDisplayName, getInviteName, type InviteGuest } from "../../../types/rsvp";
import { getTableStatus, tableStatusLabels } from "../../../lib/inviteStatus";
import { useDialogFocus } from "../../../lib/useDialogFocus";
import type { AdminInviteRow } from "../types";
import { KidsNames, StatusIcon } from "./inviteEditorParts";
import { NameFixReview, type NameFixDecision } from "./NameFixReview";

const actionClass =
    "flex min-h-12 w-full cursor-pointer items-center border-t border-taupe/15 px-1 text-left text-base text-ink transition hover:bg-linen/50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40";

/** Phone bottom sheet with everything you can do to one invite; opened by tapping its row. */
export function InviteActionSheet({
    row,
    onClose,
    onInviteMessage,
    onPreviewInvite,
    onEditRsvp,
    onMoveUp,
    onMoveDown,
    onDelete,
    onResolveNameFix,
}: {
    row: AdminInviteRow;
    onClose: () => void;
    onInviteMessage: (row: AdminInviteRow) => void;
    onPreviewInvite?: (row: AdminInviteRow) => void;
    onEditRsvp: (row: AdminInviteRow) => void;
    /** Left out when ordering is off (a search or filter is active). */
    onMoveUp?: (() => void) | null;
    onMoveDown?: (() => void) | null;
    /** Removes the invite (the page shows an Undo bar); left out when removing is not available. */
    onDelete?: (row: AdminInviteRow) => void;
    /** Accepts (renames the guest) or dismisses a guest's suggested name fix; resolves once saved. */
    onResolveNameFix?: (row: AdminInviteRow, guest: InviteGuest, decision: NameFixDecision) => Promise<void>;
}) {
    const [confirmingDelete, setConfirmingDelete] = useState(false);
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
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-table text-ink/70">
                    <span className="inline-flex items-center gap-1">
                        <StatusIcon status={getTableStatus(row)} />
                        {tableStatusLabels[getTableStatus(row)]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{table || "No table"}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                        <Church size={16} aria-hidden="true" />
                        <span className="sr-only">Church </span>
                        {churchCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <Utensils size={16} aria-hidden="true" />
                        <span className="sr-only">Dinner </span>
                        {dinnerCount}
                    </span>
                </p>
                <KidsNames row={row} className="mt-1 block" />
                {onResolveNameFix
                    ? row.guests
                          .filter((guest) => guest.suggestedName)
                          .map((guest) => (
                              <div key={guest.id} className="mt-4">
                                  <NameFixReview
                                      guestName={getGuestDisplayName(guest)}
                                      suggestedName={guest.suggestedName ?? ""}
                                      onDecide={(decision) => onResolveNameFix(row, guest, decision)}
                                  />
                              </div>
                          ))
                    : null}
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
                    {onPreviewInvite ? (
                        <button
                            type="button"
                            className={actionClass}
                            onClick={() => {
                                onClose();
                                onPreviewInvite(row);
                            }}
                        >
                            Preview invite card
                        </button>
                    ) : null}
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
                    {onDelete ? (
                        <button
                            type="button"
                            className={`${actionClass} text-plum`}
                            onClick={() => setConfirmingDelete(true)}
                        >
                            Delete invite
                        </button>
                    ) : null}
                </div>
                {confirmingDelete && onDelete ? (
                    <div role="alertdialog" aria-label="Confirm delete" className="mt-4 border border-plum/30 bg-bloom-blush p-4">
                        <p className="text-base text-ink">Remove this invite and its replies?</p>
                        <div className="mt-3 flex gap-2">
                            <Button variant="secondary" className="flex-1 px-4" onClick={() => setConfirmingDelete(false)}>
                                Keep
                            </Button>
                            <Button
                                variant="danger"
                                className="flex-1 px-4"
                                onClick={() => {
                                    onClose();
                                    onDelete(row);
                                }}
                            >
                                Remove
                            </Button>
                        </div>
                    </div>
                ) : null}
            </div>
        </div>
    );
}
