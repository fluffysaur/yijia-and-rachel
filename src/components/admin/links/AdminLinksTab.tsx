import { useEffect, useState, type ReactNode } from "react";
import { decideGeneralRequests } from "../../../lib/generalInvites";
import { listCategories } from "../../../lib/inviteList";
import { buildWhatsAppChatUrl, copyInviteText } from "../../../lib/inviteSend";
import {
    decisionMessage,
    duplicateLines,
    forwardMessage,
    linkStatus,
    linkSummary,
    partyLine,
    requestLines,
    seatsLeftLines,
    type LinkRow,
    type LinkStatus,
    type OverviewDuplicate,
    type OverviewLink,
    type OverviewRequest,
} from "../../../lib/linksTab";
import type { GeneralRequestDecision } from "../../../types/generalInvite";
import { Button } from "../../Button";
import { LinkEditSheet } from "./LinkEditSheet";
import { DuplicateSheet, SummarySheet } from "./LinkShareSheets";
import { LinksToast } from "./LinksToast";
import type { GeneralLinks } from "./useGeneralLinks";

const boxClass = "rounded-xs border border-taupe/15 bg-white/95 shadow-xs";
const headingClass = "font-display text-2xl font-semibold text-olive";
const subClass = "text-table wrap-anywhere text-ink/70";

type Sheet =
    | { kind: "edit"; linkId: string | null }
    | { kind: "summary"; linkId: string }
    | { kind: "duplicate"; pair: OverviewDuplicate };

function StatusTag({ status }: { status: LinkStatus }) {
    const dot = {
        open: "rounded-full bg-olive-mid",
        full: "rounded-full border-2 border-apricot",
        closed: "bg-taupe",
    }[status.kind];
    return (
        <span className="inline-flex shrink-0 items-center gap-2 text-table whitespace-nowrap text-ink">
            <span aria-hidden="true" className={`size-2 ${dot}`} />
            {status.label}
        </span>
    );
}

function Seats({ label, seats }: { label: string; seats: OverviewLink["church"] }) {
    const { confirmed, limit } = seats;
    const full = limit !== null && confirmed >= limit;
    return (
        <div className="mt-3">
            <p className="flex justify-between gap-2 text-table text-ink">
                <span>{label}</span>
                <span className="tabular-nums">
                    {limit === null ? `${confirmed} coming, no limit` : `${confirmed} of ${limit} seats`}
                </span>
            </p>
            {limit !== null ? (
                <div aria-hidden="true" className="mt-1 h-1 bg-olive/15">
                    <div
                        className={`h-1 ${full ? "bg-apricot" : "bg-olive"}`}
                        style={{ width: `${limit ? Math.min(100, (confirmed / limit) * 100) : 100}%` }}
                    />
                </div>
            ) : null}
        </div>
    );
}

function Alert({ children }: { children: ReactNode }) {
    return (
        <div role="alert" className="mb-4 rounded-xs border border-plum/30 bg-bloom-blush px-4 py-3 text-base text-plum">
            {children}
        </div>
    );
}

/** The admin Links tab: requests and possible duplicates waiting for the couple, then every general link. */
export function AdminLinksTab({
    links,
    rows,
    loading,
    rowsLoaded,
    removalPending,
    onRemoveInvite,
}: {
    links: GeneralLinks;
    /** The page's invites, without those pending removal. */
    rows: LinkRow[];
    /** True until the page's invites have loaded. */
    loading: boolean;
    /** False when the page's invites never loaded: requests can't be shown without them. */
    rowsLoaded: boolean;
    /** True while the page's "Removed …" bar is up, so the toast sits above it. */
    removalPending: boolean;
    /** Removes an invite after the page's Undo window; `label` is what the bar says was removed. */
    onRemoveInvite: (row: LinkRow, label: string) => void;
}) {
    const [sheet, setSheet] = useState<Sheet | null>(null);
    const { overview, waiting, busy, rsvpDeadline } = links;
    const rowById = new Map(rows.map((row) => [row.id, row]));
    const closeSheet = () => setSheet(null);

    // A toast or error from this visit doesn't come back with the tab.
    const { setToast, setError } = links;
    useEffect(
        () => () => {
            setToast(null);
            setError(null);
        },
        [setToast, setError],
    );

    const answer = async (request: OverviewRequest, row: LinkRow, decision: "approve" | "decline") => {
        const decide = (next: GeneralRequestDecision) => () =>
            decideGeneralRequests(
                request.inviteGroupId,
                request.items.map(({ guestId, event }) => ({ guestId, event, decision: next })),
            );
        const failure = await links.run(decide(decision));
        if (failure === undefined) return;
        if (failure) {
            links.setError(failure);
            return;
        }
        const approved = decision === "approve";
        links.setToast({
            message: approved ? "Approved" : "Declined",
            ...(request.mobile
                ? {
                      whatsapp: {
                          name: request.name,
                          url: buildWhatsAppChatUrl(request.mobile, decisionMessage(request, row, approved)),
                      },
                  }
                : {}),
            onUndo: () =>
                void links.run(decide("undo")).then((undoFailure) => {
                    if (undoFailure) links.setError(undoFailure);
                }),
        });
    };

    const copyMessage = (link: OverviewLink) => {
        links.setError(null);
        copyInviteText(forwardMessage(link, window.location.origin, rsvpDeadline)).then(
            () => links.setToast({ message: "Message copied, ready to forward" }),
            () => links.setError("Couldn’t copy the message. Allow clipboard access and try again."),
        );
    };

    if (!overview || loading || !rowsLoaded) {
        if (!loading && (links.loadFailed || !rowsLoaded)) {
            return (
                <div className="mt-8 max-w-lg">
                    <Alert>
                        {links.notReady ?? "We couldn’t load the general links. Check your connection and try again."}
                    </Alert>
                    <Button className="w-full" onClick={links.retry}>
                        Try again
                    </Button>
                </div>
            );
        }
        return (
            <div className={`mt-8 max-w-lg space-y-4 p-4 ${boxClass}`} role="status" aria-label="Loading links">
                {Array.from({ length: 6 }).map((_, index) => (
                    <div key={index} className="h-4 animate-pulse rounded-xs bg-taupe/15" />
                ))}
            </div>
        );
    }

    const newLinkButton = (
        <Button className="px-4! whitespace-nowrap" onClick={() => setSheet({ kind: "edit", linkId: null })}>
            New link
        </Button>
    );
    const linkById = new Map(overview.links.map((link) => [link.id, link]));
    const editing = sheet?.kind === "edit" ? (sheet.linkId ? linkById.get(sheet.linkId) : null) : undefined;
    const summarised = sheet?.kind === "summary" ? linkById.get(sheet.linkId) : undefined;
    const pair = sheet?.kind === "duplicate" ? sheet.pair : undefined;
    const pairReply = pair ? rowById.get(pair.inviteGroupId) : undefined;
    const pairOther = pair ? rowById.get(pair.otherInviteGroupId) : undefined;

    return (
        <div className="mt-8 pb-16">
            {links.error ? <Alert>{links.error}</Alert> : null}
            {links.loadFailed ? (
                <Alert>
                    <p>{links.notReady ?? "We couldn’t refresh this page, so it may be out of date."}</p>
                    <Button variant="secondary" className="mt-2" onClick={links.retry}>
                        Try again
                    </Button>
                </Alert>
            ) : null}

            {!overview.links.length ? (
                <div className={`max-w-lg p-4 ${boxClass}`}>
                    <h2 className="text-base font-semibold text-ink">No general links yet</h2>
                    <p className="mt-3 text-base leading-relaxed text-ink/80">
                        Make one link for a group, such as a parent’s friends. They fill in their own names, guests and
                        children.
                    </p>
                    <Button className="mt-3 w-full" onClick={() => setSheet({ kind: "edit", linkId: null })}>
                        New link
                    </Button>
                </div>
            ) : (
                <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
                    <section aria-label="Waiting for you" className={`min-w-0 ${boxClass}`}>
                        {waiting.count ? (
                            <>
                                <h2 className={`p-4 ${headingClass}`}>Waiting for you</h2>
                                <ul>
                                    {waiting.requests.map((request) => {
                                        const row = rowById.get(request.inviteGroupId);
                                        const link = linkById.get(request.generalInviteId);
                                        if (!row) return null;
                                        return (
                                            <li key={request.inviteGroupId} className="border-t border-taupe/15 p-4">
                                                <h3 className="text-base font-semibold wrap-anywhere text-ink">
                                                    {request.name}
                                                </h3>
                                                {requestLines(request, row).map((line) => (
                                                    <p key={line} className="text-base wrap-anywhere text-apricot">
                                                        {line}
                                                    </p>
                                                ))}
                                                <p className={subClass}>{partyLine(request, row)}</p>
                                                {request.note ? <p className={subClass}>“{request.note}”</p> : null}
                                                {link
                                                    ? seatsLeftLines(request, link).map((line) => (
                                                          <p key={line} className={subClass}>
                                                              {line}
                                                          </p>
                                                      ))
                                                    : null}
                                                <p className={subClass}>{link?.name}</p>
                                                <div className="mt-3 grid grid-cols-2 gap-2">
                                                    <Button
                                                        className="px-4! whitespace-nowrap"
                                                        disabled={busy}
                                                        aria-label={`Approve ${request.name}`}
                                                        onClick={() => void answer(request, row, "approve")}
                                                    >
                                                        Approve
                                                    </Button>
                                                    <Button
                                                        variant="secondary"
                                                        className="px-4! whitespace-nowrap"
                                                        disabled={busy}
                                                        aria-label={`Decline ${request.name}`}
                                                        onClick={() => void answer(request, row, "decline")}
                                                    >
                                                        Decline
                                                    </Button>
                                                </div>
                                            </li>
                                        );
                                    })}
                                    {waiting.duplicates.map((duplicate) => {
                                        const reply = rowById.get(duplicate.inviteGroupId);
                                        const other = rowById.get(duplicate.otherInviteGroupId);
                                        if (!reply || !other) return null;
                                        const { what, party } = duplicateLines(duplicate, reply, other, overview.links);
                                        return (
                                            <li
                                                key={`${duplicate.inviteGroupId}:${duplicate.otherInviteGroupId}`}
                                                className="border-t border-taupe/15 p-4"
                                            >
                                                <h3 className="text-base font-semibold wrap-anywhere text-ink">
                                                    {reply.groupName}
                                                </h3>
                                                <p className="text-base wrap-anywhere text-apricot">{what}</p>
                                                <p className={subClass}>{party}</p>
                                                <p className={subClass}>{linkById.get(reply.generalInviteId ?? "")?.name}</p>
                                                <Button
                                                    variant="secondary"
                                                    className="mt-3 w-full"
                                                    aria-label={`Compare ${reply.groupName}`}
                                                    onClick={() => setSheet({ kind: "duplicate", pair: duplicate })}
                                                >
                                                    Compare
                                                </Button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </>
                        ) : (
                            <p className="p-4 text-base text-ink">Nothing is waiting for you.</p>
                        )}
                    </section>

                    <section aria-label="General links" className={`min-w-0 ${boxClass}`}>
                        <div className="flex items-center justify-between gap-2 p-4">
                            <h2 className={headingClass}>General links</h2>
                            {newLinkButton}
                        </div>
                        <ul>
                            {overview.links.map((link) => (
                                <li key={link.id} className="border-t border-taupe/15 p-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <h3 className="min-w-0 text-base font-semibold wrap-anywhere text-ink">{link.name}</h3>
                                        <StatusTag status={linkStatus(link, rsvpDeadline)} />
                                    </div>
                                    <p className={subClass}>
                                        {link.replies} {link.replies === 1 ? "reply" : "replies"}
                                    </p>
                                    <Seats label="Lunch" seats={link.church} />
                                    {link.dinner ? <Seats label="Dinner" seats={link.dinner} /> : null}
                                    <div className="mt-3 flex gap-2">
                                        <Button
                                            variant="secondary"
                                            className="flex-1 px-2! whitespace-nowrap"
                                            aria-label={`Copy message for ${link.name}`}
                                            onClick={() => copyMessage(link)}
                                        >
                                            Copy message
                                        </Button>
                                        <Button
                                            variant="secondary"
                                            className="px-4! whitespace-nowrap"
                                            aria-label={`Edit ${link.name}`}
                                            onClick={() => setSheet({ kind: "edit", linkId: link.id })}
                                        >
                                            Edit
                                        </Button>
                                    </div>
                                    <Button
                                        variant="ghost"
                                        className="mt-1 px-1! underline underline-offset-4"
                                        aria-label={`Summary to share for ${link.name}`}
                                        onClick={() => setSheet({ kind: "summary", linkId: link.id })}
                                    >
                                        Summary to share
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    </section>
                </div>
            )}

            {editing !== undefined ? (
                <LinkEditSheet link={editing} categories={listCategories(rows)} links={links} onClose={closeSheet} />
            ) : null}
            {summarised ? (
                <SummarySheet
                    text={linkSummary(summarised, rows)}
                    onCopied={() => {
                        closeSheet();
                        links.setToast({ message: "Summary copied" });
                    }}
                    onClose={closeSheet}
                />
            ) : null}
            {pair && pairReply && pairOther ? (
                <DuplicateSheet
                    reply={pairReply}
                    other={pairOther}
                    pair={pair}
                    links={overview.links}
                    onRemove={(row) => {
                        closeSheet();
                        links.setToast(null);
                        onRemoveInvite(row, row.generalInviteId ? "the general reply" : "the personal invite");
                    }}
                    onKeepBoth={() => {
                        closeSheet();
                        links.keepBoth(pair);
                    }}
                    onClose={closeSheet}
                />
            ) : null}
            <LinksToast toast={links.toast} raised={removalPending} onDismiss={() => links.setToast(null)} />
        </div>
    );
}
