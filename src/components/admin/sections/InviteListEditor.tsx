import { Church, Utensils } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../Button";
import { getInviteName } from "../../../types/rsvp";
import { groupByCategory, orderInvites, positionFor, shortTableName, stepTarget } from "../../../lib/inviteList";
import type { AdminInviteRow } from "../types";
import { getTableStatus } from "../../../lib/inviteStatus";
import {
    AddDivider,
    CategoryCountBadge,
    InlineAddInvite,
    NotionDot,
    StatusIcon,
} from "./inviteEditorParts";
import { InviteActionSheet } from "./InviteActionSheet";

type AddSpot = { category: string | null; beforeId: string | null } | null;

const spotKey = (category: string | null, beforeId: string | null) => `${category ?? ""}|${beforeId ?? "end"}`;

// Fixed-width right-hand columns, shared by the header line, category headers, rows and the footer so numbers line up.
const colChurch = "w-8 shrink-0 text-right tabular-nums";
const colDinner = "w-8 shrink-0 text-right tabular-nums";
const colTable = "w-10 shrink-0 text-right";

const churchCount = (row: AdminInviteRow) => row.guests.filter((guest) => guest.churchInvited).length;
const dinnerCount = (row: AdminInviteRow) => row.guests.filter((guest) => guest.dinnerInvited).length;

/** Phone list: one line per invite (status, name, church, dinner, table); tapping a row opens its action sheet. */
export function InviteListEditor({
    pageRows,
    allRows,
    canEdit,
    showCategoryHeadings = true,
    onEditRsvp,
    onInviteMessage,
    onMoveInvite,
    onAddInvite,
}: {
    /** The rows on this page (already filtered). */
    pageRows: AdminInviteRow[];
    /** Every invite, so positions are relative to the whole category. */
    allRows: AdminInviteRow[];
    /** False while a filter or search hides invites, because order edits would be ambiguous. */
    canEdit: boolean;
    /** False while a single category is chosen, because the category picker already names it. */
    showCategoryHeadings?: boolean;
    onEditRsvp: (row: AdminInviteRow) => void;
    onInviteMessage: (row: AdminInviteRow) => void;
    onMoveInvite?: (id: string, category: string | null, position: number) => void | Promise<void>;
    onAddInvite?: (name: string, category: string | null, position: number) => void | Promise<void>;
}) {
    const [editMode, setEditMode] = useState(false);
    const [addSpot, setAddSpot] = useState<AddSpot>(null);
    const [emptyCategories, setEmptyCategories] = useState<string[]>([]);
    const [newCategoryOpen, setNewCategoryOpen] = useState(false);
    const [sheetId, setSheetId] = useState<string | null>(null);
    const editing = editMode && canEdit && Boolean(onAddInvite);
    const sheetRow = sheetId ? (allRows.find((row) => row.id === sheetId) ?? null) : null;

    const stepFor = (id: string, direction: -1 | 1) => (canEdit ? stepTarget(allRows, id, direction, !showCategoryHeadings) : null);
    const moveHandler = (id: string, direction: -1 | 1) => {
        const target = stepFor(id, direction);
        return target && onMoveInvite ? () => void onMoveInvite(id, target.category, target.position) : null;
    };

    const totals = useMemo(
        () => ({
            church: pageRows.reduce((sum, row) => sum + churchCount(row), 0),
            dinner: pageRows.reduce((sum, row) => sum + dinnerCount(row), 0),
        }),
        [pageRows],
    );

    const sections = useMemo(
        () => groupByCategory(pageRows, editing ? emptyCategories : []),
        [editing, emptyCategories, pageRows],
    );
    const nextIds = useMemo(() => {
        const ordered = orderInvites(allRows);
        const map = new Map<string, string | null>();
        ordered.forEach((row, index) => {
            const next = ordered[index + 1];
            map.set(row.id, next && (next.category ?? null) === (row.category ?? null) ? next.id : null);
        });
        return map;
    }, [allRows]);

    const add = (name: string, category: string | null, beforeId: string | null) => {
        onAddInvite?.(name, category, positionFor(allRows, "", category, beforeId));
        setAddSpot(null);
        setEmptyCategories((current) => current.filter((item) => item !== category));
    };

    const renderAdd = (category: string | null, beforeId: string | null) =>
        addSpot && spotKey(addSpot.category, addSpot.beforeId) === spotKey(category, beforeId) ? (
            <InlineAddInvite onSubmit={(name) => add(name, category, beforeId)} onCancel={() => setAddSpot(null)} />
        ) : (
            <AddDivider
                label={`Add invite here in ${category ?? "No category"}`}
                onAdd={() => setAddSpot({ category, beforeId })}
            />
        );

    return (
        <div>
            {onAddInvite ? (
                <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-sm text-ink/70">
                        {!canEdit
                            ? "Clear the filters to add or move invites."
                            : editing
                              ? "Tap + to add an invite."
                              : "Tap an invite for its actions."}
                    </p>
                    <Button
                        variant="secondary"
                        className="shrink-0 px-4"
                        disabled={!canEdit}
                        aria-pressed={editing}
                        onClick={() => {
                            setEditMode((value) => !value);
                            setAddSpot(null);
                            setNewCategoryOpen(false);
                        }}
                    >
                        {editing ? "Done" : "Add invites"}
                    </Button>
                </div>
            ) : null}

            <div
                aria-hidden="true"
                className="flex items-center gap-2 border-b border-taupe/15 pb-1 text-table text-ink/70"
            >
                <span className="min-w-0 flex-1" />
                <span className={`${colChurch} flex justify-end`}>
                    <Church size={16} />
                </span>
                <span className={`${colDinner} flex justify-end`}>
                    <Utensils size={16} />
                </span>
                <span className={colTable}>Tbl</span>
            </div>

            <div aria-label="Invites list" role="list" className="space-y-6">
                {sections.map((section) => {
                    const categoryKey = section.category ?? "";
                    return (
                        <div key={categoryKey || "none"} role="presentation">
                            {showCategoryHeadings ? (
                                <h3 className="flex items-center gap-2 border-b border-taupe/20 pb-2 font-display text-2xl font-medium text-ink">
                                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                                        <span>{section.label}</span>
                                        <CategoryCountBadge count={section.rows.length} surface="ivory" />
                                    </span>
                                    <span className={`${colChurch} font-sans text-table font-medium text-ink/80`} aria-label={`${section.label} church total`}>
                                        {section.rows.reduce((sum, row) => sum + churchCount(row), 0)}
                                    </span>
                                    <span className={`${colDinner} font-sans text-table font-medium text-ink/80`} aria-label={`${section.label} dinner total`}>
                                        {section.rows.reduce((sum, row) => sum + dinnerCount(row), 0)}
                                    </span>
                                    <span className={colTable} aria-hidden="true" />
                                </h3>
                            ) : null}
                            <div data-drop-category={categoryKey} role="presentation">
                                {section.rows.length === 0 ? (
                                    <div className="py-3">
                                        {addSpot && spotKey(addSpot.category, addSpot.beforeId) === spotKey(section.category, null) ? (
                                            <InlineAddInvite
                                                onSubmit={(name) => add(name, section.category, null)}
                                                onCancel={() => setAddSpot(null)}
                                            />
                                        ) : (
                                            <Button
                                                variant="secondary"
                                                className="w-full"
                                                onClick={() => setAddSpot({ category: section.category, beforeId: null })}
                                            >
                                                Add
                                            </Button>
                                        )}
                                    </div>
                                ) : null}
                                {section.rows.map((row) => {
                                    const name = getInviteName(row);
                                    const nextId = nextIds.get(row.id) ?? null;
                                    return (
                                        <div key={row.id} role="listitem">
                                            {editing ? renderAdd(section.category, row.id) : null}
                                            <div
                                                data-invite-row={row.id}
                                                data-category-key={categoryKey}
                                                data-next-id={nextId ?? ""}
                                                className="flex items-center gap-2 border-b border-taupe/10"
                                            >
                                                <button
                                                    type="button"
                                                    className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
                                                    aria-label={`Open ${name}`}
                                                    aria-haspopup="dialog"
                                                    onClick={() => setSheetId(row.id)}
                                                >
                                                    <StatusIcon status={getTableStatus(row)} />
                                                    <span className="flex min-w-0 flex-1 items-center gap-2">
                                                        <span className="truncate text-base font-semibold text-ink">{name}</span>
                                                        <NotionDot row={row} />
                                                    </span>
                                                    <span className={`${colChurch} text-base text-ink`}>{churchCount(row)}</span>
                                                    <span className={`${colDinner} text-base text-ink`}>{dinnerCount(row)}</span>
                                                    <span className={`${colTable} text-table text-ink/80`}>
                                                        {shortTableName(row.guests.find((guest) => guest.tableName)?.tableName) ?? (
                                                            <span className="text-ink/40">—</span>
                                                        )}
                                                    </span>
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                                {editing && section.rows.length > 0
                                    ? renderAdd(section.category, nextIds.get(section.rows[section.rows.length - 1].id) ?? null)
                                    : null}
                            </div>
                        </div>
                    );
                })}
            </div>

            {editing ? (
                <div className="mt-4">
                    {newCategoryOpen ? (
                        <InlineAddInvite
                            label="New category name"
                            submitLabel="Add category"
                            onSubmit={(name) => {
                                const cleaned = name.replace(/,/g, " ").replace(/\s+/g, " ").trim();
                                setEmptyCategories((current) => (current.includes(cleaned) ? current : [...current, cleaned]));
                                setNewCategoryOpen(false);
                            }}
                            onCancel={() => setNewCategoryOpen(false)}
                        />
                    ) : (
                        <Button variant="secondary" className="w-full" onClick={() => setNewCategoryOpen(true)}>
                            Add category
                        </Button>
                    )}
                </div>
            ) : null}
            <div className="sticky bottom-0 z-10 mt-2 flex items-center gap-2 border-t border-taupe/20 bg-white py-2 text-table font-medium text-ink">
                <span className="min-w-0 flex-1">{`All invites · ${pageRows.length}`}</span>
                <span className={colChurch} aria-label="Church total">
                    {totals.church}
                </span>
                <span className={colDinner} aria-label="Dinner total">
                    {totals.dinner}
                </span>
                <span className={colTable} aria-hidden="true" />
            </div>

            {sheetRow ? (
                <InviteActionSheet
                    row={sheetRow}
                    onClose={() => setSheetId(null)}
                    onInviteMessage={onInviteMessage}
                    onEditRsvp={onEditRsvp}
                    onMoveUp={onMoveInvite ? moveHandler(sheetRow.id, -1) : undefined}
                    onMoveDown={onMoveInvite ? moveHandler(sheetRow.id, 1) : undefined}
                />
            ) : null}
        </div>
    );
}
