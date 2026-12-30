import { Church, Utensils } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../Button";
import { getInviteName, type InviteGuest } from "../../../types/rsvp";
import { groupByCategory, positionFor, stepTarget } from "../../../lib/inviteList";
import type { AdminInviteRow } from "../types";
import { getTableStatus } from "../../../lib/inviteStatus";
import {
    AddInviteLink,
    CategoryCountBadge,
    InlineAddInvite,
    NameFixBadge,
    NotionDot,
    StatusIcon,
} from "./inviteEditorParts";
import { InviteActionSheet } from "./InviteActionSheet";
import type { NameFixDecision } from "./NameFixReview";
import { controlHeightClass } from "../controlStyles";

type AddSpot = { category: string | null } | null;

// Fixed-width right-hand columns, shared by the header line, category headers, rows and the footer so numbers line up.
const colChurch = "w-7 shrink-0 text-right tabular-nums";
const colDinner = "w-7 shrink-0 text-right tabular-nums";

const churchCount = (row: AdminInviteRow) => row.guests.filter((guest) => guest.churchInvited).length;
const dinnerCount = (row: AdminInviteRow) => row.guests.filter((guest) => guest.dinnerInvited).length;

/** Phone list: one line per invite (status, name, church, dinner); tapping a row opens its action sheet. */
export function InviteListEditor({
    pageRows,
    allRows,
    canEdit,
    showCategoryHeadings = true,
    onEditRsvp,
    onInviteMessage,
    onPreviewInvite,
    onMoveInvite,
    onAddInvite,
    onRemoveInvite,
    onResolveNameFix,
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
    onPreviewInvite?: (row: AdminInviteRow) => void;
    onMoveInvite?: (id: string, category: string | null, position: number) => void | Promise<void>;
    onAddInvite?: (name: string, category: string | null, position: number) => void | Promise<void>;
    onRemoveInvite?: (row: AdminInviteRow) => void;
    /** Accepts (renames the guest) or dismisses a guest's suggested name fix. */
    onResolveNameFix?: (row: AdminInviteRow, guest: InviteGuest, decision: NameFixDecision) => Promise<void>;
}) {
    const [addSpot, setAddSpot] = useState<AddSpot>(null);
    const [emptyCategories, setEmptyCategories] = useState<string[]>([]);
    const [newCategoryOpen, setNewCategoryOpen] = useState(false);
    const [sheetId, setSheetId] = useState<string | null>(null);
    const editing = canEdit && Boolean(onAddInvite);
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
    const add = (name: string, category: string | null) => {
        onAddInvite?.(name, category, positionFor(allRows, "", category, null));
        setAddSpot(null);
        setEmptyCategories((current) => current.filter((item) => item !== category));
    };

    /** The foot link for a category, or its name field once opened. */
    const renderAdd = (category: string | null, label: string) =>
        addSpot && addSpot.category === category ? (
            <InlineAddInvite onSubmit={(name) => add(name, category)} onCancel={() => setAddSpot(null)} />
        ) : (
            <AddInviteLink category={label} onAdd={() => setAddSpot({ category })} />
        );

    return (
        <div>
            {onAddInvite && !canEdit ? (
                <p className="mb-3 text-sm text-ink/70">Clear the filters to add or move invites.</p>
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
                                </h3>
                            ) : null}
                            <div data-drop-category={categoryKey} role="presentation">
                                {section.rows.length === 0 ? (
                                    <p className="py-3 text-ink/60">{`No invites in ${section.label} yet`}</p>
                                ) : null}
                                {section.rows.map((row) => {
                                    const name = getInviteName(row);
                                    return (
                                        <div key={row.id} role="listitem">
                                            <div
                                                data-invite-row={row.id}
                                                data-category-key={categoryKey}
                                                className="flex items-center gap-2 border-b border-taupe/10"
                                            >
                                                <button
                                                    type="button"
                                                    className={`flex ${controlHeightClass} min-w-0 flex-1 cursor-pointer items-center gap-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink`}
                                                    aria-label={`Open ${name}`}
                                                    aria-haspopup="dialog"
                                                    onClick={() => setSheetId(row.id)}
                                                >
                                                    <StatusIcon status={getTableStatus(row)} />
                                                    <span className="flex min-w-0 flex-1 items-center gap-2">
                                                        <span className="truncate text-base font-semibold text-ink">{name}</span>
                                                        <NotionDot row={row} />
                                                        <NameFixBadge row={row} />
                                                    </span>
                                                    <span className={`${colChurch} text-base text-ink`}>{churchCount(row)}</span>
                                                    <span className={`${colDinner} text-base text-ink`}>{dinnerCount(row)}</span>
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                                {editing ? renderAdd(section.category, section.label) : null}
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
            </div>

            {sheetRow ? (
                <InviteActionSheet
                    row={sheetRow}
                    onClose={() => setSheetId(null)}
                    onInviteMessage={onInviteMessage}
                    onPreviewInvite={onPreviewInvite}
                    onEditRsvp={onEditRsvp}
                    onMoveUp={onMoveInvite ? moveHandler(sheetRow.id, -1) : undefined}
                    onMoveDown={onMoveInvite ? moveHandler(sheetRow.id, 1) : undefined}
                    onDelete={onRemoveInvite}
                    onResolveNameFix={onResolveNameFix}
                />
            ) : null}
        </div>
    );
}
