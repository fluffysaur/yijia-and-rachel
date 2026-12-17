import { ChevronDown, ChevronRight } from "lucide-react";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Button } from "../../Button";
import { getGuestDisplayName, getInviteName, type InviteGuest } from "../../../types/rsvp";
import { groupByCategory, orderInvites, positionFor, stepTarget } from "../../../lib/inviteList";
import { useInviteDrag } from "../useInviteDrag";
import type { AdminInviteRow } from "../types";
import { getInviteStatus } from "../../../lib/inviteStatus";
import { slotHasReply } from "../../../lib/inviteList";
import {
    DragHandle,
    InlineAddInvite,
    InvitedCheckbox,
    NotInvitedTag,
    NotionChangedTag,
    RemoveSlotButton,
    RemoveSlotConfirm,
    SlotTag,
} from "./inviteEditorParts";

type AddSpot = { category: string | null; beforeId: string | null } | null;

const headClass = "bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe";

function firstTable(row: AdminInviteRow) {
    return row.guests.find((guest) => guest.tableName)?.tableName ?? null;
}

/** Desktop master table: drag handles, "+ Add invite here" between rows, rows that expand into people. */
export function InviteEditorTable({
    pageRows,
    allRows,
    canEdit,
    loading,
    renderActions,
    onInviteMessage,
    onRetryNotion,
    onMoveInvite,
    onAddInvite,
    onToggleGuestInvited,
    onRemoveGuest,
    emptyState,
}: {
    pageRows: AdminInviteRow[];
    allRows: AdminInviteRow[];
    canEdit: boolean;
    loading: boolean;
    renderActions: (row: AdminInviteRow) => ReactNode;
    onInviteMessage?: (row: AdminInviteRow) => void;
    onRetryNotion?: (row: AdminInviteRow) => void;
    onMoveInvite?: (id: string, category: string | null, position: number) => void;
    onAddInvite?: (name: string, category: string | null, position: number) => void;
    onToggleGuestInvited?: (row: AdminInviteRow, guest: InviteGuest, event: "church" | "dinner", value: boolean) => void;
    /** Removes a +1 or child slot right away (the expanded rows save as you go). */
    onRemoveGuest?: (row: AdminInviteRow, guest: InviteGuest) => void;
    emptyState: ReactNode;
}) {
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [addSpot, setAddSpot] = useState<AddSpot>(null);
    const [confirmingSlotId, setConfirmingSlotId] = useState<string | null>(null);
    const editing = canEdit && Boolean(onMoveInvite && onAddInvite);
    const columns = 9;

    const drag = useInviteDrag({
        enabled: editing,
        onDrop: (id, mark) => onMoveInvite?.(id, mark.category, positionFor(allRows, id, mark.category, mark.beforeId)),
        onStep: (id, direction) => {
            const target = stepTarget(allRows, id, direction);
            if (target) onMoveInvite?.(id, target.category, target.position);
        },
    });

    const sections = useMemo(() => groupByCategory(pageRows), [pageRows]);
    const nextIds = useMemo(() => {
        const ordered = orderInvites(allRows);
        const map = new Map<string, string | null>();
        ordered.forEach((row, index) => {
            const next = ordered[index + 1];
            map.set(row.id, next && (next.category ?? null) === (row.category ?? null) ? next.id : null);
        });
        return map;
    }, [allRows]);

    const toggle = (id: string) =>
        setExpanded((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const isSpot = (category: string | null, beforeId: string | null) =>
        addSpot?.category === category && addSpot?.beforeId === beforeId;

    const renderAddRow = (category: string | null, beforeId: string | null) =>
        isSpot(category, beforeId) ? (
            <tr key={`add-${category}-${beforeId}`}>
                <td colSpan={columns} className="px-4 sm:px-6">
                    <InlineAddInvite
                        onSubmit={(name) => {
                            onAddInvite?.(name, category, positionFor(allRows, "", category, beforeId));
                            setAddSpot(null);
                        }}
                        onCancel={() => setAddSpot(null)}
                    />
                </td>
            </tr>
        ) : editing ? (
            <tr key={`divider-${category}-${beforeId}`} className="group/add h-3">
                <td colSpan={columns} className="relative p-0">
                    <button
                        type="button"
                        className="absolute left-1/2 top-1/2 z-10 inline-flex min-h-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center rounded-xs border border-taupe/30 bg-white px-4 text-sm font-medium text-ink opacity-0 shadow-xs transition hover:border-ink focus-visible:opacity-100 group-hover/add:opacity-100"
                        onClick={() => setAddSpot({ category, beforeId })}
                    >
                        + Add invite here
                    </button>
                </td>
            </tr>
        ) : null;

    const notionStatus = (row: AdminInviteRow) =>
        row.notionChanged ? (
            <NotionChangedTag />
        ) : row.notionSyncPending ? (
            <span className="inline-flex items-center gap-2 text-rose-text">
                Not saved to Notion
                {onRetryNotion ? (
                    <button
                        type="button"
                        className="inline-flex cursor-pointer items-center font-medium underline decoration-rose/40 underline-offset-4 hover:text-ink"
                        aria-label={`Retry saving ${getInviteName(row)} to Notion`}
                        onClick={() => onRetryNotion(row)}
                    >
                        Retry
                    </button>
                ) : null}
            </span>
        ) : (
            <span className="text-ink/70">Saved</span>
        );

    return (
        <table className="w-full min-w-180 text-left text-sm" aria-label="Invites table">
            <thead className="sticky top-0 z-10 border-b border-taupe/15 bg-white text-taupe shadow-xs">
                <tr>
                    <th className={`${headClass} w-16 pl-4 sm:pl-6`}>
                        <span className="sr-only">Reorder</span>
                    </th>
                    <th className={headClass}>Invite</th>
                    <th className={headClass}>Guests</th>
                    <th className={headClass}>Church</th>
                    <th className={headClass}>Dinner</th>
                    <th className={headClass}>Kids</th>
                    <th className={headClass}>Table</th>
                    <th className={headClass}>Notion status</th>
                    <th className={`${headClass} w-16 text-right sm:w-20 sm:pr-6`}>
                        <span className="sr-only">Actions</span>
                    </th>
                </tr>
            </thead>
            {loading ? (
                <tbody>
                    {Array.from({ length: 5 }).map((_, index) => (
                        <tr key={index}>
                            <td colSpan={columns} className="px-4 py-3 sm:px-6">
                                <div className="h-4 w-full max-w-64 animate-pulse rounded-xs bg-taupe/15" />
                            </td>
                        </tr>
                    ))}
                </tbody>
            ) : pageRows.length === 0 ? (
                <tbody>
                    <tr>
                        <td className="px-4 py-8 text-center italic text-ink/60 sm:px-6" colSpan={columns}>
                            {emptyState}
                        </td>
                    </tr>
                </tbody>
            ) : (
                sections.map((section) => {
                    const categoryKey = section.category ?? "";
                    return (
                        <tbody
                            key={categoryKey || "none"}
                            data-drop-category={categoryKey}
                            className="border-t border-taupe/15"
                        >
                            <tr className="bg-cream/40">
                                <th
                                    scope="rowgroup"
                                    colSpan={columns}
                                    className="px-4 py-2 text-left font-display text-xl font-normal text-ink sm:px-6"
                                >
                                    {section.label}
                                    <span className="ml-2 text-sm text-ink/60">{section.rows.length}</span>
                                </th>
                            </tr>
                            {section.rows.map((row) => {
                                const name = getInviteName(row);
                                const open = expanded.has(row.id);
                                const nextId = nextIds.get(row.id) ?? null;
                                const kids = row.guests.filter((guest) => guest.slotType === "child").length;
                                return (
                                    <Fragment key={row.id}>
                                        {renderAddRow(section.category, row.id)}
                                        {drag.mark && drag.mark.category === section.category && drag.mark.beforeId === row.id ? (
                                            <tr aria-hidden="true">
                                                <td colSpan={columns} className="h-0.5 bg-ink p-0" />
                                            </tr>
                                        ) : null}
                                        <tr
                                            data-invite-row={row.id}
                                            data-category-key={categoryKey}
                                            data-next-id={nextId ?? ""}
                                            className={`transition-colors hover:bg-cream/25 ${
                                                drag.draggingId === row.id ? "bg-cream/60 opacity-70" : ""
                                            }`}
                                        >
                                            <td className="py-1 pl-4 pr-4 sm:pl-6">
                                                {editing ? (
                                                    <DragHandle
                                                        label={`Reorder ${name}`}
                                                        active={drag.draggingId === row.id}
                                                        {...drag.handleProps(row.id)}
                                                    />
                                                ) : null}
                                            </td>
                                            <td className="py-1 pr-4">
                                                <button
                                                    type="button"
                                                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-left font-medium text-ink"
                                                    aria-expanded={open}
                                                    aria-label={`${open ? "Collapse" : "Expand"} ${name}`}
                                                    onClick={() => toggle(row.id)}
                                                >
                                                    {open ? (
                                                        <ChevronDown size={16} aria-hidden="true" />
                                                    ) : (
                                                        <ChevronRight size={16} aria-hidden="true" />
                                                    )}
                                                    {name}
                                                </button>
                                                {onInviteMessage && getInviteStatus(row) === "notInvited" ? (
                                                    <span className="ml-3">
                                                        <NotInvitedTag onClick={() => onInviteMessage(row)} />
                                                    </span>
                                                ) : null}
                                            </td>
                                            <td className="py-1 pr-4">{row.guests.length}</td>
                                            <td className="py-1 pr-4">{row.guests.filter((g) => g.churchInvited).length}</td>
                                            <td className="py-1 pr-4">{row.guests.filter((g) => g.dinnerInvited).length}</td>
                                            <td className="py-1 pr-4">{kids}</td>
                                            <td className="py-1 pr-4">{firstTable(row) ?? <span className="text-ink/40">—</span>}</td>
                                            <td className="py-1 pr-4">{notionStatus(row)}</td>
                                            <td className="py-1 pr-4 sm:pr-6">{renderActions(row)}</td>
                                        </tr>
                                        {open
                                            ? row.guests.map((guest) => (
                                                  <Fragment key={guest.id}>
                                                      <tr className="bg-cream/20">
                                                          <td />
                                                          <td className="py-0 pl-8 pr-4 text-ink/80">
                                                              {getGuestDisplayName(guest)}
                                                              <SlotTag guest={guest} />
                                                          </td>
                                                          <td />
                                                          <td className="py-0 pr-4">
                                                              <InvitedCheckbox
                                                                  checked={guest.churchInvited}
                                                                  label={`Church invite for ${getGuestDisplayName(guest)}`}
                                                                  onChange={(value) => onToggleGuestInvited?.(row, guest, "church", value)}
                                                                  disabled={!onToggleGuestInvited}
                                                              />
                                                          </td>
                                                          <td className="py-0 pr-4">
                                                              <InvitedCheckbox
                                                                  checked={guest.dinnerInvited}
                                                                  label={`Dinner invite for ${getGuestDisplayName(guest)}`}
                                                                  onChange={(value) => onToggleGuestInvited?.(row, guest, "dinner", value)}
                                                                  disabled={!onToggleGuestInvited}
                                                              />
                                                          </td>
                                                          <td className="py-0 pr-4">
                                                              {guest.isPlusOne && onRemoveGuest ? (
                                                                  <RemoveSlotButton
                                                                      slotType={guest.slotType}
                                                                      onClick={() =>
                                                                          slotHasReply(guest)
                                                                              ? setConfirmingSlotId(guest.id)
                                                                              : onRemoveGuest(row, guest)
                                                                      }
                                                                  />
                                                              ) : null}
                                                          </td>
                                                          <td colSpan={3} />
                                                      </tr>
                                                      {confirmingSlotId === guest.id ? (
                                                          <tr className="bg-cream/20">
                                                              <td />
                                                              <td colSpan={columns - 1} className="py-2 pl-8 pr-4">
                                                                  <RemoveSlotConfirm
                                                                      slotType={guest.slotType}
                                                                      onKeep={() => setConfirmingSlotId(null)}
                                                                      onRemove={() => {
                                                                          setConfirmingSlotId(null);
                                                                          onRemoveGuest?.(row, guest);
                                                                      }}
                                                                  />
                                                              </td>
                                                          </tr>
                                                      ) : null}
                                                  </Fragment>
                                              ))
                                            : null}
                                    </Fragment>
                                );
                            })}
                            {section.rows.length === 0 ? (
                                <tr>
                                    <td colSpan={columns} className="px-4 py-3 sm:px-6">
                                        <Button variant="secondary" onClick={() => setAddSpot({ category: section.category, beforeId: null })}>
                                            Add
                                        </Button>
                                    </td>
                                </tr>
                            ) : null}
                            {renderAddRow(section.category, section.rows.length ? (nextIds.get(section.rows[section.rows.length - 1].id) ?? null) : null)}
                            {drag.mark && drag.mark.category === section.category && drag.mark.beforeId === null ? (
                                <tr aria-hidden="true">
                                    <td colSpan={columns} className="h-0.5 bg-ink p-0" />
                                </tr>
                            ) : null}
                        </tbody>
                    );
                })
            )}
        </table>
    );
}
