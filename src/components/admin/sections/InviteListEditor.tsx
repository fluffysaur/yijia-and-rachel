import { MessageSquare } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../Button";
import { getInviteName } from "../../../types/rsvp";
import { groupByCategory, inviteSummary, isMixedInvite, orderInvites, positionFor, stepTarget } from "../../../lib/inviteList";
import { useInviteDrag } from "../useInviteDrag";
import type { AdminInviteRow } from "../types";
import { getInviteStatus } from "../../../lib/inviteStatus";
import { AddDivider, DragHandle, InlineAddInvite, NotInvitedTag, NotionChangedTag } from "./inviteEditorParts";

type AddSpot = { category: string | null; beforeId: string | null } | null;

const spotKey = (category: string | null, beforeId: string | null) => `${category ?? ""}|${beforeId ?? "end"}`;

/** Phone list: category sections of two-line rows; Edit mode shows drag handles and "+" dividers. */
export function InviteListEditor({
    pageRows,
    allRows,
    canEdit,
    onEditRsvp,
    onInviteMessage,
    onRetryNotion,
    onMoveInvite,
    onAddInvite,
}: {
    /** The rows on this page (already filtered). */
    pageRows: AdminInviteRow[];
    /** Every invite, so positions are relative to the whole category. */
    allRows: AdminInviteRow[];
    /** False while a filter or search hides invites, because order edits would be ambiguous. */
    canEdit: boolean;
    onEditRsvp: (row: AdminInviteRow) => void;
    onInviteMessage: (row: AdminInviteRow) => void;
    onRetryNotion?: (row: AdminInviteRow) => void;
    onMoveInvite?: (id: string, category: string | null, position: number) => void;
    onAddInvite?: (name: string, category: string | null, position: number) => void;
}) {
    const [editMode, setEditMode] = useState(false);
    const [addSpot, setAddSpot] = useState<AddSpot>(null);
    const [emptyCategories, setEmptyCategories] = useState<string[]>([]);
    const [newCategoryOpen, setNewCategoryOpen] = useState(false);
    const editing = editMode && canEdit && Boolean(onMoveInvite && onAddInvite);

    const drag = useInviteDrag({
        enabled: editing,
        onDrop: (id, mark) => onMoveInvite?.(id, mark.category, positionFor(allRows, id, mark.category, mark.beforeId)),
        onStep: (id, direction) => {
            const target = stepTarget(allRows, id, direction);
            if (target) onMoveInvite?.(id, target.category, target.position);
        },
    });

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
            {onMoveInvite && onAddInvite ? (
                <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-sm text-ink/70">
                        {!canEdit
                            ? "Clear the filters to reorder or add invites."
                            : editing
                              ? "Drag the handles to reorder, or tap + to add."
                              : "Tap an invite to edit it."}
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
                        {editing ? "Done" : "Edit"}
                    </Button>
                </div>
            ) : null}

            <div aria-label="Invites list" role="list" className="space-y-6">
                {sections.map((section) => {
                    const categoryKey = section.category ?? "";
                    return (
                        <div key={categoryKey || "none"} role="presentation">
                            <h3 className="flex items-baseline justify-between border-b border-taupe/20 pb-2 font-display text-2xl text-ink">
                                {section.label}
                                <span className="text-sm text-ink/60">{section.rows.length}</span>
                            </h3>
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
                                    const dropBefore =
                                        drag.mark && drag.mark.category === section.category && drag.mark.beforeId === row.id;
                                    return (
                                        <div key={row.id} role="listitem">
                                            {editing ? renderAdd(section.category, row.id) : null}
                                            {dropBefore ? <div className="h-0.5 bg-ink" aria-hidden="true" /> : null}
                                            <div
                                                data-invite-row={row.id}
                                                data-category-key={categoryKey}
                                                data-next-id={nextId ?? ""}
                                                className={`flex items-center gap-2 border-b border-taupe/10 py-1 ${
                                                    drag.draggingId === row.id ? "bg-cream/60 opacity-70" : ""
                                                }`}
                                            >
                                                <button
                                                    type="button"
                                                    className="min-h-14 min-w-0 flex-1 cursor-pointer py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                                                    aria-label={`Edit ${name}`}
                                                    onClick={() => onEditRsvp(row)}
                                                >
                                                    <span className="block truncate font-display text-xl leading-snug text-ink">
                                                        {name}
                                                    </span>
                                                    <span className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-ink/70">
                                                        {inviteSummary(row)}
                                                        {isMixedInvite(row) ? (
                                                            <span
                                                                className="rounded-xs border border-taupe/30 px-2 text-xs font-medium uppercase tracking-[0.12em] text-ink/70"
                                                                title="Not everyone is invited to the same events"
                                                            >
                                                                Mixed
                                                            </span>
                                                        ) : null}
                                                    </span>
                                                </button>
                                                {editing ? (
                                                    <DragHandle
                                                        label={`Reorder ${name}`}
                                                        active={drag.draggingId === row.id}
                                                        {...drag.handleProps(row.id)}
                                                    />
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xs border border-taupe/20 text-ink transition hover:border-ink hover:bg-cream"
                                                        aria-label={`Invite message for ${name}`}
                                                        title="Invite message"
                                                        onClick={() => onInviteMessage(row)}
                                                    >
                                                        <MessageSquare size={16} aria-hidden="true" />
                                                    </button>
                                                )}
                                            </div>
                                            {getInviteStatus(row) === "notInvited" ? (
                                                <div className="pb-1">
                                                    <NotInvitedTag onClick={() => onInviteMessage(row)} />
                                                </div>
                                            ) : null}
                                            {row.notionChanged ? (
                                                <p className="pb-1">
                                                    <NotionChangedTag />
                                                </p>
                                            ) : row.notionSyncPending ? (
                                                <p className="flex items-center gap-2 pb-1 text-sm text-rose-text">
                                                    Not saved to Notion
                                                    {onRetryNotion ? (
                                                        <button
                                                            type="button"
                                                            className="inline-flex min-h-11 cursor-pointer items-center font-medium underline decoration-rose/40 underline-offset-4"
                                                            aria-label={`Retry saving ${name} to Notion`}
                                                            onClick={() => onRetryNotion(row)}
                                                        >
                                                            Retry
                                                        </button>
                                                    ) : null}
                                                </p>
                                            ) : null}
                                        </div>
                                    );
                                })}
                                {editing && section.rows.length > 0
                                    ? renderAdd(section.category, nextIds.get(section.rows[section.rows.length - 1].id) ?? null)
                                    : null}
                                {drag.mark && drag.mark.category === section.category && drag.mark.beforeId === null ? (
                                    <div className="h-0.5 bg-ink" aria-hidden="true" />
                                ) : null}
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
        </div>
    );
}
