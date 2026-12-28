import { Check, Church, Circle, Clock, Plus, Utensils, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "../../Button";
import { getKids, type InviteGroup, type InviteGuest } from "../../../types/rsvp";
import { formatKidsNames } from "../../../lib/kidsNames";
import {
    getTableStatus,
    inviteStatusLabels,
    tableStatusLabels,
    type InviteStatusKind,
    type TableStatusKind,
} from "../../../lib/inviteStatus";
import type { AdminInviteRow } from "../types";
import { cardLabelClass, cardValueClass } from "./tableStyles";
import { controlHeightClass, controlPadYClass, iconControlClass } from "../controlStyles";

type TagTone = "neutral" | "apricot" | "olive";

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

const tagToneClass: Record<TagTone, string> = {
    neutral: "border-taupe/30 bg-white/80 text-ink/70",
    apricot: "border-apricot/30 bg-blush text-apricot",
    olive: "border-olive/40 bg-olive/10 text-ink",
};

/** Small hairline tag (+1, Child, Mixed, Has RSVP, Arrived, Pending) in the admin table text size, sentence case. */
export function TableTag({ tone = "neutral", className = "", ...props }: { tone?: TagTone } & ComponentProps<"span">) {
    return (
        <span
            className={`inline-block shrink-0 rounded-xs border px-2 text-table font-medium ${tagToneClass[tone]} ${className}`}
            {...props}
        />
    );
}

/** Marks an invite where a guest suggested how their name should be written, until an admin settles it. */
export function NameFixBadge({ row }: { row: { guests: Pick<InviteGuest, "suggestedName">[] } }) {
    if (!row.guests.some((guest) => guest.suggestedName)) return null;
    return <TableTag tone="olive">Name fix</TableTag>;
}

/** The named kids of an invite ("Millie, Lexi") beside its name; nothing when none are named. */
export function KidsNames({ row, className = "" }: { row: Pick<InviteGroup, "guests">; className?: string }) {
    const names = formatKidsNames(getKids(row.guests).map((guest) => guest.customName));
    if (!names) return null;
    return (
        <span className={`text-table text-ink/70 ${className}`} title={`Kids: ${names}`}>
            Kids: {names}
        </span>
    );
}

/** Tag marking a +1 or child slot, the same wherever a name is shown. */
export function SlotTag({
    guest,
    className = "ml-2",
}: {
    guest: Pick<InviteGuest, "slotType" | "isPlusOne">;
    className?: string;
}) {
    if (!guest.isPlusOne) return null;
    return (
        <TableTag tone="apricot" className={className}>
            {guest.slotType === "child" ? "Child" : "+1"}
        </TableTag>
    );
}

/** A label and its value on a phone card, with the label left and the value right. */
export function CardField({
    label,
    children,
    center = false,
}: {
    label: string;
    children: ReactNode;
    center?: boolean;
}) {
    return (
        <div className={`flex justify-between gap-3 ${center ? "items-center" : "items-baseline"}`}>
            <dt className={cardLabelClass}>{label}</dt>
            <dd className={cardValueClass}>{children}</dd>
        </div>
    );
}

const dotClass = "inline-block size-2 shrink-0 rounded-full";

const statusDotClass: Record<InviteStatusKind, string> = {
    rsvped: "bg-olive-mid",
    declined: "bg-plum",
    partial: "bg-bloom-coral",
    invited: "bg-taupe",
    notInvited: "border border-taupe bg-transparent",
};

/** A status word with its dot, so colour is never the only cue. */
export function StatusLabel({
    kind,
    label = inviteStatusLabels[kind],
    title,
}: {
    kind: InviteStatusKind;
    label?: string;
    title?: string;
}) {
    return (
        <span className="inline-flex items-center gap-2 text-table text-ink/80" title={title}>
            <span aria-hidden="true" className={`${dotClass} ${statusDotClass[kind]}`} />
            {label}
        </span>
    );
}

/** Quiet text link at the foot of a category that opens the inline name field. */
export function AddInviteLink({ category, onAdd }: { category: string; onAdd: () => void }) {
    return (
        <button
            type="button"
            onClick={onAdd}
            className={`inline-flex ${controlHeightClass} cursor-pointer items-center gap-2 text-table text-ink/70 transition hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
        >
            <Plus size={16} aria-hidden="true" />
            {`Add invite to ${category}`}
        </button>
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
                className={`${controlHeightClass} min-w-0 basis-full rounded-xs border border-taupe/20 bg-white px-3 ${controlPadYClass} text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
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
    alignEnd = false,
}: {
    checked: boolean;
    label: string;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    /** Puts the box on the right edge of its target, under a right-aligned number column. */
    alignEnd?: boolean;
}) {
    return (
        <label className={`inline-flex ${iconControlClass} cursor-pointer items-center ${alignEnd ? "justify-end" : "justify-center"}`}>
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
export function NotInvitedTag({ onClick, className = "" }: { onClick: () => void; className?: string }) {
    return (
        <button
            type="button"
            className={`inline-flex ${controlHeightClass} cursor-pointer items-center gap-2 text-ink/80 transition hover:text-ink ${className}`}
            onClick={onClick}
        >
            <span aria-hidden="true" className={`${dotClass} ${statusDotClass.notInvited}`} />
            <span className="text-table underline decoration-taupe/40 underline-offset-4">{inviteStatusLabels.notInvited}</span>
        </button>
    );
}

/** Marks an invite Notion edited (or a push held back by that edit) until the Notion Sync review settles it. */
export function NotionChangedTag() {
    return (
        <span
            className="inline-flex items-center gap-2 text-table text-apricot"
            title="Edited in Notion. Open ⋯ › Review Notion edits."
        >
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-apricot" />
            Notion changed
        </span>
    );
}

/** Marks an invite whose changes are waiting for "Update Notion". */
export function NotionWaitingTag() {
    return (
        <span className="text-table text-ink/70" title="Press Update Notion to send this change.">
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
            className={`inline-flex ${iconControlClass} shrink-0 cursor-pointer items-center justify-center text-ink/60 transition hover:text-plum focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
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
        <div className="rounded-xs border border-plum/30 bg-bloom-blush p-4" role="status">
            <p className="text-base leading-relaxed text-ink">
                {`This ${slotType === "child" ? "child" : "+1"} has a name or a reply. Removing them deletes it.`}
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

const statusIcons: Record<TableStatusKind, { icon: LucideIcon; className: string }> = {
    replied: { icon: Check, className: "text-olive" },
    waiting: { icon: Clock, className: "text-taupe" },
    notInvited: { icon: Circle, className: "text-taupe" },
};

/** The invite's status as one icon (Replied, Waiting, Not invited), always with its word as a label and tooltip. */
export function StatusIcon({ status }: { status: TableStatusKind }) {
    const { icon: Icon, className } = statusIcons[status];
    const label = tableStatusLabels[status];
    return (
        <span role="img" aria-label={label} title={label} className={`inline-flex size-4 items-center justify-center ${className}`}>
            <Icon size={16} aria-hidden="true" />
        </span>
    );
}

/** Status of an invite in the table: an icon, and for "Not invited" a 44px button that opens the invite message. */
export function InviteStatusCell({
    row,
    onInviteMessage,
}: {
    row: Pick<AdminInviteRow, "rsvp" | "invitedAt" | "guests">;
    onInviteMessage?: () => void;
}) {
    const status = getTableStatus(row);
    if (status === "notInvited" && onInviteMessage) {
        const label = "Not invited: send the invite message";
        return (
            <button
                type="button"
                aria-label={label}
                title={label}
                onClick={onInviteMessage}
                className={`inline-flex ${iconControlClass} cursor-pointer items-center justify-center text-taupe transition hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink`}
            >
                <Circle size={16} aria-hidden="true" />
            </button>
        );
    }
    return (
        <span className={`inline-flex ${iconControlClass} items-center justify-center`}>
            <StatusIcon status={status} />
        </span>
    );
}

/** A small dot by an invite's name: solid apricot when Notion edited it, hollow when it is not in Notion yet. */
export function NotionDot({ row }: { row: Pick<AdminInviteRow, "notionChanged" | "notionSyncPending"> }) {
    if (row.notionChanged) {
        return (
            <span
                role="img"
                aria-label="Changed in Notion"
                title="Edited in Notion. Open ⋯ › Review Notion edits."
                className={`${dotClass} bg-apricot`}
            />
        );
    }
    if (row.notionSyncPending) {
        return (
            <span
                role="img"
                aria-label="Not in Notion yet"
                title="Press Update Notion to send this change."
                className={`${dotClass} border border-apricot bg-transparent`}
            />
        );
    }
    return null;
}

/** Explains the status icons and the Church and Dinner column icons; sits under the table and the phone list. */
export function InviteLegend() {
    const item = "inline-flex items-center gap-2";
    return (
        <ul aria-label="Legend" className="flex flex-wrap items-center gap-x-6 gap-y-1 text-table text-ink/70">
            {(["replied", "waiting", "notInvited"] as const).map((status) => (
                <li key={status} className={item}>
                    <StatusIcon status={status} />
                    {tableStatusLabels[status]}
                </li>
            ))}
            <li className={item}>
                <Church size={16} aria-hidden="true" />
                Church
            </li>
            <li className={item}>
                <Utensils size={16} aria-hidden="true" />
                Dinner
            </li>
        </ul>
    );
}
