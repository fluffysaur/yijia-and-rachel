import { ChevronLeft, ChevronRight, RotateCcw, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "../../Button";
import { useSiteContent } from "../../content/ContentContext";
import { InviteOpening } from "../../invite/InviteOpening";
import { buildAdminPreviewInvitation } from "../../../lib/inviteOpening";
import { prefersReducedMotion } from "../../../lib/reducedMotion";
import { useDialogFocus } from "../../../lib/useDialogFocus";
import { getInviteName } from "../../../types/rsvp";
import { iconControlClass } from "../controlStyles";
import type { AdminInviteRow } from "../types";

/** How long the MonogramRing loader shows before settling into the sealed envelope. */
export const previewLoaderMs = 1400;

const noop = () => undefined;

const barIconClass = `inline-flex ${iconControlClass} shrink-0 cursor-pointer items-center justify-center rounded-xs border border-transparent text-ink transition hover:border-olive/20 hover:bg-linen focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40`;

type InviteCardPreviewModalProps = {
    open: boolean;
    rows: AdminInviteRow[];
    activeRowId: string | null;
    onSelectRowId: (id: string) => void;
    onEditInvite?: (row: AdminInviteRow) => void;
    onClose: () => void;
};

/**
 * Full-screen read-only preview of the guest invite card opening (Option A: minimal top bar).
 * Shows the MonogramRing loader on initial open and replay, and resets to the sealed envelope on Prev/Next.
 */
export function InviteCardPreviewModal({
    open,
    rows,
    activeRowId,
    onSelectRowId,
    onEditInvite,
    onClose,
}: InviteCardPreviewModalProps) {
    const dialogRef = useRef<HTMLDivElement>(null);
    const titleId = useId();
    const siteContent = useSiteContent();
    const [playKey, setPlayKey] = useState(0);
    const [loaderPending, setLoaderPending] = useState(false);
    const [wasOpen, setWasOpen] = useState(false);

    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) {
            setPlayKey((value) => value + 1);
            setLoaderPending(!prefersReducedMotion());
        } else {
            setLoaderPending(false);
        }
    }

    const activeIndex = useMemo(
        () => (activeRowId ? rows.findIndex((row) => row.id === activeRowId) : -1),
        [activeRowId, rows],
    );
    const activeRow = activeIndex >= 0 ? rows[activeIndex] : null;
    const isVisible = open && Boolean(activeRow);

    const invitation = useMemo(() => {
        if (!activeRow || siteContent.status !== "ready") return null;
        return buildAdminPreviewInvitation(siteContent.content, activeRow);
    }, [activeRow, siteContent.content, siteContent.status]);

    useDialogFocus({ open: isVisible, containerRef: dialogRef, onClose });

    useEffect(() => {
        if (!isVisible) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = previous;
        };
    }, [isVisible]);

    useEffect(() => {
        if (!isVisible || !loaderPending) return;
        const timer = window.setTimeout(() => setLoaderPending(false), previewLoaderMs);
        return () => window.clearTimeout(timer);
    }, [isVisible, loaderPending, playKey]);

    if (!isVisible || !activeRow) return null;

    const selectIndex = (nextIndex: number) => {
        const nextRow = rows[nextIndex];
        if (!nextRow) return;
        setLoaderPending(false);
        setPlayKey((value) => value + 1);
        onSelectRowId(nextRow.id);
    };

    const replay = () => {
        setPlayKey((value) => value + 1);
        setLoaderPending(!prefersReducedMotion());
    };

    const inviteName = getInviteName(activeRow);

    return (
        <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="fixed inset-0 z-50 flex flex-col bg-ivory focus:outline-none"
        >
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-olive/15 bg-ivory/95 px-2 py-1">
                <div className="flex min-w-0 items-center gap-1">
                    <button
                        type="button"
                        className={barIconClass}
                        aria-label="Previous invite"
                        title="Previous invite"
                        disabled={activeIndex <= 0}
                        onClick={() => selectIndex(activeIndex - 1)}
                    >
                        <ChevronLeft
                            size={16}
                            aria-hidden="true"
                        />
                    </button>
                    <h2
                        id={titleId}
                        className="truncate text-sm font-medium text-ink"
                    >
                        {inviteName}
                    </h2>
                    <span className="shrink-0 pl-1 text-xs tabular-nums text-taupe">
                        {activeIndex + 1}/{rows.length}
                    </span>
                    <button
                        type="button"
                        className={barIconClass}
                        aria-label="Next invite"
                        title="Next invite"
                        disabled={activeIndex >= rows.length - 1}
                        onClick={() => selectIndex(activeIndex + 1)}
                    >
                        <ChevronRight
                            size={16}
                            aria-hidden="true"
                        />
                    </button>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                    <button
                        type="button"
                        className={barIconClass}
                        aria-label="Replay invite opening"
                        title="Replay invite opening"
                        onClick={replay}
                    >
                        <RotateCcw
                            size={16}
                            aria-hidden="true"
                        />
                    </button>
                    <button
                        type="button"
                        className={barIconClass}
                        aria-label="Close preview"
                        title="Close preview"
                        onClick={onClose}
                    >
                        <X
                            size={16}
                            aria-hidden="true"
                        />
                    </button>
                </div>
            </header>

            <div className="stationery-fonts relative min-h-0 flex-1 overflow-y-auto">
                {siteContent.status === "error" ? (
                    <InviteOpening
                        key={`err-${activeRow.id}-${playKey}`}
                        preview
                        invitation={null}
                        loadError={{
                            message: "Couldn't load event details for this preview.",
                            onRetry: siteContent.retry,
                        }}
                        onRsvp={noop}
                        onViewSite={noop}
                    />
                ) : siteContent.status === "loading" || !invitation ? (
                    <InviteOpening
                        key={`load-${activeRow.id}-${playKey}`}
                        preview
                        invitation={null}
                        onRsvp={noop}
                        onViewSite={noop}
                    />
                ) : invitation.events.length === 0 ? (
                    <div className="invite-stage relative grid min-h-full place-items-center px-4 py-24">
                        <div className="w-full max-w-sm rounded-xs border border-olive/20 bg-ivory p-6 text-center shadow-sm">
                            <h3 className="font-display text-2xl text-ink">No events assigned</h3>
                            <p className="mt-2 text-base leading-relaxed text-taupe">
                                This invite has neither Church nor Dinner checked yet. Edit the invite to preview its
                                card.
                            </p>
                            {onEditInvite ? (
                                <Button
                                    type="button"
                                    variant="secondary"
                                    className="mt-5"
                                    onClick={() => onEditInvite(activeRow)}
                                >
                                    Edit invite
                                </Button>
                            ) : null}
                        </div>
                    </div>
                ) : (
                    <InviteOpening
                        key={`${activeRow.id}-${playKey}`}
                        preview
                        invitation={loaderPending ? null : invitation}
                        onRsvp={noop}
                        onViewSite={noop}
                    />
                )}
            </div>
        </div>
    );
}
