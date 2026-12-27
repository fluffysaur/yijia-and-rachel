import { ChevronDown, ChevronRight, Church, CircleCheck, Utensils } from "lucide-react";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { getGuestDisplayName, getInviteName, type InviteGuest } from "../../../types/rsvp";
import { groupByCategory, orderInvites, positionFor, stepTarget } from "../../../lib/inviteList";
import { useInviteDrag, type DropMark } from "../useInviteDrag";
import type { AdminInviteRow } from "../types";
import { slotHasReply } from "../../../lib/inviteList";
import {
    AddInviteLink,
    CategoryCountBadge,
    InlineAddInvite,
    InvitedCheckbox,
    InviteStatusCell,
    KidsNames,
    NameFixBadge,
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
import { controlHeightClass } from "../controlStyles";
import { NameFixReview, type NameFixDecision } from "./NameFixReview";

type AddSpot = { category: string | null } | null;

function firstTable(row: AdminInviteRow) {
    return row.guests.find((guest) => guest.tableName)?.tableName ?? null;
}

/**
 * Desktop master table: rows drag as a whole, "+ Add invite to <Category>" at the foot of each category, rows that expand into people.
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
    onResolveNameFix,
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
    /** Accepts (renames the guest) or dismisses a guest's suggested name fix. */
    onResolveNameFix?: (row: AdminInviteRow, guest: InviteGuest, decision: NameFixDecision) => Promise<void>;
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

    /** The end-of-category link, or its name field once opened; only while invites can be added. */
    const renderAddRow = (category: string | null, label: string) =>
        addSpot && addSpot.category === category ? (
            <tr key={`add-${category}`}>
                <td colSpan={columns} className="px-4 sm:px-6">
                    <InlineAddInvite
                        onSubmit={(name) => {
                            onAddInvite?.(name, category, positionFor(allRows, "", category, null));
                            setAddSpot(null);
                        }}
                        onCancel={() => setAddSpot(null)}
                    />
                </td>
            </tr>
        ) : editing ? (
            <tr key={`add-link-${category}`}>
                <td colSpan={columns} className="px-4 sm:px-6">
                    <AddInviteLink category={label} onAdd={() => setAddSpot({ category })} />
                </td>
            </tr>
        ) : null;

    return (
        <table className="w-full min-w-180 text-left text-table" aria-label="Invites table">
            <thead className={tableHeadGroupClass}>
                <tr>
                    <th className={`${tableHeadClass} pl-4 sm:pl-6`}>Invite</th>
                    <th className={`${tableHeadClass} w-14 text-center`}>
                        <CircleCheck size={16} className="mx-auto" aria-hidden="true" />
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
                                        {drag.mark && drag.mark.category === section.category && drag.mark.beforeId === row.id ? (
                                            <tr aria-hidden="true" data-drop-line="">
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
                                                        className={`inline-flex ${controlHeightClass} min-w-0 cursor-pointer items-center gap-2 text-left`}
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
                                                    <NameFixBadge row={row} />
                                                    <KidsNames row={row} className="min-w-0 flex-1 basis-0 truncate" />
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
                                                      {guest.suggestedName && onResolveNameFix ? (
                                                          <tr className="bg-cream/20">
                                                              <td colSpan={columns} className="py-2 pl-8 pr-4 sm:pl-10">
                                                                  <div className="max-w-md">
                                                                      <NameFixReview
                                                                          guestName={getGuestDisplayName(guest)}
                                                                          suggestedName={guest.suggestedName}
                                                                          onDecide={(decision) => onResolveNameFix(row, guest, decision)}
                                                                      />
                                                                  </div>
                                                              </td>
                                                          </tr>
                                                      ) : null}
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
                            {section.rows.length === 0 && !(addSpot && addSpot.category === section.category) ? (
                                <tr>
                                    <td colSpan={columns} className="px-4 py-3 text-ink/60 sm:px-6">
                                        {`No invites in ${section.label} yet`}
                                    </td>
                                </tr>
                            ) : null}
                            {renderAddRow(section.category, section.label)}
                            {drag.mark && drag.mark.category === section.category && drag.mark.beforeId === null ? (
                                <tr aria-hidden="true" data-drop-line="">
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
