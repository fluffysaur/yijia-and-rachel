import { GripVertical, Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Button } from "../../Button";
import type { InviteGuest } from "../../../types/rsvp";
import { getTableStatus, tableStatusLabels } from "../../../lib/inviteStatus";
import type { AdminInviteRow } from "../types";

/** Header cell look shared by the invites table's columns. */
export const tableHeadClass = "bg-white py-3 pr-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe";

/** Outlined charcoal folio count tag for category headers (lining sans numerals so counts stay crisp beside serif titles). */
export function CategoryCountBadge({ count, surface = "ivory" }: { count: number; surface?: "ivory" | "white" }) {
    return (
        <span
            className={`inline-flex shrink-0 items-center rounded-xs border border-ink/40 px-2 py-1 font-sans text-xs font-semibold leading-none text-ink lining-nums tabular-nums ${
                surface === "white" ? "bg-white" : "bg-ivory"
            }`}
        >
            {count}
        </span>
    );
}

/** Small hairline tag marking a +1 or child slot. */
export function SlotTag({ guest }: { guest: Pick<InviteGuest, "slotType" | "isPlusOne"> }) {
    if (!guest.isPlusOne) return null;
    return (
        <span className="ml-2 inline-block rounded-xs border border-taupe/30 px-2 text-xs font-medium uppercase tracking-[0.12em] text-ink/70">
            {guest.slotType === "child" ? "Child" : "+1"}
        </span>
    );
}

/** Bare drag grip (no button box) with a 44px target; arrow keys move the invite one place. */
export function DragHandle({ label, active, ...props }: { label: string; active?: boolean } & ComponentProps<"span">) {
    return (
        <span
            role="button"
            tabIndex={0}
            aria-label={label}
            title="Drag, or use the up and down arrow keys"
            className={`inline-flex size-11 shrink-0 touch-none select-none items-center justify-center rounded-xs transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink ${
                active ? "cursor-grabbing text-ink" : "cursor-grab text-ink/40"
            }`}
            {...props}
        >
            <GripVertical size={16} aria-hidden="true" />
        </span>
    );
}

/** A thin hairline with a small "+" that opens the inline name field. */
export function AddDivider({ label, onAdd }: { label: string; onAdd: () => void }) {
    return (
        <div className="relative flex h-3 items-center" role="presentation">
            <span className="h-px w-full bg-taupe/15" aria-hidden="true" />
            <button
                type="button"
                aria-label={label}
                title={label}
                onClick={onAdd}
                className="absolute left-1/2 top-1/2 inline-flex size-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center focus-visible:outline-none"
            >
                <span className="inline-flex size-5 items-center justify-center rounded-xs border border-taupe/30 bg-white text-ink/70 transition hover:border-ink hover:text-ink">
                    <Plus size={12} aria-hidden="true" />
                </span>
            </button>
        </div>
    );
}

/** Name field that adds an invite on Enter or Add and closes on Escape or Cancel. */
export function InlineAddInvite({
    label = "New invite name",
    submitLabel = "Add",
    placeholder,
    onSubmit,
    onCancel,
}: {
    label?: string;
    submitLabel?: string;
    placeholder?: string;
    onSubmit: (name: string) => void;
    onCancel: () => void;
}) {
    const [name, setName] = useState("");
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        inputRef.current?.focus();
    }, []);

    const submit = () => {
        const trimmed = name.trim();
        if (trimmed) onSubmit(trimmed);
    };

    return (
        <form
            className="flex flex-wrap gap-2 py-2"
            onSubmit={(event) => {
                event.preventDefault();
                submit();
            }}
            onKeyDown={(event) => {
                if (event.key === "Escape") {
                    event.stopPropagation();
                    onCancel();
                }
            }}
        >
            <input
                ref={inputRef}
                aria-label={label}
                placeholder={placeholder ?? (label.includes("category") ? "Category name" : "Main guest name")}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="min-h-11 min-w-0 basis-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            />
            <Button type="submit" className="flex-1 px-4" disabled={!name.trim()}>
                {submitLabel}
            </Button>
            <Button type="button" variant="secondary" className="flex-1 px-4" onClick={onCancel}>
                Cancel
            </Button>
        </form>
    );
}

/** A plain checkbox with a 44px target for an invited-to-event toggle. */
export function InvitedCheckbox({
    checked,
    label,
    onChange,
    disabled,
}: {
    checked: boolean;
    label: string;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
}) {
    return (
        <label className="inline-flex size-11 cursor-pointer items-center justify-center">
            <input
                type="checkbox"
                className="size-5 cursor-pointer accent-ink"
                aria-label={label}
                checked={checked}
                disabled={disabled}
                onChange={(event) => onChange(event.target.checked)}
            />
        </label>
    );
}

/** Marks an invite not yet sent; opens the invite message. */
export function NotInvitedTag({ onClick }: { onClick: () => void }) {
    return (
        <button
            type="button"
            className="inline-flex min-h-11 cursor-pointer items-center text-sm text-ink/70 underline decoration-taupe/40 underline-offset-4 transition hover:text-ink"
            onClick={onClick}
        >
            Not invited
        </button>
    );
}

/** Marks an invite Notion edited (or a push held back by that edit) until the Notion Sync review settles it. */
export function NotionChangedTag() {
    return (
        <span
            className="inline-flex items-center gap-2 text-sm text-rose-text"
            title="Edited in Notion. Review it in Notion Sync."
        >
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-rose" />
            Notion changed
        </span>
    );
}

/** Marks an invite whose changes are waiting for "Update Notion". */
export function NotionWaitingTag() {
    return (
        <span className="text-sm text-ink/60" title="Press Update Notion to send this change.">
            Not in Notion yet
        </span>
    );
}

/** Small × that removes a +1 or child slot; 44px target. */
export function RemoveSlotButton({ slotType, onClick }: { slotType?: string; onClick: () => void }) {
    const label = slotType === "child" ? "Remove child" : "Remove +1";
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            onClick={onClick}
            className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center text-ink/60 transition hover:text-rose-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
            <X size={16} aria-hidden="true" />
        </button>
    );
}

/** Red-tinted confirm shown on a slot row that already has a reply. */
export function RemoveSlotConfirm({
    slotType,
    onKeep,
    onRemove,
}: {
    slotType?: string;
    onKeep: () => void;
    onRemove: () => void;
}) {
    return (
        <div className="rounded-xs border border-rose/30 bg-rose/10 p-4" role="status">
            <p className="text-base leading-relaxed text-ink">
                {`This ${slotType === "child" ? "child" : "+1"} has replied. Removing them deletes their reply.`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="secondary" onClick={onKeep}>
                    Keep
                </Button>
                <Button type="button" variant="danger" onClick={onRemove}>
                    Remove
                </Button>
            </div>
        </div>
    );
}

/** Status of an invite in the table: Replied, Waiting, or "Not invited" (which opens the invite message). */
export function InviteStatusCell({
    row,
    onInviteMessage,
}: {
    row: Pick<AdminInviteRow, "rsvp" | "invitedAt" | "guests">;
    onInviteMessage?: () => void;
}) {
    const status = getTableStatus(row);
    if (status === "notInvited" && onInviteMessage) return <NotInvitedTag onClick={onInviteMessage} />;
    return <span className="text-sm text-ink/80">{tableStatusLabels[status]}</span>;
}

const dotClass = "inline-block size-2 shrink-0 rounded-full";

/** A small dot by an invite's name: solid rose when Notion edited it, hollow when it is not in Notion yet. */
export function NotionDot({ row }: { row: Pick<AdminInviteRow, "notionChanged" | "notionSyncPending"> }) {
    if (row.notionChanged) {
        return (
            <span
                role="img"
                aria-label="Changed in Notion"
                title="Edited in Notion. Review it in Notion Sync."
                className={`${dotClass} bg-rose`}
            />
        );
    }
    if (row.notionSyncPending) {
        return (
            <span
                role="img"
                aria-label="Not in Notion yet"
                title="Press Update Notion to send this change."
                className={`${dotClass} border border-rose bg-transparent`}
            />
        );
    }
    return null;
}

/** Explains the two Notion dots; sits under the table. */
export function NotionLegend() {
    return (
        <p className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-ink/70">
            <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className={`${dotClass} bg-rose`} />
                Changed in Notion
            </span>
            <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className={`${dotClass} border border-rose bg-transparent`} />
                Not in Notion yet
            </span>
        </p>
    );
}
