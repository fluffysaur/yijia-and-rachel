import { Baby, Check, ChevronDown, Church, UserPlus, Utensils } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { clsx } from "clsx";
import { useMediaQuery } from "../../../lib/useMediaQuery";
import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { dinnerMealOptions, getInviteName, getKids, type DinnerMealOption, type RsvpResponse } from "../../../types/rsvp";
import type { AdminRsvpEditState, EditableGuestRow } from "../types";
import { slotHasReply } from "../../../lib/inviteList";
import { assignKidsNames, formatKidsNames, parseKidsNames } from "../../../lib/kidsNames";
import { InvitedCheckbox, RemoveSlotButton, RemoveSlotConfirm, SlotTag } from "./inviteEditorParts";
import { controlHeightClass, controlPadYClass } from "../controlStyles";

const inputClass =
    "w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const labelClass = "text-xs font-medium uppercase tracking-[0.16em] text-taupe";
const selectClass =
    "w-full appearance-none rounded-xs border border-taupe/20 bg-white py-2 pl-3 pr-10 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const headingClass = "font-display text-2xl text-ink focus:outline-none";
const phoneQuery = "(width < 48rem)";

type Screen = { kind: "summary" } | { kind: "invite" } | { kind: "guest"; index: number };

function createEmptyRsvp(inviteGroupId: string, responderName: string): RsvpResponse {
    const now = new Date().toISOString();

    return {
        id: crypto.randomUUID(),
        inviteGroupId,
        responderName,
        generalNotes: "",
        lockedForGuestEdit: true,
        submittedAt: now,
        updatedAt: now,
    };
}

function guestLabel(guest: EditableGuestRow): string {
    return guest.customName.trim() ? `${guest.customName.trim()} (${guest.fullName})` : guest.fullName;
}

function guestSummaryLine(guest: EditableGuestRow, submitted: boolean): string {
    if (!submitted) {
        return "Awaiting RSVP";
    }

    const parts: string[] = [];
    if (guest.church) parts.push(`Church ${guest.churchAttending ? "✓" : "✗"}`);
    if (guest.dinner) parts.push(`Dinner ${guest.dinnerAttending ? "✓" : "✗"}`);
    if (guest.dinner && guest.dinnerAttending) parts.push(guest.dinnerMeal);
    if (guest.dietaryPreference.trim()) parts.push(guest.dietaryPreference.trim());

    return parts.length > 0 ? parts.join(" · ") : "Not invited to any event";
}

function SelectChevron() {
    return (
        <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink"
            size={16}
            aria-hidden="true"
        />
    );
}

function AttendToggle({
    label,
    pressed,
    onToggle,
}: {
    label: string;
    pressed: boolean;
    onToggle: () => void;
}) {
    return (
        <button
            type="button"
            aria-pressed={pressed}
            aria-label={label}
            onClick={onToggle}
            className={clsx(
                `inline-flex ${controlHeightClass} flex-1 cursor-pointer items-center justify-center gap-2 rounded-xs border px-3 ${controlPadYClass} text-sm font-medium text-ink transition disabled:cursor-not-allowed disabled:opacity-50`,
                pressed
                    ? "border-olive/60 bg-olive/10"
                    : "border-taupe/20 bg-white text-ink/70 hover:border-ink hover:bg-linen/60",
            )}
        >
            <span aria-hidden="true" className="inline-flex size-4 items-center justify-center">
                {pressed ? <Check size={16} /> : null}
            </span>
            <span aria-hidden="true">{label}</span>
            <span aria-hidden="true" className="text-xs font-normal text-ink/70">
                {pressed ? "Yes" : "No"}
            </span>
        </button>
    );
}

/** The invite with the comma-separated kids' names put on its child slots. */
function withKidsNames(row: AdminRsvpEditState, text: string): AdminRsvpEditState {
    const kids = getKids(row.editGuests).filter((guest) => !guest.removed);
    const names = assignKidsNames(
        kids.map((guest) => guest.customName),
        parseKidsNames(text),
    );
    const nameById = new Map(kids.map((guest, index) => [guest.id, names[index] ?? ""]));
    return {
        ...row,
        kidsNamesDraft: text,
        editGuests: row.editGuests.map((guest) => ({ ...guest, customName: nameById.get(guest.id) ?? guest.customName })),
    };
}

/** All the kids' names in one box ("Millie, Lexi"); each name goes to one child on the invite. */
function KidsNamesField({
    editingRow,
    setEditingRow,
}: {
    editingRow: AdminRsvpEditState;
    setEditingRow: Dispatch<SetStateAction<AdminRsvpEditState | null>>;
}) {
    const kids = getKids(editingRow.editGuests).filter((guest) => !guest.removed);
    const tooMany = parseKidsNames(editingRow.kidsNamesDraft).length > kids.length;
    // Names with no child left stay on show, so they can be cleared.
    if (kids.length === 0 && !tooMany) return null;

    const hintId = `kids-names-hint-${editingRow.id}`;
    const count = kids.length === 1 ? "1 child" : `${kids.length} children`;

    return (
        <div>
            <label className="block">
                <span className={labelClass}>Kids&apos; names</span>
                <input
                    className={`mt-2 ${inputClass}`}
                    value={editingRow.kidsNamesDraft ?? formatKidsNames(kids.map((guest) => guest.customName))}
                    placeholder="Millie, Lexi"
                    aria-describedby={hintId}
                    aria-invalid={tooMany}
                    onChange={(event) => {
                        const text = event.target.value;
                        setEditingRow((value) => (value ? withKidsNames(value, text) : value));
                    }}
                    onBlur={() => {
                        if (!tooMany) setEditingRow((value) => (value ? { ...value, kidsNamesDraft: undefined } : value));
                    }}
                />
            </label>
            <p id={hintId} className={`mt-2 text-sm ${tooMany ? "text-plum" : "text-ink/70"}`}>
                {tooMany
                    ? `There are more names than children on this invite (${count}). Add a child or remove a name.`
                    : `${count} on this invite. Separate names with commas.`}
            </p>
        </div>
    );
}

function InviteStructure({
    editingRow,
    setEditingRow,
    categories,
}: {
    editingRow: AdminRsvpEditState;
    setEditingRow: Dispatch<SetStateAction<AdminRsvpEditState | null>>;
    categories: string[];
}) {
    const listId = `invite-categories-${editingRow.id}`;
    const [confirmingSlotId, setConfirmingSlotId] = useState<string | null>(null);
    const people = editingRow.editGuests.filter((guest) => !guest.removed);
    const updateGuest = (guestId: string, changes: Partial<EditableGuestRow>) =>
        setEditingRow((value) =>
            value
                ? {
                      ...value,
                      editGuests: value.editGuests.map((guest) => (guest.id === guestId ? { ...guest, ...changes } : guest)),
                  }
                : value,
        );
    const removeSlot = (guest: EditableGuestRow) => {
        setConfirmingSlotId(null);
        setEditingRow((value) =>
            value
                ? {
                      ...value,
                      // A slot added in this edit was never saved, so it just disappears.
                      editGuests: guest.isNew
                          ? value.editGuests.filter((item) => item.id !== guest.id)
                          : value.editGuests.map((item) => (item.id === guest.id ? { ...item, removed: true } : item)),
                  }
                : value,
        );
    };
    const addSlot = (slotType: "plus_one" | "child") =>
        setEditingRow((value) => {
            if (!value) return value;
            const main = value.editGuests.find((guest) => !guest.isPlusOne);
            const next: AdminRsvpEditState = {
                ...value,
                editGuests: [
                    ...value.editGuests,
                    {
                        id: `new-${crypto.randomUUID()}`,
                        fullName: slotType === "child" ? "Child" : "Plus One",
                        isPlusOne: true,
                        slotType,
                        isNew: true,
                        customName: "",
                        church: main?.church ?? true,
                        dinner: main?.dinner ?? false,
                        churchAttending: false,
                        dinnerAttending: false,
                        dinnerMeal: dinnerMealOptions[0],
                        dietaryPreference: "",
                        remarks: "",
                        churchCheckedIn: false,
                        dinnerCheckedIn: false,
                    },
                ],
            };
            // A name typed before its child was added goes to the new child.
            return slotType === "child" && next.kidsNamesDraft !== undefined ? withKidsNames(next, next.kidsNamesDraft) : next;
        });

    return (
        <section aria-label="People" className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
                <label className="block">
                    <span className={labelClass}>Invite name</span>
                    <input
                        className={`mt-2 ${inputClass}`}
                        value={editingRow.groupName}
                        onChange={(event) =>
                            setEditingRow((value) => (value ? { ...value, groupName: event.target.value } : value))
                        }
                    />
                </label>
                <label className="block">
                    <span className={labelClass}>Category</span>
                    <input
                        className={`mt-2 ${inputClass}`}
                        list={listId}
                        value={editingRow.category ?? ""}
                        placeholder="No category"
                        onChange={(event) =>
                            setEditingRow((value) => (value ? { ...value, category: event.target.value } : value))
                        }
                    />
                    <datalist id={listId}>
                        {categories.map((category) => (
                            <option key={category} value={category} />
                        ))}
                    </datalist>
                </label>
            </div>

            <div className="rounded-xs border border-taupe/15">
                <div className="grid grid-cols-[1fr_auto_auto_2.75rem] items-center border-b border-taupe/15 bg-linen/30 pl-4 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                    <span>Person</span>
                    <span className="flex size-11 items-center justify-center" title="Church" role="img" aria-label="Church">
                        <Church size={16} aria-hidden="true" />
                    </span>
                    <span className="flex size-11 items-center justify-center" title="Dinner" role="img" aria-label="Dinner">
                        <Utensils size={16} aria-hidden="true" />
                    </span>
                    <span />
                </div>
                <ul aria-label="People on this invite">
                    {people.map((guest) => {
                        const name = guestLabel(guest);
                        return (
                            <Fragment key={guest.id}>
                                <li className="grid grid-cols-[1fr_auto_auto_2.75rem] items-center border-b border-taupe/10 pl-4 last:border-b-0">
                                    <span className="min-w-0 truncate text-ink">
                                        {guest.isPlusOne && !guest.customName.trim() ? (
                                            <span className="text-ink/50">
                                                {guest.slotType === "child" ? "Child's name" : "Guest's +1 name"}
                                            </span>
                                        ) : (
                                            name
                                        )}
                                        <SlotTag guest={guest} />
                                    </span>
                                    <InvitedCheckbox
                                        checked={guest.church}
                                        label={`Church for ${name}`}
                                        onChange={(value) => updateGuest(guest.id, { church: value })}
                                    />
                                    <InvitedCheckbox
                                        checked={guest.dinner}
                                        label={`Dinner for ${name}`}
                                        onChange={(value) => updateGuest(guest.id, { dinner: value })}
                                    />
                                    {guest.isPlusOne ? (
                                        <RemoveSlotButton
                                            slotType={guest.slotType}
                                            onClick={() =>
                                                !guest.isNew && slotHasReply(guest)
                                                    ? setConfirmingSlotId(guest.id)
                                                    : removeSlot(guest)
                                            }
                                        />
                                    ) : (
                                        <span aria-hidden="true" />
                                    )}
                                </li>
                                {confirmingSlotId === guest.id ? (
                                    <li className="border-b border-taupe/10 p-2">
                                        <RemoveSlotConfirm
                                            slotType={guest.slotType}
                                            onKeep={() => setConfirmingSlotId(null)}
                                            onRemove={() => removeSlot(guest)}
                                        />
                                    </li>
                                ) : null}
                            </Fragment>
                        );
                    })}
                </ul>
                <div className="grid grid-cols-2 divide-x divide-dashed divide-taupe/40 border-t border-dashed border-taupe/40">
                    <button
                        type="button"
                        className={`inline-flex ${controlHeightClass} cursor-pointer items-center justify-center gap-2 text-sm font-medium text-ink transition hover:bg-linen/60`}
                        onClick={() => addSlot("plus_one")}
                    >
                        <UserPlus size={16} aria-hidden="true" />
                        Add +1
                    </button>
                    <button
                        type="button"
                        className={`inline-flex ${controlHeightClass} cursor-pointer items-center justify-center gap-2 text-sm font-medium text-ink transition hover:bg-linen/60`}
                        onClick={() => addSlot("child")}
                    >
                        <Baby size={16} aria-hidden="true" />
                        Add child
                    </button>
                </div>
            </div>

            <KidsNamesField editingRow={editingRow} setEditingRow={setEditingRow} />
        </section>
    );
}

function InviteFields({
    editingRow,
    setEditingRow,
    onStatusChange,
    updateRsvp,
}: {
    editingRow: AdminRsvpEditState;
    setEditingRow: Dispatch<SetStateAction<AdminRsvpEditState | null>>;
    onStatusChange: () => void;
    updateRsvp: (changes: Partial<RsvpResponse>) => void;
}) {
    return (
        <>
            <div className="grid gap-3 md:grid-cols-2">
                <label className="block">
                    <span className={labelClass}>Invite password</span>
                    <input
                        className={`mt-2 ${inputClass}`}
                        value={editingRow.invitePassword ?? ""}
                        onChange={(event) =>
                            setEditingRow((value) =>
                                value ? { ...value, invitePassword: event.target.value } : value,
                            )
                        }
                    />
                </label>
                <label className="block">
                    <span className={labelClass}>RSVP status</span>
                    <span className="relative mt-2 block">
                        <select
                            className={selectClass}
                            value={editingRow.rsvpStatus}
                            onChange={(event) => {
                                onStatusChange();
                                setEditingRow((value) => {
                                    if (!value) return value;
                                    const rsvpStatus = event.target.value as AdminRsvpEditState["rsvpStatus"];

                                    return {
                                        ...value,
                                        rsvpStatus,
                                        rsvp:
                                            rsvpStatus === "submitted"
                                                ? (value.rsvp ?? createEmptyRsvp(value.id, value.groupName))
                                                : value.rsvp,
                                    };
                                });
                            }}
                        >
                            <option value="submitted">RSVPed</option>
                            <option value="pending">Awaiting RSVP</option>
                        </select>
                        <SelectChevron />
                    </span>
                </label>
            </div>

            {editingRow.rsvpStatus === "submitted" && editingRow.rsvp ? (
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <label className="block">
                        <span className={labelClass}>Responder name</span>
                        <input
                            className={`mt-2 ${inputClass}`}
                            value={editingRow.rsvp.responderName}
                            onChange={(event) => updateRsvp({ responderName: event.target.value })}
                        />
                    </label>
                    <label className="block">
                        <span className={labelClass}>Guest RSVP remarks</span>
                        <input
                            className={`mt-2 ${inputClass}`}
                            value={editingRow.rsvp.generalNotes}
                            onChange={(event) => updateRsvp({ generalNotes: event.target.value })}
                            placeholder="Optional"
                        />
                    </label>
                </div>
            ) : null}
        </>
    );
}

function NotesField({
    editingRow,
    setEditingRow,
}: {
    editingRow: AdminRsvpEditState;
    setEditingRow: Dispatch<SetStateAction<AdminRsvpEditState | null>>;
}) {
    return (
        <label className="mt-4 block">
            <span className={labelClass}>Internal notes</span>
            <textarea
                className="mt-2 min-h-20 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                value={editingRow.notes ?? ""}
                onChange={(event) =>
                    setEditingRow((value) => (value ? { ...value, notes: event.target.value } : value))
                }
                placeholder="Optional"
            />
        </label>
    );
}

function GuestCard({
    guest,
    submitted,
    updateGuest,
}: {
    guest: EditableGuestRow;
    submitted: boolean;
    updateGuest: (guestId: string, changes: Partial<EditableGuestRow>) => void;
}) {
    return (
        <div className="space-y-3 rounded-xs border border-taupe/15 bg-linen/30 p-4">
            <div className="grid gap-3 md:grid-cols-2 md:items-end">
                <div>
                    <p className="font-medium text-ink">{guestLabel(guest)}</p>
                    <p className="mt-1 text-sm text-ink/70">
                        Invited to{" "}
                        {[guest.church && "church", guest.dinner && "dinner"].filter(Boolean).join(" and ") ||
                            "no events"}
                    </p>
                </div>

                <label className="block">
                    <span className={labelClass}>Admin remarks</span>
                    <input
                        className={`mt-2 ${inputClass}`}
                        value={guest.remarks}
                        onChange={(event) => updateGuest(guest.id, { remarks: event.target.value })}
                        placeholder="Optional"
                    />
                </label>
            </div>

            {submitted ? (
                <div className="space-y-3 border-t border-taupe/15 pt-3">
                    {guest.church || guest.dinner ? (
                        <div className="space-y-2">
                            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                Attending
                            </span>
                            <div className="flex gap-2">
                                {guest.church ? (
                                    <AttendToggle
                                        label="Church"
                                        pressed={guest.churchAttending}
                                        onToggle={() =>
                                            updateGuest(guest.id, { churchAttending: !guest.churchAttending })
                                        }
                                    />
                                ) : null}
                                {guest.dinner ? (
                                    <AttendToggle
                                        label="Dinner"
                                        pressed={guest.dinnerAttending}
                                        onToggle={() =>
                                            updateGuest(guest.id, { dinnerAttending: !guest.dinnerAttending })
                                        }
                                    />
                                ) : null}
                            </div>
                        </div>
                    ) : null}

                    {guest.churchAttending || guest.dinnerAttending || guest.isPlusOne ? (
                        <div className="grid gap-3 md:grid-cols-3">
                            {guest.isPlusOne ? (
                                <label className="block">
                                    <span className={labelClass}>{guest.slotType === "child" ? "Child's name" : "+1 Custom name"}</span>
                                    <input
                                        className={`mt-2 ${inputClass}`}
                                        value={guest.customName}
                                        onChange={(event) =>
                                            updateGuest(guest.id, { customName: event.target.value })
                                        }
                                        placeholder={guest.slotType === "child" ? "Child's name" : "Guest's +1 name"}
                                    />
                                </label>
                            ) : null}

                            {guest.dinnerAttending ? (
                                <label className="block">
                                    <span className={labelClass}>Dinner meal</span>
                                    <span className="relative mt-2 block">
                                        <select
                                            className={selectClass}
                                            value={guest.dinnerMeal}
                                            onChange={(event) =>
                                                updateGuest(guest.id, {
                                                    dinnerMeal: event.target.value as DinnerMealOption,
                                                })
                                            }
                                        >
                                            {dinnerMealOptions.map((option) => (
                                                <option key={option} value={option}>
                                                    {option}
                                                </option>
                                            ))}
                                        </select>
                                        <SelectChevron />
                                    </span>
                                </label>
                            ) : null}

                            {guest.churchAttending || guest.dinnerAttending ? (
                                <label className="block">
                                    <span className={labelClass}>Dietary preference</span>
                                    <input
                                        className={`mt-2 ${inputClass}`}
                                        value={guest.dietaryPreference}
                                        onChange={(event) =>
                                            updateGuest(guest.id, { dietaryPreference: event.target.value })
                                        }
                                        placeholder="Optional"
                                    />
                                </label>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}

export function EditRsvpModal({
    open,
    editingRow,
    setEditingRow,
    saving,
    saveError = null,
    onSave,
    onClose,
    categories = [],
    removing = false,
    onRemove,
}: {
    open: boolean;
    editingRow: AdminRsvpEditState | null;
    setEditingRow: Dispatch<SetStateAction<AdminRsvpEditState | null>>;
    saving: boolean;
    saveError?: string | null;
    onSave: () => void;
    onClose: () => void;
    /** Existing category names offered as autocomplete. */
    categories?: string[];
    removing?: boolean;
    /** Removes the whole invite (and archives its Notion pages). */
    onRemove?: () => void;
}) {
    const [confirmingDeleteRsvp, setConfirmingDeleteRsvp] = useState(false);
    const [confirmingRemove, setConfirmingRemove] = useState(false);
    const [screen, setScreen] = useState<Screen>({ kind: "summary" });
    const isPhone = useMediaQuery(phoneQuery);
    const rootRef = useRef<HTMLDivElement>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const returnTargetRef = useRef<string | null>(null);
    const navigatedRef = useRef(false);

    const hasExistingRsvp = editingRow ? (editingRow.hasExistingRsvp ?? Boolean(editingRow.rsvp)) : false;
    const willDeleteExistingRsvp = Boolean(
        editingRow && hasExistingRsvp && editingRow.rsvpStatus === "pending",
    );
    const showDeleteConfirmation = confirmingDeleteRsvp && willDeleteExistingRsvp;

    useEffect(() => {
        setConfirmingDeleteRsvp(false);
        setConfirmingRemove(false);
        setScreen({ kind: "summary" });
        navigatedRef.current = false;
        returnTargetRef.current = null;
    }, [open, editingRow?.id]);

    useEffect(() => {
        if (saveError) {
            setConfirmingDeleteRsvp(false);
            // Errors live on the summary, next to Save.
            setScreen({ kind: "summary" });
        }
    }, [saveError]);

    // Move focus to the new screen's heading, or back to the Edit button we left from.
    useEffect(() => {
        if (!navigatedRef.current) {
            return;
        }

        const returnTarget = returnTargetRef.current;
        if (screen.kind === "summary" && returnTarget) {
            returnTargetRef.current = null;
            const button = Array.from(
                rootRef.current?.querySelectorAll<HTMLElement>("[data-edit-target]") ?? [],
            ).find((element) => element.dataset.editTarget === returnTarget);
            if (button) {
                button.focus();
                return;
            }
        }

        headingRef.current?.focus();
    }, [screen]);

    const handleClose = () => {
        setConfirmingDeleteRsvp(false);
        setConfirmingRemove(false);
        onClose();
    };

    const handleSaveClick = () => {
        if (willDeleteExistingRsvp) {
            setConfirmingDeleteRsvp(true);
            return;
        }
        onSave();
    };

    const handleConfirmDeleteSave = () => {
        setConfirmingDeleteRsvp(false);
        onSave();
    };

    const goTo = (next: Screen, returnTo?: string) => {
        navigatedRef.current = true;
        returnTargetRef.current = returnTo ?? null;
        setScreen(next);
    };

    const updateGuest = (guestId: string, changes: Partial<EditableGuestRow>) => {
        setEditingRow((value) =>
            value
                ? {
                      ...value,
                      editGuests: value.editGuests.map((guest) =>
                          guest.id === guestId ? { ...guest, ...changes } : guest,
                      ),
                  }
                : value,
        );
    };

    const updateRsvp = (changes: Partial<RsvpResponse>) => {
        setEditingRow((value) =>
            value?.rsvp
                ? {
                      ...value,
                      rsvp: { ...value.rsvp, ...changes },
                  }
                : value,
        );
    };

    const submitted = editingRow?.rsvpStatus === "submitted";
    const guests = (editingRow?.editGuests ?? []).filter((guest) => !guest.removed);
    const guestScreen = screen.kind === "guest" ? (guests[screen.index] ?? null) : null;
    const onSubScreen = isPhone && screen.kind !== "summary";
    const doneTarget = guestScreen?.id ?? "invite";

    const footer = editingRow ? (
        onSubScreen ? (
            <Button type="button" className="w-full" onClick={() => goTo({ kind: "summary" }, doneTarget)}>
                Done
            </Button>
        ) : (
            <>
                {saveError ? (
                    <div
                        role="alert"
                        className="mb-3 rounded-xs border border-plum/30 bg-bloom-blush p-4 text-base leading-relaxed text-ink"
                    >
                        {saveError}
                    </div>
                ) : null}

                {confirmingRemove ? (
                    <div className="rounded-xs border border-plum/30 bg-bloom-blush p-4" role="status">
                        <p className="font-display text-xl text-ink">Remove this invite?</p>
                        <p className="mt-1 text-base leading-relaxed text-ink/80">
                            Notion pages are archived and can be restored for 30 days.
                        </p>
                        <div className="mt-4 flex flex-wrap gap-2">
                            <Button type="button" variant="secondary" onClick={() => setConfirmingRemove(false)} disabled={removing}>
                                Keep
                            </Button>
                            <Button type="button" variant="danger" onClick={() => onRemove?.()} disabled={removing}>
                                {removing ? "Removing..." : "Remove invite"}
                            </Button>
                        </div>
                    </div>
                ) : showDeleteConfirmation ? (
                    <div className="rounded-xs border border-plum/20 bg-bloom-blush p-4" role="status">
                        <p className="font-display text-xl text-ink">Delete existing RSVP?</p>
                        <p className="mt-1 text-base leading-relaxed text-ink/80">
                            {`Saving this invite as Awaiting RSVP will delete the guest's reply${
                                editingRow.rsvp?.responderName ? ` from ${editingRow.rsvp.responderName}` : ""
                            }, including their attendance, meal, and dietary choices.`}
                        </p>
                        <div className="mt-4 flex flex-wrap gap-2">
                            <Button type="button" onClick={handleConfirmDeleteSave} disabled={saving}>
                                {saving ? "Saving..." : "Delete reply & save"}
                            </Button>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setConfirmingDeleteRsvp(false)}
                                disabled={saving}
                            >
                                Cancel
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            className="flex-1 md:flex-none"
                            onClick={handleSaveClick}
                            disabled={saving}
                        >
                            {saving ? "Saving..." : "Save"}
                        </Button>
                        <Button
                            type="button"
                            variant="secondary"
                            className="flex-1 md:flex-none"
                            onClick={handleClose}
                            disabled={saving}
                        >
                            Cancel
                        </Button>
                        {onRemove ? (
                            <Button
                                type="button"
                                variant="danger"
                                className="w-full md:ml-auto md:w-auto"
                                onClick={() => setConfirmingRemove(true)}
                                disabled={saving}
                            >
                                Remove
                            </Button>
                        ) : null}
                    </div>
                )}
            </>
        )
    ) : null;

    const renderPhoneBody = (row: AdminRsvpEditState) => {
        if (screen.kind === "invite") {
            return (
                <>
                    <h3 ref={headingRef} tabIndex={-1} className={`mb-4 ${headingClass}`}>
                        Invite details
                    </h3>
                    <InviteFields
                        editingRow={row}
                        setEditingRow={setEditingRow}
                        onStatusChange={() => setConfirmingDeleteRsvp(false)}
                        updateRsvp={updateRsvp}
                    />
                    <NotesField editingRow={row} setEditingRow={setEditingRow} />
                </>
            );
        }

        if (screen.kind === "guest" && guestScreen) {
            const previous = guests[screen.index - 1];
            const next = guests[screen.index + 1];

            return (
                <>
                    <h3 ref={headingRef} tabIndex={-1} className={headingClass}>
                        {`Guest ${screen.index + 1} of ${guests.length}`}
                    </h3>
                    <div className="mt-4">
                        <GuestCard guest={guestScreen} submitted={submitted} updateGuest={updateGuest} />
                    </div>
                    <div className="mt-4 grid gap-2">
                        {previous ? (
                            <Button
                                type="button"
                                variant="secondary"
                                className="justify-start px-3"
                                onClick={() => goTo({ kind: "guest", index: screen.index - 1 })}
                            >
                                <span aria-hidden="true">←</span>
                                <span className="truncate">{previous.fullName}</span>
                            </Button>
                        ) : null}
                        {next ? (
                            <Button
                                type="button"
                                variant="secondary"
                                className="justify-end px-3"
                                onClick={() => goTo({ kind: "guest", index: screen.index + 1 })}
                            >
                                <span className="truncate">{next.fullName}</span>
                                <span aria-hidden="true">→</span>
                            </Button>
                        ) : null}
                    </div>
                </>
            );
        }

        return (
            <>
                <h3 ref={headingRef} tabIndex={-1} className={`mb-4 ${headingClass}`}>
                    Review invite
                </h3>
                <div className="flex items-center justify-between gap-3 rounded-xs border border-taupe/15 bg-linen/30 p-4">
                    <div className="min-w-0">
                        <p className="font-display text-xl text-ink">{getInviteName(row)}</p>
                        <p className="mt-1 text-sm text-ink/70">{submitted ? "RSVPed" : "Awaiting RSVP"}</p>
                    </div>
                    <Button
                        type="button"
                        variant="secondary"
                        className="shrink-0 px-4"
                        data-edit-target="invite"
                        aria-label={`Edit invite ${getInviteName(row)}`}
                        onClick={() => goTo({ kind: "invite" })}
                    >
                        Edit
                    </Button>
                </div>

                <div className="mt-4">
                    <InviteStructure editingRow={row} setEditingRow={setEditingRow} categories={categories} />
                </div>

                <ul className="mt-3 space-y-3" aria-label="Guests">
                    {guests.map((guest, index) => (
                        <li
                            key={guest.id}
                            className="flex items-center justify-between gap-3 rounded-xs border border-taupe/15 bg-linen/30 p-4"
                        >
                            <div className="min-w-0">
                                <p className="font-medium text-ink">{guestLabel(guest)}</p>
                                <p className="mt-1 text-sm text-ink/70">{guestSummaryLine(guest, submitted)}</p>
                            </div>
                            <Button
                                type="button"
                                variant="secondary"
                                className="shrink-0 px-4"
                                data-edit-target={guest.id}
                                aria-label={`Edit ${guestLabel(guest)}`}
                                onClick={() => goTo({ kind: "guest", index })}
                            >
                                Edit
                            </Button>
                        </li>
                    ))}
                </ul>
            </>
        );
    };

    return (
        <FadeModal
            open={open && Boolean(editingRow)}
            title="Edit Invite & RSVP"
            onClose={handleClose}
            closeDisabled={saving}
            sheet
            footer={footer}
        >
            {editingRow ? (
                <div ref={rootRef}>
                    <fieldset className="contents" disabled={saving || showDeleteConfirmation}>
                        {isPhone ? (
                            renderPhoneBody(editingRow)
                        ) : (
                            <>
                                <p className="mb-4 font-display text-2xl text-ink">{getInviteName(editingRow)}</p>
                                <InviteFields
                                    editingRow={editingRow}
                                    setEditingRow={setEditingRow}
                                    onStatusChange={() => setConfirmingDeleteRsvp(false)}
                                    updateRsvp={updateRsvp}
                                />

                                <div className="mt-6">
                                    <h3 className="mb-3 font-display text-2xl text-ink">People</h3>
                                    <InviteStructure
                                        editingRow={editingRow}
                                        setEditingRow={setEditingRow}
                                        categories={categories}
                                    />
                                </div>

                                <div className="mt-6 space-y-3">
                                    <h3 className="font-display text-2xl text-ink">Guests &amp; Attendance</h3>

                                    <div className="space-y-3">
                                        {guests.map((guest) => (
                                            <GuestCard
                                                key={guest.id}
                                                guest={guest}
                                                submitted={submitted}
                                                updateGuest={updateGuest}
                                            />
                                        ))}
                                    </div>
                                </div>

                                <NotesField editingRow={editingRow} setEditingRow={setEditingRow} />
                            </>
                        )}
                    </fieldset>
                </div>
            ) : null}
        </FadeModal>
    );
}
