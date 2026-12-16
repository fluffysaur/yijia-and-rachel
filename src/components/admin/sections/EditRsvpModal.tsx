import { ChevronDown } from "lucide-react";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { dinnerMealOptions, getInviteName, type DinnerMealOption, type RsvpResponse } from "../../../types/rsvp";
import type { AdminRsvpEditState, EditableGuestRow } from "../types";

const inputClass =
    "w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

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

export function EditRsvpModal({
    open,
    editingRow,
    setEditingRow,
    saving,
    saveError = null,
    onSave,
    onClose,
}: {
    open: boolean;
    editingRow: AdminRsvpEditState | null;
    setEditingRow: Dispatch<SetStateAction<AdminRsvpEditState | null>>;
    saving: boolean;
    saveError?: string | null;
    onSave: () => void;
    onClose: () => void;
}) {
    const [confirmingDeleteRsvp, setConfirmingDeleteRsvp] = useState(false);

    const hasExistingRsvp = editingRow ? (editingRow.hasExistingRsvp ?? Boolean(editingRow.rsvp)) : false;
    const willDeleteExistingRsvp = Boolean(
        editingRow && hasExistingRsvp && editingRow.rsvpStatus === "pending",
    );
    const showDeleteConfirmation = confirmingDeleteRsvp && willDeleteExistingRsvp;

    useEffect(() => {
        setConfirmingDeleteRsvp(false);
    }, [open, editingRow?.id]);

    useEffect(() => {
        if (saveError) {
            setConfirmingDeleteRsvp(false);
        }
    }, [saveError]);

    const handleClose = () => {
        setConfirmingDeleteRsvp(false);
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

    return (
        <FadeModal
            open={open && Boolean(editingRow)}
            title="Edit Invite & RSVP"
            onClose={handleClose}
            closeDisabled={saving}
        >
            {editingRow ? (
                <>
                    <fieldset className="contents" disabled={saving || showDeleteConfirmation}>
                        <p className="mb-4 font-display text-2xl text-ink">{getInviteName(editingRow)}</p>
                        <div className="grid gap-3 md:grid-cols-2">
                            <label className="block">
                                <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                                    Invite password
                                </span>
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
                                <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                                    RSVP status
                                </span>
                                <span className="relative mt-2 block">
                                    <select
                                        className="w-full appearance-none rounded-xs border border-taupe/20 bg-white py-2 pl-3 pr-10 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                                        value={editingRow.rsvpStatus}
                                        onChange={(event) => {
                                            setConfirmingDeleteRsvp(false);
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
                                    <ChevronDown
                                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink"
                                        size={16}
                                        aria-hidden="true"
                                    />
                                </span>
                            </label>
                        </div>

                        {editingRow.rsvpStatus === "submitted" && editingRow.rsvp ? (
                            <div className="mt-4 grid gap-3 md:grid-cols-2">
                                <label className="block">
                                    <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                                        Responder name
                                    </span>
                                    <input
                                        className={`mt-2 ${inputClass}`}
                                        value={editingRow.rsvp.responderName}
                                        onChange={(event) => updateRsvp({ responderName: event.target.value })}
                                    />
                                </label>
                                <label className="block">
                                    <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                                        Guest RSVP remarks
                                    </span>
                                    <input
                                        className={`mt-2 ${inputClass}`}
                                        value={editingRow.rsvp.generalNotes}
                                        onChange={(event) => updateRsvp({ generalNotes: event.target.value })}
                                        placeholder="Optional"
                                    />
                                </label>
                            </div>
                        ) : null}

                        <div className="mt-6 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="font-display text-2xl text-ink">Guests &amp; Attendance</h3>
                                <p className="text-sm text-ink/70">
                                    Names, guests, and invites come from Notion. Edit them there, then sync.
                                </p>
                            </div>

                            <div className="space-y-3">
                                {editingRow.editGuests.map((guest) => (
                                    <div
                                        key={guest.id}
                                        className="rounded-xs border border-taupe/15 bg-cream/30 p-4 space-y-3"
                                    >
                                        <div className="grid gap-3 md:grid-cols-2 md:items-end">
                                            <div>
                                                <p className="font-medium text-ink">
                                                    {guest.customName.trim()
                                                        ? `${guest.customName.trim()} (${guest.fullName})`
                                                        : guest.fullName}
                                                </p>
                                                <p className="mt-1 text-sm text-ink/70">
                                                    Invited to{" "}
                                                    {[guest.church && "church", guest.dinner && "dinner"]
                                                        .filter(Boolean)
                                                        .join(" and ") || "no events"}
                                                </p>
                                            </div>

                                            <label className="block">
                                                <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                                                    Admin remarks
                                                </span>
                                                <input
                                                    className={`mt-2 ${inputClass}`}
                                                    value={guest.remarks}
                                                    onChange={(event) =>
                                                        updateGuest(guest.id, { remarks: event.target.value })
                                                    }
                                                    placeholder="Optional"
                                                />
                                            </label>
                                        </div>

                                        {editingRow.rsvpStatus === "submitted" ? (
                                            <div className="border-t border-taupe/15 pt-3 space-y-3">
                                                <div className="flex flex-wrap items-center gap-4 text-sm">
                                                    <span className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                                                        Attending:
                                                    </span>
                                                    {guest.church ? (
                                                        <label className="flex cursor-pointer items-center gap-2 text-ink">
                                                            <input
                                                                className="size-4 accent-sage"
                                                                type="checkbox"
                                                                checked={guest.churchAttending}
                                                                onChange={(event) =>
                                                                    updateGuest(guest.id, {
                                                                        churchAttending: event.target.checked,
                                                                    })
                                                                }
                                                            />
                                                            <span>Church</span>
                                                        </label>
                                                    ) : null}
                                                    {guest.dinner ? (
                                                        <label className="flex cursor-pointer items-center gap-2 text-ink">
                                                            <input
                                                                className="size-4 accent-sage"
                                                                type="checkbox"
                                                                checked={guest.dinnerAttending}
                                                                onChange={(event) =>
                                                                    updateGuest(guest.id, {
                                                                        dinnerAttending: event.target.checked,
                                                                    })
                                                                }
                                                            />
                                                            <span>Dinner</span>
                                                        </label>
                                                    ) : null}
                                                </div>

                                                {(guest.churchAttending || guest.dinnerAttending || guest.isPlusOne) ? (
                                                    <div className="grid gap-3 md:grid-cols-3">
                                                        {guest.isPlusOne ? (
                                                            <label className="block">
                                                                <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                                                                    +1 Custom name
                                                                </span>
                                                                <input
                                                                    className={`mt-2 ${inputClass}`}
                                                                    value={guest.customName}
                                                                    onChange={(event) =>
                                                                        updateGuest(guest.id, {
                                                                            customName: event.target.value,
                                                                        })
                                                                    }
                                                                    placeholder="Guest's +1 name"
                                                                />
                                                            </label>
                                                        ) : null}

                                                        {guest.dinnerAttending ? (
                                                            <label className="block">
                                                                <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                                                                    Dinner meal
                                                                </span>
                                                                <span className="relative mt-2 block">
                                                                    <select
                                                                        className="w-full appearance-none rounded-xs border border-taupe/20 bg-white py-2 pl-3 pr-10 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                                                                        value={guest.dinnerMeal}
                                                                        onChange={(event) =>
                                                                            updateGuest(guest.id, {
                                                                                dinnerMeal: event.target
                                                                                    .value as DinnerMealOption,
                                                                            })
                                                                        }
                                                                    >
                                                                        {dinnerMealOptions.map((option) => (
                                                                            <option key={option} value={option}>
                                                                                {option}
                                                                            </option>
                                                                        ))}
                                                                    </select>
                                                                    <ChevronDown
                                                                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink"
                                                                        size={16}
                                                                        aria-hidden="true"
                                                                    />
                                                                </span>
                                                            </label>
                                                        ) : null}

                                                        {(guest.churchAttending || guest.dinnerAttending) ? (
                                                            <label className="block">
                                                                <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                                                                    Dietary preference
                                                                </span>
                                                                <input
                                                                    className={`mt-2 ${inputClass}`}
                                                                    value={guest.dietaryPreference}
                                                                    onChange={(event) =>
                                                                        updateGuest(guest.id, {
                                                                            dietaryPreference: event.target.value,
                                                                        })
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
                                ))}
                            </div>
                        </div>

                        <label className="mt-4 block">
                            <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                                Internal notes
                            </span>
                            <textarea
                                className="mt-2 min-h-20 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                                value={editingRow.notes ?? ""}
                                onChange={(event) =>
                                    setEditingRow((value) => (value ? { ...value, notes: event.target.value } : value))
                                }
                                placeholder="Optional"
                            />
                        </label>
                    </fieldset>

                    {saveError ? (
                        <div
                            role="alert"
                            className="mt-5 rounded-xs border border-rose/30 bg-rose/10 p-4 text-base leading-relaxed text-ink"
                        >
                            {saveError}
                        </div>
                    ) : null}

                    {showDeleteConfirmation ? (
                        <div className="mt-5 rounded-xs border border-rose/20 bg-rose/5 p-4" role="status">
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
                        <div className="mt-5 flex gap-2">
                            <Button type="button" onClick={handleSaveClick} disabled={saving}>
                                {saving ? "Saving..." : "Save changes"}
                            </Button>
                            <Button type="button" variant="secondary" onClick={handleClose} disabled={saving}>
                                Cancel
                            </Button>
                        </div>
                    )}
                </>
            ) : null}
        </FadeModal>
    );
}
