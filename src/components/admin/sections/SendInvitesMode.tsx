import { Check, ChevronRight, SkipForward, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { Button, LinkButton } from "../../Button";
import { useSiteContent } from "../../content/ContentContext";
import { InviteMessagePreview } from "../InviteMessagePreview";
import { rsvpDeadlinePath } from "../adminPaths";
import type { AdminInviteRow } from "../types";
import type { CategoryFilter } from "../../../lib/inviteCategories";
import { buildInviteLink } from "../../../lib/inviteLink";
import {
    buildInviteMessage,
    buildInviteSegments,
    getSendBlockers,
    hasDinnerInvite,
    type InviteMessageInput,
} from "../../../lib/inviteMessage";
import { buildShareUrl, inviteApps } from "../../../lib/inviteSend";
import { prefersReducedMotion } from "../../../lib/reducedMotion";
import { getInviteMessageTemplates, getRsvpSettings } from "../../../lib/rsvpRepository";
import {
    buildSendQueue,
    createSendQueue,
    currentId,
    isDone,
    nextId,
    progress,
    sendQueueReducer,
} from "../../../lib/sendQueue";
import { getInviteName, type InviteMessageTemplates } from "../../../types/rsvp";
import { REMOVE_UNDO_MS } from "../useDelayedInviteRemoval";
import { controlHeightClass, iconControlClass } from "../controlStyles";

/** How far a card must be dragged sideways before letting go counts as a swipe. */
const SWIPE_THRESHOLD_PX = 96;
const EXIT_MS = 200;

const textLinkClass =
    `inline-flex ${controlHeightClass} cursor-pointer items-center text-sm font-medium text-ink underline underline-offset-4 transition hover:text-taupe`;

type SentNotice = { id: string; name: string };

/** Fullscreen walk-through of the invites not yet sent: one card at a time, send it from an app, mark it sent. */
export function SendInvitesMode({
    rows,
    category,
    onClose,
    onMarkInvited,
    onClearInvited,
    onEditMessage,
    onEditInvite,
}: {
    rows: AdminInviteRow[];
    category: CategoryFilter;
    onClose: () => void;
    onMarkInvited: (row: AdminInviteRow) => Promise<void>;
    onClearInvited: (row: AdminInviteRow) => Promise<void>;
    /** Opens the existing message modal for this invite. */
    onEditMessage: (row: AdminInviteRow) => void;
    /** Opens the invite editor, to add a password. */
    onEditInvite: (row: AdminInviteRow) => void;
}) {
    const [state, dispatch] = useReducer(sendQueueReducer, undefined, () =>
        createSendQueue(buildSendQueue(rows, category)),
    );
    const [templates, setTemplates] = useState<InviteMessageTemplates | null>(null);
    const [rsvpDeadline, setRsvpDeadline] = useState<string | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [openedApps, setOpenedApps] = useState<Set<string>>(new Set());
    const [expanded, setExpanded] = useState(false);
    const [notice, setNotice] = useState<SentNotice | null>(null);
    const [error, setError] = useState<string | null>(null);
    const rowsRef = useRef(rows);
    const noticeTimer = useRef<number | null>(null);
    const markings = useRef(new Map<string, Promise<void>>());

    const content = useSiteContent().content;
    const ceremony = content?.ceremony ?? null;
    const dinnerEvent = content?.dinner ?? null;

    useEffect(() => {
        rowsRef.current = rows;
    }, [rows]);

    const loadData = useCallback(() => {
        setLoadError(null);
        Promise.all([getInviteMessageTemplates(), getRsvpSettings()]).then(
            ([nextTemplates, settings]) => {
                setTemplates(nextTemplates);
                setRsvpDeadline(settings.rsvpDeadline);
            },
            (failure: unknown) =>
                setLoadError(failure instanceof Error ? failure.message : "Unable to load the invite message."),
        );
    }, []);
    useEffect(() => {
        loadData();
    }, [loadData]);
    useEffect(
        () => () => {
            if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
        },
        [],
    );

    const rowsById = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);
    const currentRow = rowsById.get(currentId(state) ?? "") ?? null;
    const nextRow = rowsById.get(nextId(state) ?? "") ?? null;
    const done = isDone(state);

    // Site-wide problems, checked against every queued invite so a missing dinner detail shows up before the first card.
    const siteBlockers = useMemo(() => {
        if (!templates) return [];
        const guests = state.queue.flatMap((id) => rowsById.get(id)?.guests ?? []);
        return getSendBlockers({
            invite: { invitePassword: "placeholder", guests },
            rsvpDeadline,
            ceremony,
            dinnerEvent,
        });
    }, [ceremony, dinnerEvent, rowsById, rsvpDeadline, state.queue, templates]);

    // A card dealt with elsewhere (for example sent from the message window) or removed leaves the walk on its own.
    const [prevId, setPrevId] = useState<string | null>(null);
    const showingId = currentId(state);
    if (showingId !== prevId) {
        setPrevId(showingId);
        setExpanded(false);
    }
    useEffect(() => {
        if (showingId === null) return;
        const row = rowsById.get(showingId);
        if (!row) dispatch({ type: "skip" });
        else if (row.invitedAt && !markings.current.has(showingId)) dispatch({ type: "sent" });
    }, [rowsById, showingId]);

    const message = useMemo(() => {
        if (!templates || !currentRow) return null;
        const input: InviteMessageInput = {
            invite: currentRow,
            templates,
            rsvpDeadline,
            siteUrl: window.location.origin,
            ceremony,
            dinnerEvent,
        };
        return {
            segments: buildInviteSegments(input),
            texts: {
                whatsapp: buildInviteMessage(input, "whatsapp"),
                telegram: buildInviteMessage(input, "telegram"),
            },
            link: buildInviteLink(window.location.origin, currentRow.invitePassword),
        };
    }, [ceremony, currentRow, dinnerEvent, rsvpDeadline, templates]);

    const hasPassword = Boolean(currentRow?.invitePassword?.trim());
    const canSend = hasPassword && siteBlockers.length === 0 && message !== null;
    const appOpened = currentRow ? openedApps.has(currentRow.id) : false;

    const showNotice = (next: SentNotice) => {
        if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
        setNotice(next);
        noticeTimer.current = window.setTimeout(() => setNotice(null), REMOVE_UNDO_MS);
    };

    const markSent = () => {
        if (!currentRow || !canSend) return;
        const row = currentRow;
        setError(null);
        dispatch({ type: "sent" });
        showNotice({ id: row.id, name: getInviteName(row) });
        const saving = onMarkInvited(row);
        markings.current.set(row.id, saving);
        saving.then(
            () => undefined,
            () => {
                // The date was not saved, so the card comes back instead of the invite being lost from the queue.
                markings.current.delete(row.id);
                dispatch({ type: "undo", id: row.id });
                setNotice(null);
                setError(`Couldn't mark ${getInviteName(row)} as sent. Try again.`);
            },
        );
    };

    const skip = () => {
        if (!currentRow) return;
        setError(null);
        dispatch({ type: "skip" });
    };

    const undo = async () => {
        if (!notice) return;
        const { id } = notice;
        const row = rowsRef.current.find((item) => item.id === id);
        if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
        setNotice(null);
        dispatch({ type: "undo", id });
        if (!row) return;
        try {
            // Wait for the save to land first, so the clear is never overtaken by it.
            await markings.current.get(id);
            await onClearInvited(rowsRef.current.find((item) => item.id === id) ?? row);
        } catch {
            setError(`Couldn't clear ${getInviteName(row)}. Try again from the message window.`);
        } finally {
            markings.current.delete(id);
        }
    };

    const { position, total } = progress(state);
    const sentCount = state.sent.length;
    const skippedRows = state.skipped
        .map((id) => rowsById.get(id))
        .filter((row): row is AdminInviteRow => Boolean(row));
    const blocked = !done && siteBlockers.length > 0;
    const ready = templates !== null;

    return (
        <div
            role="dialog"
            aria-label="Send invites"
            className="fixed inset-0 z-45 flex flex-col bg-ivory pb-[env(safe-area-inset-bottom)]"
        >
            <header className="shrink-0 border-b border-taupe/15 bg-white">
                <div className="mx-auto flex max-w-lg items-center gap-3 px-4 py-2">
                    <h2 className="min-w-0 flex-1 font-display text-2xl text-ink">Send invites</h2>
                    {!done && ready && !blocked ? (
                        <p className="text-sm tabular-nums text-ink/80">{`${position} of ${total}`}</p>
                    ) : null}
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close send invites"
                        className={`inline-flex ${iconControlClass} shrink-0 cursor-pointer items-center justify-center rounded-xs border border-taupe/20 text-ink transition hover:border-ink hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
                    >
                        <X size={20} />
                    </button>
                </div>
                <div
                    role="progressbar"
                    aria-label="Send progress"
                    aria-valuemin={0}
                    aria-valuemax={total}
                    aria-valuenow={done ? total : position - 1}
                    className="h-0.5 bg-taupe/15"
                >
                    <div
                        className="h-full bg-ink transition-[width]"
                        style={{ width: `${total === 0 ? 100 : done ? 100 : ((position - 1) / total) * 100}%` }}
                    />
                </div>
            </header>

            <main className="mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col overflow-x-hidden overflow-y-auto px-4 py-4">
                {loadError ? (
                    <div role="alert" className="rounded-xs border border-rose/30 bg-rose/10 p-4">
                        <p className="text-base font-medium text-rose-text">Couldn&apos;t load the invite message.</p>
                        <p className="mt-1 text-sm text-ink/80">{loadError}</p>
                        <Button variant="secondary" className="mt-3" onClick={loadData}>
                            Try again
                        </Button>
                    </div>
                ) : !ready ? (
                    <p role="status" className="py-12 text-center text-sm text-taupe">
                        Loading invite message...
                    </p>
                ) : blocked ? (
                    <div role="alert" className="rounded-xs border border-rose/30 bg-rose/10 p-4">
                        <p className="text-base font-medium text-rose-text">Fix this before you send</p>
                        <ul className="mt-2 space-y-1">
                            {siteBlockers.map((blocker) => (
                                <li key={blocker.code} className="text-sm text-ink/80">
                                    {blocker.message}
                                </li>
                            ))}
                        </ul>
                        {siteBlockers.some((blocker) => blocker.code === "deadline") ? (
                            <Link
                                to={rsvpDeadlinePath}
                                className={`mt-1 inline-flex ${controlHeightClass} items-center text-sm font-medium text-rose-text underline underline-offset-4`}
                            >
                                Set deadline
                            </Link>
                        ) : null}
                        <div>
                            <Button variant="secondary" className="mt-3" onClick={onClose}>
                                Back to invites
                            </Button>
                        </div>
                    </div>
                ) : done ? (
                    <div className="py-8 text-center">
                        <h3 className="font-display text-3xl text-ink">
                            {total === 0 ? "Nobody left to invite" : "All done"}
                        </h3>
                        <p className="mt-2 text-base text-ink/80">{`${sentCount} sent · ${skippedRows.length} skipped`}</p>
                        {skippedRows.length > 0 ? (
                            <div className="mt-6 text-left">
                                <p className="text-sm font-medium text-ink/80">Skipped</p>
                                <ul className="mt-1 divide-y divide-taupe/10 border-y border-taupe/15">
                                    {skippedRows.map((row) => (
                                        <li key={row.id} className="py-3 text-base font-semibold text-ink">
                                            {getInviteName(row)}
                                        </li>
                                    ))}
                                </ul>
                                <Button
                                    variant="secondary"
                                    className="mt-4 w-full"
                                    onClick={() => dispatch({ type: "reviewSkipped" })}
                                >
                                    Go through skipped
                                </Button>
                            </div>
                        ) : null}
                        <Button className="mt-4 w-full" onClick={onClose}>
                            Back to invites
                        </Button>
                    </div>
                ) : currentRow && message ? (
                    <SwipeCard
                        key={currentRow.id}
                        canSwipeRight={canSend}
                        onSkip={skip}
                        onSent={markSent}
                        stampSent="Sent"
                        stampSkip="Skip"
                    >
                        <p className="text-sm text-ink/80">
                            {`${currentRow.category?.trim() || "No category"} · ${currentRow.guests.length} ${
                                currentRow.guests.length === 1 ? "guest" : "guests"
                            } · ${hasDinnerInvite(currentRow) ? "Dinner" : "Lunch"}`}
                        </p>
                        <h3 className="mt-1 font-display text-3xl font-medium text-ink">{getInviteName(currentRow)}</h3>

                        {hasPassword ? (
                            <>
                                <div className={expanded ? "mt-4" : "mt-4 [&_p]:line-clamp-3"}>
                                    <InviteMessagePreview segments={message.segments} />
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-5">
                                    <button
                                        type="button"
                                        className={textLinkClass}
                                        aria-expanded={expanded}
                                        onClick={() => setExpanded((value) => !value)}
                                    >
                                        {expanded ? "Hide full message" : "Show full message"}
                                    </button>
                                    <button
                                        type="button"
                                        className={textLinkClass}
                                        onClick={() => onEditMessage(currentRow)}
                                    >
                                        Edit message
                                    </button>
                                </div>
                                <div className="mt-3 grid grid-cols-2 gap-3">
                                    {inviteApps.map((app) => (
                                        <LinkButton
                                            key={app.id}
                                            variant="secondary"
                                            href={buildShareUrl(app.id, message.texts[app.id], message.link)}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="px-2"
                                            onClick={() => setOpenedApps((current) => new Set(current).add(currentRow.id))}
                                        >
                                            {app.label}
                                        </LinkButton>
                                    ))}
                                </div>
                            </>
                        ) : (
                            <div role="alert" className="mt-4 rounded-xs border border-rose/30 bg-rose/10 p-4">
                                <p className="text-base font-medium text-rose-text">No password yet</p>
                                <p className="mt-1 text-sm text-ink/80">
                                    Add a password to this invite before sending it. You can skip it for now.
                                </p>
                                <button
                                    type="button"
                                    className={`${textLinkClass} mt-1 text-rose-text`}
                                    onClick={() => onEditInvite(currentRow)}
                                >
                                    Edit invite
                                </button>
                                <div className="mt-2 grid grid-cols-2 gap-3">
                                    {inviteApps.map((app) => (
                                        <Button key={app.id} variant="secondary" className="px-2" disabled>
                                            {app.label}
                                        </Button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </SwipeCard>
                ) : null}

                {error ? (
                    <p role="alert" className="mt-3 text-sm font-medium text-rose-text">
                        {error}
                    </p>
                ) : null}

                {ready && !blocked && !done && currentRow ? (
                    <div className="mt-auto pt-6">
                        <div className="flex items-start justify-center gap-12">
                            <div className="flex flex-col items-center gap-1">
                                <Button
                                    variant="secondary"
                                    className="size-16 rounded-full!"
                                    aria-label="Skip"
                                    onClick={skip}
                                >
                                    <SkipForward size={24} />
                                </Button>
                                <span aria-hidden="true" className="text-sm text-ink/80">
                                    Skip
                                </span>
                            </div>
                            <div className="flex flex-col items-center gap-1">
                                <Button
                                    variant={appOpened ? "primary" : "secondary"}
                                    className={`size-16 rounded-full! ${
                                        appOpened ? "border-sage-text! bg-sage-text! hover:border-sage-deep! hover:bg-sage-deep!" : ""
                                    }`}
                                    aria-label="Sent"
                                    disabled={!canSend}
                                    onClick={markSent}
                                >
                                    <Check size={24} />
                                </Button>
                                <span aria-hidden="true" className="text-sm text-ink/80">
                                    Sent
                                </span>
                            </div>
                        </div>
                        <p className="mt-4 flex min-h-11 items-center justify-center gap-1 text-sm text-ink/80">
                            {nextRow ? (
                                <>
                                    <span>Next: </span>
                                    <strong className="font-semibold text-ink">{getInviteName(nextRow)}</strong>
                                    <ChevronRight size={16} aria-hidden="true" />
                                </>
                            ) : (
                                "Last one"
                            )}
                        </p>
                    </div>
                ) : null}
            </main>

            {notice ? (
                <div
                    role="status"
                    className="fixed inset-x-4 bottom-4 z-60 mx-auto max-w-lg overflow-hidden rounded-xs bg-ink text-white shadow-[0_8px_24px_rgba(51,43,39,0.25)]"
                >
                    <div className="flex items-center gap-3 pl-4">
                        <p className="min-w-0 flex-1 truncate py-3 text-base">{`Marked ${notice.name} sent`}</p>
                        <button
                            type="button"
                            onClick={() => void undo()}
                            className={`${controlHeightClass} shrink-0 cursor-pointer px-4 text-control font-medium uppercase tracking-[0.14em] text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white`}
                        >
                            Undo
                        </button>
                    </div>
                    <div
                        key={notice.id}
                        aria-hidden="true"
                        className="h-0.5 origin-left bg-white/70 motion-safe:animate-[undo-countdown_linear_forwards]"
                        style={{ animationDuration: `${REMOVE_UNDO_MS}ms` }}
                    />
                </div>
            ) : null}
        </div>
    );
}

/** A card that follows the finger. Letting go past the threshold swipes it away: right is Sent, left is Skip. */
function SwipeCard({
    children,
    canSwipeRight,
    onSkip,
    onSent,
    stampSent,
    stampSkip,
}: {
    children: ReactNode;
    canSwipeRight: boolean;
    onSkip: () => void;
    onSent: () => void;
    stampSent: string;
    stampSkip: string;
}) {
    const [dx, setDx] = useState(0);
    const [dragging, setDragging] = useState(false);
    const [leaving, setLeaving] = useState<-1 | 1 | null>(null);
    const startX = useRef(0);
    const startY = useRef(0);
    const axis = useRef<"x" | "y" | null>(null);
    const reduced = prefersReducedMotion();

    const finish = (direction: -1 | 1) => {
        if (reduced) {
            setDx(0);
            (direction === 1 ? onSent : onSkip)();
            return;
        }
        setLeaving(direction);
        setDx(direction * window.innerWidth);
        window.setTimeout(direction === 1 ? onSent : onSkip, EXIT_MS);
    };

    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (leaving !== null || (event.target as HTMLElement).closest("a, button, input, textarea")) return;
        startX.current = event.clientX;
        startY.current = event.clientY;
        axis.current = null;
        setDragging(true);
        event.currentTarget.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (!dragging) return;
        const moveX = event.clientX - startX.current;
        const moveY = event.clientY - startY.current;
        if (axis.current === null && Math.max(Math.abs(moveX), Math.abs(moveY)) > 8) {
            axis.current = Math.abs(moveX) > Math.abs(moveY) ? "x" : "y";
        }
        if (axis.current === "x") setDx(moveX);
    };
    const onPointerUp = () => {
        if (!dragging) return;
        setDragging(false);
        if (axis.current === "x" && dx >= SWIPE_THRESHOLD_PX && canSwipeRight) finish(1);
        else if (axis.current === "x" && dx <= -SWIPE_THRESHOLD_PX) finish(-1);
        else setDx(0);
    };

    const strength = Math.min(Math.abs(dx) / SWIPE_THRESHOLD_PX, 1);
    const stampSide = dx > 0 && canSwipeRight ? "sent" : dx < 0 ? "skip" : null;

    return (
        <div
            data-testid="send-card"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{
                transform: `translateX(${dx}px) rotate(${reduced ? 0 : dx / 20}deg)`,
                transition: dragging ? "none" : reduced ? "none" : `transform ${EXIT_MS}ms ease-out`,
                touchAction: "pan-y",
            }}
            className="relative select-none rounded-xs border border-taupe/20 bg-white p-4 shadow-xs before:pointer-events-none before:absolute before:inset-1 before:border before:border-taupe/10"
        >
            {stampSide ? (
                <span
                    aria-hidden="true"
                    style={{ opacity: strength }}
                    className={`pointer-events-none absolute top-4 z-10 rounded-xs border-2 px-3 py-1 font-display text-2xl font-semibold uppercase tracking-[0.14em] ${
                        stampSide === "sent"
                            ? "left-4 -rotate-12 border-sage-text text-sage-text"
                            : "right-4 rotate-12 border-rose-text text-rose-text"
                    }`}
                >
                    {stampSide === "sent" ? stampSent : stampSkip}
                </span>
            ) : null}
            {children}
        </div>
    );
}
