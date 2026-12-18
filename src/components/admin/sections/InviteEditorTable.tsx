import { ChevronDown, ChevronRight, Church, Utensils } from "lucide-react";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "../../Button";
import { getGuestDisplayName, getInviteName, type InviteGuest } from "../../../types/rsvp";
import { groupByCategory, orderInvites, positionFor, stepTarget } from "../../../lib/inviteList";
import { useInviteDrag, type DropMark } from "../useInviteDrag";
import type { AdminInviteRow } from "../types";
import { slotHasReply } from "../../../lib/inviteList";
import {
    CategoryCountBadge,
    InlineAddInvite,
    InvitedCheckbox,
    InviteStatusCell,
    NotionDot,
    RemoveSlotButton,
    RemoveSlotConfirm,
    SlotTag,
} from "./inviteEditorParts";
import {
    tableHeadClass,
    tableHeadGroupClass,
    tableHeadNumClass,
    tableNameClass,
    tableNumCellClass,
} from "./tableStyles";

type AddSpot = { category: string | null; beforeId: string | null } | null;

function firstTable(row: AdminInviteRow) {
    return row.guests.find((guest) => guest.tableName)?.tableName ?? null;
}

/**
 * Desktop master table: rows drag as a whole, "+ Add invite here" between rows, rows that expand into people.
 * `pageRows` may be one category's invites (the category rail); `allRows` still holds every invite, so a move or
 * an add is placed against the whole category and never disturbs other categories or pages.
 */
export function InviteEditorTable({
    pageRows,
    allRows,
    canEdit,
    loading,
    renderActions,
    onInviteMessage,
    onMoveInvite,
    onAddInvite,
    onToggleGuestInvited,
    onRemoveGuest,
    emptyState,
    showCategoryHeadings = true,
    stepWithinCategory = false,
    onDragMarkChange,
}: {
    pageRows: AdminInviteRow[];
    allRows: AdminInviteRow[];
    canEdit: boolean;
    loading: boolean;
    renderActions: (row: AdminInviteRow) => ReactNode;
    onInviteMessage?: (row: AdminInviteRow) => void;
    onMoveInvite?: (id: string, category: string | null, position: number) => void;
    onAddInvite?: (name: string, category: string | null, position: number) => void;
    onToggleGuestInvited?: (row: AdminInviteRow, guest: InviteGuest, event: "church" | "dinner", value: boolean) => void;
    /** Removes a +1 or child slot right away (the expanded rows save as you go). */
    onRemoveGuest?: (row: AdminInviteRow, guest: InviteGuest) => void;
    emptyState: ReactNode;
    /** False while a single category is chosen, because the rail already names it. */
    showCategoryHeadings?: boolean;
    /** Arrow keys stop at the edge of the invite's category instead of joining the next one. */
    stepWithinCategory?: boolean;
    /** Reports where a dragged invite would land (null when no drag), so the rail can light that category. */
    onDragMarkChange?: (mark: DropMark | null) => void;
}) {
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [addSpot, setAddSpot] = useState<AddSpot>(null);
    const [confirmingSlotId, setConfirmingSlotId] = useState<string | null>(null);
    const editing = canEdit && Boolean(onMoveInvite && onAddInvite);
    const columns = 6;

    const drag = useInviteDrag({
        enabled: editing,
        onDrop: (id, mark) => onMoveInvite?.(id, mark.category, positionFor(allRows, id, mark.category, mark.beforeId)),
        onStep: (id, direction) => {
            const target = stepTarget(allRows, id, direction, stepWithinCategory);
            if (target) onMoveInvite?.(id, target.category, target.position);
        },
    });

    const dragMark = drag.mark;
    useEffect(() => {
        onDragMarkChange?.(dragMark);
    }, [dragMark, onDragMarkChange]);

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

    const totals = useMemo(
        () => ({
            church: pageRows.reduce((sum, row) => sum + row.guests.filter((guest) => guest.churchInvited).length, 0),
            dinner: pageRows.reduce((sum, row) => sum + row.guests.filter((guest) => guest.dinnerInvited).length, 0),
        }),
        [pageRows],
    );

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
                        className="absolute left-1/2 top-1/2 z-10 inline-flex min-h-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center rounded-xs border border-taupe/30 bg-white px-4 text-table font-medium text-ink opacity-0 shadow-xs transition hover:border-ink focus-visible:opacity-100 group-hover/add:opacity-100"
                        onClick={() => setAddSpot({ category, beforeId })}
                    >
                        + Add invite here
                    </button>
                </td>
            </tr>
        ) : null;

    return (
        <table className="w-full min-w-180 text-left text-table" aria-label="Invites table">
            <thead className={tableHeadGroupClass}>
                <tr>
                    <th className={`${tableHeadClass} pl-4 sm:pl-6`}>Invite</th>
                    <th className={`${tableHeadClass} w-14 text-center`}>
                        <span className="sr-only">Status</span>
                    </th>
                    <th className={`${tableHeadNumClass} w-14`}>
                        <Church size={16} className="ml-auto" aria-hidden="true" />
                        <span className="sr-only">Church</span>
                    </th>
                    <th className={`${tableHeadNumClass} w-14`}>
                        <Utensils size={16} className="ml-auto" aria-hidden="true" />
                        <span className="sr-only">Dinner</span>
                    </th>
                    <th className={tableHeadClass}>Table</th>
                    <th className={`${tableHeadClass} w-16 text-right sm:w-20 sm:pr-6`}>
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
                            data-drop-before={
                                section.rows.length ? (nextIds.get(section.rows[section.rows.length - 1].id) ?? "") : ""
                            }
                            className="border-t border-taupe/15"
                        >
                            {showCategoryHeadings ? (
                                <tr className="bg-cream/40">
                                    <th
                                        scope="rowgroup"
                                        colSpan={columns}
                                        className="px-4 py-2 text-left font-display text-xl font-medium text-ink sm:px-6"
                                    >
                                        <span className="inline-flex flex-wrap items-center gap-2">
                                            <span>{section.label}</span>
                                            <CategoryCountBadge count={section.rows.length} surface="white" />
                                        </span>
                                    </th>
                                </tr>
                            ) : null}
                            {section.rows.map((row) => {
                                const name = getInviteName(row);
                                const open = expanded.has(row.id);
                                const nextId = nextIds.get(row.id) ?? null;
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
                                            className={`h-12 transition-colors hover:bg-cream/25 ${
                                                editing ? "cursor-grab select-none" : ""
                                            } ${drag.draggingId === row.id ? "cursor-grabbing bg-cream/60 opacity-70" : ""}`}
                                            {...drag.handleProps(row.id)}
                                        >
                                            <td className="w-full max-w-0 py-0 pl-4 pr-4 sm:pl-6">
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        className="inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-2 text-left"
                                                        aria-expanded={open}
                                                        aria-label={`${open ? "Collapse" : "Expand"} ${name}`}
                                                        title={name}
                                                        onClick={() => toggle(row.id)}
                                                    >
                                                        {open ? (
                                                            <ChevronDown size={16} className="shrink-0" aria-hidden="true" />
                                                        ) : (
                                                            <ChevronRight size={16} className="shrink-0" aria-hidden="true" />
                                                        )}
                                                        <span className={`truncate ${tableNameClass}`}>{name}</span>
                                                    </button>
                                                    <NotionDot row={row} />
                                                </div>
                                            </td>
                                            <td className="whitespace-nowrap py-0 text-center">
                                                <InviteStatusCell
                                                    row={row}
                                                    onInviteMessage={onInviteMessage ? () => onInviteMessage(row) : undefined}
                                                />
                                            </td>
                                            <td className={`whitespace-nowrap py-0 pr-4 ${tableNumCellClass}`}>{row.guests.filter((g) => g.churchInvited).length}</td>
                                            <td className={`whitespace-nowrap py-0 pr-4 ${tableNumCellClass}`}>{row.guests.filter((g) => g.dinnerInvited).length}</td>
                                            <td className="whitespace-nowrap py-0 pr-4">{firstTable(row) ?? <span className="text-ink/40">—</span>}</td>
                                            <td className="py-0 pr-4 sm:pr-6">{renderActions(row)}</td>
                                        </tr>
                                        {open
                                            ? row.guests.map((guest) => (
                                                  <Fragment key={guest.id}>
                                                      <tr className="bg-cream/20">
                                                          <td className={`py-0 pl-8 pr-4 sm:pl-10 ${tableNameClass}`}>
                                                              {getGuestDisplayName(guest)}
                                                              <SlotTag guest={guest} />
                                                          </td>
                                                          <td />
                                                          <td className={`py-0 pr-4 ${tableNumCellClass}`}>
                                                              <InvitedCheckbox
                                                                  alignEnd
                                                                  checked={guest.churchInvited}
                                                                  label={`Church invite for ${getGuestDisplayName(guest)}`}
                                                                  onChange={(value) => onToggleGuestInvited?.(row, guest, "church", value)}
                                                                  disabled={!onToggleGuestInvited}
                                                              />
                                                          </td>
                                                          <td className={`py-0 pr-4 ${tableNumCellClass}`}>
                                                              <InvitedCheckbox
                                                                  alignEnd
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
                                                          <td />
                                                      </tr>
                                                      {confirmingSlotId === guest.id ? (
                                                          <tr className="bg-cream/20">
                                                              <td colSpan={columns} className="py-2 pl-8 pr-4 sm:pl-10">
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
            {!loading && pageRows.length > 0 ? (
                <tfoot className="sticky bottom-0 z-10 bg-white">
                    <tr className="h-12 border-t border-taupe/20">
                        <td className="py-0 pl-4 pr-4 text-left text-table font-medium text-ink sm:pl-6">
                            {`All invites · ${pageRows.length}`}
                        </td>
                        <td />
                        <td className={`py-0 pr-4 font-medium text-ink ${tableNumCellClass}`} aria-label="Church total">
                            {totals.church}
                        </td>
                        <td className={`py-0 pr-4 font-medium text-ink ${tableNumCellClass}`} aria-label="Dinner total">
                            {totals.dinner}
                        </td>
                        <td colSpan={2} />
                    </tr>
                </tfoot>
            ) : null}
        </table>
    );
}
