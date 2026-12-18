import { useEffect, useState } from "react";
import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { applyNotionSync, previewNotionSync } from "../../../lib/rsvpRepository";
import type {
    NotionConflictSide,
    NotionRemovalChoice,
    NotionSyncApplied,
    NotionSyncConflict,
    NotionSyncPreview,
    NotionSyncRemoval,
} from "../../../types/notionSync";
import { TableTag } from "./inviteEditorParts";
import { tableHeadTextClass } from "./tableStyles";
import { controlHeightClass } from "../controlStyles";

type ChangeItem = { key: string; title: string; detail: string; flagged: boolean };

function RsvpBadge() {
    return (
        <TableTag tone="rose" className="ml-2">
            Has RSVP
        </TableTag>
    );
}

function ChangeList({ heading, items }: { heading: string; items: ChangeItem[] }) {
    if (!items.length) return null;
    return (
        <div>
            <h3 className="font-display text-xl text-ink">
                {heading} <span className="text-ink/60">({items.length})</span>
            </h3>
            <ul className="mt-2 divide-y divide-taupe/15 border-y border-taupe/15">
                {items.map((item) => (
                    <li key={item.key} className={`py-2 text-sm ${item.flagged ? "text-rose-text" : "text-ink"}`}>
                        <span className="font-medium">{item.title}</span>
                        {item.flagged ? <RsvpBadge /> : null}
                        {item.detail ? (
                            <span className={`block ${item.flagged ? "text-rose-text" : "text-ink/70"}`}>
                                {item.detail}
                            </span>
                        ) : null}
                    </li>
                ))}
            </ul>
        </div>
    );
}

function formatEditTime(value: string | null) {
    if (!value) return "unknown time";
    return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

const sideLabels: Record<NotionConflictSide, string> = { notion: "Keep Notion", website: "Keep website" };

function ConflictList({
    conflicts,
    choices,
    onChoose,
    disabled,
    websiteOwned,
}: {
    /** After the cutover the website owns the guest list, so Notion edits to its fields are reviewed here. */
    websiteOwned: boolean;
    conflicts: NotionSyncConflict[];
    choices: Record<string, NotionConflictSide>;
    onChoose: (guestId: string, side: NotionConflictSide) => void;
    disabled: boolean;
}) {
    if (!conflicts.length) return null;
    return (
        <div>
            <h3 className="font-display text-xl text-ink">
                {websiteOwned ? "Changed in Notion" : "Edited on both sides"}{" "}
                <span className="text-ink/60">({conflicts.length})</span>
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-ink/70">
                {websiteOwned
                    ? "The website owns names, invites, category, order and +1 / kid slots. These were edited in Notion since the last sync. Notion is selected when only Notion changed, and the newer edit when both sides did. Keep website writes the website value back to Notion."
                    : "These guests changed in Notion and on the website since the last sync. The newer edit is selected."}
            </p>
            <ul className="mt-2 divide-y divide-taupe/15 border-y border-taupe/15">
                {conflicts.map((conflict) => (
                    <li key={conflict.guestId} className="space-y-2 py-3 text-sm text-ink">
                        <p>
                            <span className="font-medium">{conflict.name}</span>
                            <span className="text-ink/70"> · {conflict.groupName}</span>
                        </p>
                        <table className="w-full text-left text-table">
                            <thead className={tableHeadTextClass}>
                                <tr>
                                    <th scope="col" className="py-1 pr-4 font-medium">
                                        <span className="sr-only">Field</span>
                                    </th>
                                    <th scope="col" className="py-1 pr-4 font-medium">
                                        Notion
                                    </th>
                                    <th scope="col" className="py-1 font-medium">
                                        Website
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {conflict.fields.map((entry) => (
                                    <tr key={entry.field}>
                                        <th scope="row" className="py-1 pr-4 font-normal text-ink/80">
                                            {entry.label}
                                        </th>
                                        <td className="py-1 pr-4">{entry.notion}</td>
                                        <td className="py-1">{entry.website}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {conflict.blocked ? (
                            <p role="note" className="rounded-xs border border-rose/20 bg-rose/10 px-3 py-2 text-sm text-rose-text">
                                {conflict.blocked}
                            </p>
                        ) : null}
                        <div className="flex flex-wrap gap-2" role="group" aria-label={`Which edit to keep for ${conflict.name}`}>
                            {(["notion", "website"] as const).map((side) => {
                                const selected = choices[conflict.guestId] === side;
                                const editedAt = side === "notion" ? conflict.notionEditedAt : conflict.websiteEditedAt;
                                return (
                                    <button
                                        key={side}
                                        type="button"
                                        aria-pressed={selected}
                                        disabled={disabled || (side === "notion" && Boolean(conflict.blocked))}
                                        onClick={() => onChoose(conflict.guestId, side)}
                                        className={`${controlHeightClass} rounded-xs border px-3 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60 ${
                                            selected
                                                ? "border-ink bg-ink text-ivory"
                                                : "border-taupe/20 bg-white text-ink hover:border-taupe/40"
                                        }`}
                                    >
                                        <span className="block font-medium">{sideLabels[side]}</span>
                                        <span className={`block text-xs ${selected ? "text-ivory/80" : "text-ink/60"}`}>
                                            Edited {formatEditTime(editedAt)}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}

const removalLabels: Record<NotionRemovalChoice, string> = {
    remove: "Remove on website",
    restore: "Restore in Notion",
};

function RemovalList({
    removals,
    choices,
    onChoose,
    disabled,
}: {
    removals: NotionSyncRemoval[];
    choices: Record<string, NotionRemovalChoice>;
    onChoose: (groupId: string, choice: NotionRemovalChoice) => void;
    disabled: boolean;
}) {
    if (!removals.length) return null;
    return (
        <div>
            <h3 className="font-display text-xl text-ink">
                Removed in Notion <span className="text-ink/60">({removals.length})</span>
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-ink/70">
                These invites have no Notion page any more. Nothing is removed unless you choose it. Leave one
                unchosen to decide later.
            </p>
            <ul className="mt-2 divide-y divide-taupe/15 border-y border-taupe/15">
                {removals.map((removal) => (
                    <li key={removal.groupId} className="space-y-2 py-3 text-sm text-ink">
                        <p>
                            <span className="font-medium">{removal.groupName}</span>
                            {removal.hasRsvp ? <RsvpBadge /> : null}
                            <span className="block text-ink/70">
                                {removal.guestCount === 1 ? "1 person" : `${removal.guestCount} people`} on this invite
                            </span>
                        </p>
                        <div className="flex flex-wrap gap-2" role="group" aria-label={`What to do with ${removal.groupName}`}>
                            {(["remove", "restore"] as const).map((choice) => {
                                const selected = choices[removal.groupId] === choice;
                                return (
                                    <button
                                        key={choice}
                                        type="button"
                                        aria-pressed={selected}
                                        disabled={disabled}
                                        onClick={() => onChoose(removal.groupId, choice)}
                                        className={`${controlHeightClass} rounded-xs border px-3 text-left text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60 ${
                                            selected
                                                ? "border-ink bg-ink text-ivory"
                                                : "border-taupe/20 bg-white text-ink hover:border-taupe/40"
                                        }`}
                                    >
                                        {removalLabels[choice]}
                                    </button>
                                );
                            })}
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function describeApplied(applied: NotionSyncApplied) {
    const parts = [
        [applied.groupsCreated, "invites created"],
        [applied.groupsUpdated, "invites updated"],
        [applied.groupsDeleted, "invites removed"],
        [applied.guestsAdded, "guests added"],
        [applied.guestsUpdated, "guests updated"],
        [applied.guestsRemoved, "guests removed"],
        [applied.rsvpsRecorded, "RSVPs recorded from Notion"],
        [applied.rsvpsCleared, "Notion RSVPs cleared"],
        [applied.invitesMarkedSent, "invites marked sent"],
        [applied.conflictsResolved, "conflicts resolved"],
        [applied.writebacksRetried, "RSVPs written to Notion"],
        [applied.pagesRestored ?? 0, "Notion pages restored"],
    ] as const;
    const summary = parts.filter(([value]) => value > 0).map(([value, label]) => `${value} ${label}`);
    const result = summary.length ? `Synced: ${summary.join(", ")}.` : "Synced. Nothing needed to change.";
    const notes = [
        applied.writebacksFailed
            ? `${applied.writebacksFailed} RSVP update(s) could not reach Notion and will retry on the next sync.`
            : "",
        applied.restoresFailed
            ? `${applied.restoresFailed} Notion page(s) could not be restored. They stay under Removed in Notion.`
            : "",
    ].filter(Boolean);
    return [result, ...notes].join(" ");
}

export function NotionSyncModal({
    open,
    onClose,
    onApplied,
}: {
    open: boolean;
    onClose: () => void;
    onApplied: () => void;
}) {
    const [preview, setPreview] = useState<NotionSyncPreview | null>(null);
    const [loading, setLoading] = useState(false);
    const [applying, setApplying] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [applied, setApplied] = useState<NotionSyncApplied | null>(null);
    const [confirmed, setConfirmed] = useState(false);
    const [choices, setChoices] = useState<Record<string, NotionConflictSide>>({});
    const [removalChoices, setRemovalChoices] = useState<Record<string, NotionRemovalChoice>>({});

    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        setPreview(null);
        setApplied(null);
        setError(null);
        setConfirmed(false);
        setChoices({});
        setRemovalChoices({});
        setLoading(true);
        previewNotionSync()
            .then((result) => {
                if (cancelled) return;
                setPreview(result);
                setChoices(
                    Object.fromEntries(
                        (result.conflicts ?? []).map((conflict) => [
                            conflict.guestId,
                            conflict.blocked ? "website" : conflict.preferred,
                        ]),
                    ),
                );
            })
            .catch((cause: unknown) => {
                if (!cancelled) setError(cause instanceof Error ? cause.message : "Unable to read Notion.");
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [open]);

    const removals = preview?.notionRemovals ?? [];
    // Removing an invite that has an RSVP needs the same confirmation as any other flagged change.
    const removedWithRsvp = removals.filter(
        (removal) => removal.hasRsvp && removalChoices[removal.groupId] === "remove",
    ).length;

    const apply = async () => {
        if (!preview) return;
        setApplying(true);
        setError(null);
        try {
            setApplied(await applyNotionSync(preview.flaggedCount + removedWithRsvp, choices, removalChoices));
            onApplied();
        } catch (cause) {
            const message = cause instanceof Error ? cause.message : "Notion sync failed.";
            // The server adds the re-run hint to errors mid-apply. A timeout or crash has no JSON
            // body (the message carries the HTTP status), so the apply may have stopped partway.
            setError(
                /\(HTTP \d+\)/.test(message)
                    ? `${message} Some changes may already be saved; run the sync again to finish.`
                    : message,
            );
        } finally {
            setApplying(false);
        }
    };

    const groupItems: ChangeItem[] = preview
        ? [
              ...preview.groupCreates.map((group) => ({
                  key: `create-${group.ref}`,
                  title: group.groupName,
                  detail: "New invite (password generated)",
                  flagged: false,
              })),
              ...preview.groupUpdates.map((group) => ({
                  key: `update-${group.id}`,
                  title: group.groupName,
                  detail: group.changes.join(", "),
                  flagged: false,
              })),
          ]
        : [];
    const guestItems: ChangeItem[] = preview
        ? [
              ...preview.guestInserts.map((guest, index) => ({
                  key: `insert-${index}`,
                  title: guest.name,
                  detail: `Added to ${guest.groupName}`,
                  flagged: false,
              })),
              ...preview.guestUpdates.map((guest) => ({
                  key: `guest-${guest.id}`,
                  title: guest.fields.name,
                  detail: `${guest.groupName}: ${guest.changes.join(", ")}`,
                  flagged: guest.flagged,
              })),
          ]
        : [];
    const removalItems: ChangeItem[] = preview
        ? [
              ...preview.groupDeletes.map((group) => ({
                  key: `delete-group-${group.id}`,
                  title: group.groupName,
                  detail: `Invite not in Notion. Removes ${group.guestCount} guest(s)`,
                  flagged: group.flagged,
              })),
              ...preview.guestDeletes.map((guest) => ({
                  key: `delete-guest-${guest.id}`,
                  title: guest.name,
                  detail: `Removed from ${guest.groupName}`,
                  flagged: guest.flagged,
              })),
          ]
        : [];
    const rsvpItems: ChangeItem[] = preview
        ? [
              ...preview.rsvpCreates.map((rsvp) => ({
                  key: `rsvp-create-${rsvp.groupRef}`,
                  title: rsvp.groupName,
                  detail: "All guests replied in Notion. Recorded as RSVPed",
                  flagged: false,
              })),
              ...preview.rsvpDeletes.map((rsvp) => ({
                  key: `rsvp-delete-${rsvp.groupId}`,
                  title: rsvp.groupName,
                  detail: "Notion reply withdrawn. RSVP cleared",
                  flagged: false,
              })),
              ...preview.invitedUpdates.map((group) => ({
                  key: `invited-${group.groupRef}`,
                  title: group.groupName,
                  detail: "Marked sent in Notion. Shown as invited",
                  flagged: false,
              })),
          ]
        : [];
    const conflicts = preview?.conflicts ?? [];
    const hasChanges =
        groupItems.length + guestItems.length + removalItems.length + rsvpItems.length + conflicts.length + removals.length > 0 ||
        Boolean(preview?.pendingWritebacks) ||
        Boolean(preview?.sortWritebacks?.length);
    const flaggedTotal = (preview?.flaggedCount ?? 0) + removedWithRsvp;
    const needsConfirm = flaggedTotal > 0;
    const busy = loading || applying;

    return (
        <FadeModal open={open} title="Review Notion edits" onClose={onClose} closeDisabled={applying}>
            <div className="space-y-6">
                {loading ? <p className="text-base text-ink/80">Reading the Notion Guest List...</p> : null}

                {error ? (
                    <p role="alert" className="rounded-xs border border-rose/20 bg-rose/10 px-4 py-3 text-sm text-rose-text">
                        {error}
                    </p>
                ) : null}

                {applied ? <p className="text-base leading-relaxed text-ink">{describeApplied(applied)}</p> : null}

                {preview && !applied ? (
                    <>
                        <p className="text-base leading-relaxed text-ink/80">
                            Read {preview.stats.notionRows} Notion rows.
                            {preview.cutover ? " Only Notion-owned columns are pulled in; website-owned fields change only if you choose Notion below." : ""}
                            {preview.stats.notInvited
                                ? ` ${preview.stats.notInvited} with neither Church nor Dinner ticked were skipped.`
                                : ""}
                            {preview.pendingWritebacks
                                ? ` ${preview.pendingWritebacks} RSVP update(s) are waiting to be written to Notion and will retry on sync.`
                                : ""}
                            {preview.sortWritebacks?.length
                                ? ` ${preview.sortWritebacks.length} invite(s) have a different order in Notion; the website's order is written back.`
                                : ""}
                        </p>

                        {preview.uncategorisedCount ? (
                            <p className="text-base leading-relaxed text-ink/80">
                                {preview.uncategorisedCount === 1
                                    ? "1 invite has no category yet."
                                    : `${preview.uncategorisedCount} invites have no category yet.`}{" "}
                                You can set it on the website after syncing.
                            </p>
                        ) : null}

                        {preview.warnings.length ? (
                            <ul className="space-y-1 rounded-xs border border-taupe/20 bg-cream px-4 py-3 text-sm text-ink">
                                {preview.warnings.map((warning) => (
                                    <li key={warning}>{warning}</li>
                                ))}
                            </ul>
                        ) : null}

                        {hasChanges ? (
                            <div className="max-h-96 space-y-6 overflow-y-auto pr-1">
                                <ConflictList
                                    conflicts={conflicts}
                                    websiteOwned={Boolean(preview.cutover)}
                                    choices={choices}
                                    onChoose={(guestId, side) =>
                                        setChoices((current) => ({ ...current, [guestId]: side }))
                                    }
                                    disabled={busy}
                                />
                                <RemovalList
                                    removals={removals}
                                    choices={removalChoices}
                                    onChoose={(groupId, choice) =>
                                        setRemovalChoices((current) => ({ ...current, [groupId]: choice }))
                                    }
                                    disabled={busy}
                                />
                                <ChangeList heading="Invites" items={groupItems} />
                                <ChangeList heading="Guests" items={guestItems} />
                                <ChangeList heading="RSVPs" items={rsvpItems} />
                                <ChangeList heading="Removals" items={removalItems} />
                            </div>
                        ) : (
                            <p className="text-base text-ink">Everything already matches Notion.</p>
                        )}

                        {needsConfirm ? (
                            <label className="flex cursor-pointer items-start gap-3 text-sm text-rose-text">
                                <input
                                    type="checkbox"
                                    className="mt-1 size-4 accent-rose"
                                    checked={confirmed}
                                    onChange={(event) => setConfirmed(event.target.checked)}
                                />
                                <span>
                                    I understand {flaggedTotal} change(s) remove or move guests whose
                                    invite already has an RSVP.
                                </span>
                            </label>
                        ) : null}
                    </>
                ) : null}

                <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" onClick={onClose} disabled={applying}>
                        {applied ? "Done" : "Cancel"}
                    </Button>
                    {preview && !applied && hasChanges ? (
                        <Button onClick={() => void apply()} disabled={busy || (needsConfirm && !confirmed)}>
                            {applying ? "Syncing..." : "Apply sync"}
                        </Button>
                    ) : null}
                </div>
            </div>
        </FadeModal>
    );
}
