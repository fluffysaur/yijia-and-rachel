import { ChevronDown, Plus, Trash2, UserPlus } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { dinnerMealOptions, type DinnerMealOption, type RsvpResponse } from "../../../types/rsvp";
import { createNewInviteGuestRow } from "../createNewInviteGuestRow";
import type { AdminRsvpEditState, NewInviteGuestRow } from "../types";

const inputClass =
    "w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none";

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
    onSave,
    onClose,
}: {
    open: boolean;
    editingRow: AdminRsvpEditState | null;
    setEditingRow: Dispatch<SetStateAction<AdminRsvpEditState | null>>;
    saving: boolean;
    onSave: () => void;
    onClose: () => void;
}) {
    const updateGuest = (guestId: string, changes: Partial<NewInviteGuestRow>) => {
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

    // Groups synced from Notion keep their name, guest list and invites; edit those in Notion.
    const notionManaged = Boolean(editingRow?.notionGroupKey);
    const isGuestLocked = (guest: NewInviteGuestRow) => notionManaged && Boolean(guest.notionPageId);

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
            onClose={onClose}
            closeDisabled={saving}
        >
            {editingRow ? (
                <>
                    <fieldset className="contents" disabled={saving}>
                        <div className="grid gap-3 md:grid-cols-[1fr_14rem_13rem]">
                            <label className="block">
                                <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                                    Group name
                                </span>
                                <input
                                    className={`mt-2 ${inputClass} disabled:cursor-not-allowed disabled:bg-cream/60 disabled:text-ink/70`}
                                    value={editingRow.groupName}
                                    disabled={notionManaged}
                                    onChange={(event) =>
                                        setEditingRow((value) =>
                                            value ? { ...value, groupName: event.target.value } : value,
                                        )
                                    }
                                />
                            </label>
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
                                        className="w-full appearance-none rounded-xs border border-taupe/20 bg-white py-2 pl-3 pr-10 text-ink focus:border-ink focus:outline-none"
                                        value={editingRow.rsvpStatus}
                                        onChange={(event) =>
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
                                            })
                                        }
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
                                {notionManaged ? (
                                    <p className="text-sm text-ink/70">
                                        Names, guests, and invites come from Notion. Edit them there, then sync.
                                    </p>
                                ) : null}
                                <div className={notionManaged ? "hidden" : "flex flex-wrap gap-2"}>
                                    <button
                                        className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xs border border-taupe/30 bg-white px-3 py-2 text-control font-medium uppercase tracking-[0.14em] text-ink transition hover:border-ink hover:bg-cream"
                                        type="button"
                                        onClick={() =>
                                            setEditingRow((value) =>
                                                value
                                                    ? {
                                                          ...value,
                                                          editGuests: [...value.editGuests, createNewInviteGuestRow()],
                                                      }
                                                    : value,
                                            )
                                        }
                                    >
                                        <Plus size={16} />
                                        Add guest
                                    </button>
                                    <button
                                        className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xs border border-rose/30 bg-blush/20 px-3 py-2 text-control font-medium uppercase tracking-[0.14em] text-ink transition hover:border-ink hover:bg-cream"
                                        type="button"
                                        onClick={() =>
                                            setEditingRow((value) => {
                                                if (!value) return value;
                                                const last = value.editGuests[value.editGuests.length - 1];
                                                return {
                                                    ...value,
                                                    editGuests: [
                                                        ...value.editGuests,
                                                        createNewInviteGuestRow({
                                                            isPlusOne: true,
                                                            church: last?.church ?? true,
                                                            dinner: last?.dinner ?? false,
                                                        }),
                                                    ],
                                                };
                                            })
                                        }
                                    >
                                        <UserPlus size={16} />
                                        Add +1 slot
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-3">
                                {editingRow.editGuests.map((guest) => (
                                    <div
                                        key={guest.id}
                                        className="rounded-xs border border-taupe/15 bg-cream/30 p-4 space-y-3"
                                    >
                                        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto_1fr_auto] md:items-end">
                                            <label className="block">
                                                <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">
                                                    {guest.isPlusOne ? "Slot label (+1)" : "Guest name"}
                                                </span>
                                                <input
                                                    className={`mt-2 ${inputClass} disabled:cursor-not-allowed disabled:bg-cream/60 disabled:text-ink/70`}
                                                    value={guest.fullName}
                                                    disabled={isGuestLocked(guest)}
                                                    onChange={(event) =>
                                                        updateGuest(guest.id, { fullName: event.target.value })
                                                    }
                                                    placeholder={guest.isPlusOne ? "Plus One" : "Guest name"}
                                                />
                                            </label>

                                            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-ink">
                                                <input
                                                    className="size-4 accent-rose"
                                                    type="checkbox"
                                                    checked={guest.isPlusOne}
                                                    disabled={isGuestLocked(guest)}
                                                    onChange={(event) =>
                                                        updateGuest(guest.id, {
                                                            isPlusOne: event.target.checked,
                                                            fullName:
                                                                event.target.checked && !guest.fullName.trim()
                                                                    ? "Plus One"
                                                                    : guest.fullName,
                                                        })
                                                    }
                                                />
                                                <span>+1</span>
                                            </label>

                                            <div className="flex min-h-10 items-center gap-4 text-sm text-ink">
                                                <label className="flex cursor-pointer items-center gap-2">
                                                    <input
                                                        className="size-4 accent-rose"
                                                        type="checkbox"
                                                        checked={guest.church}
                                                        disabled={isGuestLocked(guest)}
                                                        onChange={(event) =>
                                                            updateGuest(guest.id, {
                                                                church: event.target.checked,
                                                                churchAttending: event.target.checked
                                                                    ? guest.churchAttending
                                                                    : false,
                                                            })
                                                        }
                                                    />
                                                    <span>Church</span>
                                                </label>
                                                <label className="flex cursor-pointer items-center gap-2">
                                                    <input
                                                        className="size-4 accent-rose"
                                                        type="checkbox"
                                                        checked={guest.dinner}
                                                        disabled={isGuestLocked(guest)}
                                                        onChange={(event) =>
                                                            updateGuest(guest.id, {
                                                                dinner: event.target.checked,
                                                                dinnerAttending: event.target.checked
                                                                    ? guest.dinnerAttending
                                                                    : false,
                                                            })
                                                        }
                                                    />
                                                    <span>Dinner</span>
                                                </label>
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

                                            <button
                                                className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xs border border-taupe/25 bg-white text-ink transition hover:border-ink hover:bg-cream disabled:cursor-not-allowed disabled:opacity-40"
                                                type="button"
                                                onClick={() =>
                                                    setEditingRow((value) =>
                                                        value && value.editGuests.length > 1
                                                            ? {
                                                                  ...value,
                                                                  editGuests: value.editGuests.filter(
                                                                      (row) => row.id !== guest.id,
                                                                  ),
                                                              }
                                                            : value,
                                                    )
                                                }
                                                disabled={editingRow.editGuests.length <= 1 || isGuestLocked(guest)}
                                                aria-label="Remove guest"
                                            >
                                                <Trash2 size={16} />
                                            </button>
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
                                                                        className="w-full appearance-none rounded-xs border border-taupe/20 bg-white py-2 pl-3 pr-10 text-ink focus:border-ink focus:outline-none"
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
                                Internal group notes
                            </span>
                            <textarea
                                className="mt-2 min-h-20 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
                                value={editingRow.notes ?? ""}
                                onChange={(event) =>
                                    setEditingRow((value) => (value ? { ...value, notes: event.target.value } : value))
                                }
                                placeholder="Optional"
                            />
                        </label>
                    </fieldset>

                    <div className="mt-5 flex gap-2">
                        <Button onClick={onSave} disabled={saving}>
                            {saving ? "Saving..." : "Save changes"}
                        </Button>
                        <Button variant="secondary" onClick={onClose} disabled={saving}>
                            Cancel
                        </Button>
                    </div>
                </>
            ) : null}
        </FadeModal>
    );
}
