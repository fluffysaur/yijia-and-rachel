import type { Dispatch, SetStateAction } from "react";
import { Plus, Shuffle, UserPlus } from "lucide-react";
import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { createNewInviteGuestRow } from "../createNewInviteGuestRow";
import { createInvitePassword } from "../../../lib/invitePassword";
import type { NewInviteFormState } from "../types";

export function AddInviteModal({
    open,
    newInvite,
    setNewInvite,
    submitting,
    onClose,
    onCreateInvite,
    onImportCsv,
}: {
    open: boolean;
    newInvite: NewInviteFormState;
    setNewInvite: Dispatch<SetStateAction<NewInviteFormState>>;
    submitting: boolean;
    onClose: () => void;
    onCreateInvite: () => void;
    onImportCsv: (file: File) => void;
}) {
    return (
        <FadeModal
            open={open}
            title="Add Invite"
            onClose={onClose}
            closeDisabled={submitting}
        >
            <fieldset
                className="contents"
                disabled={submitting}
            >
                <div className="grid gap-3 md:grid-cols-[1fr_14rem]">
                    <label className="block">
                        <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">Group name</span>
                        <input
                            className="mt-2 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
                            value={newInvite.groupName}
                            onChange={(event) =>
                                setNewInvite((value) => ({ ...value, groupName: event.target.value }))
                            }
                            placeholder="Tan Family"
                        />
                    </label>
                    <label className="block">
                        <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">Invite password</span>
                        <div className="mt-2 flex gap-2">
                            <input
                                className="w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
                                value={newInvite.invitePassword}
                                onChange={(event) =>
                                    setNewInvite((value) => ({ ...value, invitePassword: event.target.value }))
                                }
                                placeholder="Auto-generated"
                            />
                            <button
                                className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xs border border-taupe/25 px-3 text-control font-semibold text-ink transition hover:border-ink hover:bg-cream"
                                type="button"
                                aria-label="Generate random password"
                                onClick={() =>
                                    setNewInvite((value) => ({ ...value, invitePassword: createInvitePassword() }))
                                }
                            >
                                <Shuffle size={16} />
                            </button>
                        </div>
                    </label>
                </div>
                <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-160 text-left text-sm">
                        <thead className="border-b border-taupe/15 text-taupe">
                            <tr>
                                <th className="py-2 pr-3 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Name / Label</th>
                                <th className="py-2 pr-3 text-center text-xs font-semibold uppercase tracking-[0.16em] text-taupe">+1</th>
                                <th className="py-2 pr-3 text-center text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Church</th>
                                <th className="py-2 pr-3 text-center text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Dinner</th>
                                <th className="py-2 pr-3 text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Remarks</th>
                                <th className="py-2 text-right text-xs font-semibold uppercase tracking-[0.16em] text-taupe">Remove</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-taupe/10">
                            {newInvite.guests.map((guest) => (
                                <tr key={guest.id} className="transition-colors hover:bg-cream/25">
                                    <td className="py-2 pr-3 align-top">
                                        <input
                                            className="w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
                                            value={guest.fullName}
                                            onChange={(event) =>
                                                setNewInvite((value) => ({
                                                    ...value,
                                                    guests: value.guests.map((row) =>
                                                        row.id === guest.id
                                                            ? { ...row, fullName: event.target.value }
                                                            : row,
                                                    ),
                                                }))
                                            }
                                            placeholder={guest.isPlusOne ? "Plus One (guest can rename)" : "Guest name"}
                                        />
                                    </td>
                                    <td className="py-2 pr-3 text-center align-top">
                                        <input
                                            className="mt-2 size-4 accent-rose"
                                            type="checkbox"
                                            checked={guest.isPlusOne}
                                            onChange={(event) => {
                                                const isPlusOne = event.target.checked;
                                                setNewInvite((value) => ({
                                                    ...value,
                                                    guests: value.guests.map((row) =>
                                                        row.id === guest.id
                                                            ? {
                                                                  ...row,
                                                                  isPlusOne,
                                                                  fullName:
                                                                      isPlusOne && !row.fullName.trim()
                                                                          ? "Plus One"
                                                                          : row.fullName,
                                                              }
                                                            : row,
                                                    ),
                                                }));
                                            }}
                                            aria-label={`Mark ${guest.fullName || "guest"} as +1`}
                                        />
                                    </td>
                                    <td className="py-2 pr-3 text-center align-top">
                                        <input
                                            className="mt-2 size-4 accent-rose"
                                            type="checkbox"
                                            checked={guest.church}
                                            onChange={(event) =>
                                                setNewInvite((value) => ({
                                                    ...value,
                                                    guests: value.guests.map((row) =>
                                                        row.id === guest.id
                                                            ? { ...row, church: event.target.checked }
                                                            : row,
                                                    ),
                                                }))
                                            }
                                            aria-label={`Church invite for ${guest.fullName || "guest"}`}
                                        />
                                    </td>
                                    <td className="py-2 pr-3 text-center align-top">
                                        <input
                                            className="mt-2 size-4 accent-rose"
                                            type="checkbox"
                                            checked={guest.dinner}
                                            onChange={(event) =>
                                                setNewInvite((value) => ({
                                                    ...value,
                                                    guests: value.guests.map((row) =>
                                                        row.id === guest.id
                                                            ? { ...row, dinner: event.target.checked }
                                                            : row,
                                                    ),
                                                }))
                                            }
                                            aria-label={`Dinner invite for ${guest.fullName || "guest"}`}
                                        />
                                    </td>
                                    <td className="py-2 pr-3 align-top">
                                        <input
                                            className="w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
                                            value={guest.remarks}
                                            onChange={(event) =>
                                                setNewInvite((value) => ({
                                                    ...value,
                                                    guests: value.guests.map((row) =>
                                                        row.id === guest.id
                                                            ? { ...row, remarks: event.target.value }
                                                            : row,
                                                    ),
                                                }))
                                            }
                                            placeholder="Optional"
                                        />
                                    </td>
                                    <td className="py-2 text-right align-top">
                                        <button
                                            className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xs border border-taupe/25 px-3 text-control font-semibold text-ink transition hover:border-ink hover:bg-cream disabled:cursor-not-allowed disabled:opacity-40"
                                            type="button"
                                            onClick={() => {
                                                const hasContent = Boolean(guest.fullName.trim() || guest.remarks.trim());
                                                const confirmed = !hasContent || window.confirm("Delete this invitee row?");

                                                if (!confirmed) return;

                                                setNewInvite((value) => ({
                                                    ...value,
                                                    guests:
                                                        value.guests.length > 1
                                                            ? value.guests.filter((row) => row.id !== guest.id)
                                                            : value.guests,
                                                }));
                                            }}
                                            disabled={newInvite.guests.length <= 1}
                                            aria-label="Remove row"
                                        >
                                            -
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <button
                            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xs border border-taupe/30 bg-white px-4 py-2 text-control font-medium uppercase tracking-[0.14em] text-ink transition hover:border-ink hover:bg-cream"
                            type="button"
                            onClick={() =>
                                setNewInvite((value) => ({
                                    ...value,
                                    guests: [...value.guests, createNewInviteGuestRow()],
                                }))
                            }
                        >
                            <Plus size={16} />
                            Add guest
                        </button>
                        <button
                            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xs border border-rose/30 bg-blush/20 px-4 py-2 text-control font-medium uppercase tracking-[0.14em] text-ink transition hover:border-ink hover:bg-cream"
                            type="button"
                            onClick={() => {
                                const lastGuest = newInvite.guests[newInvite.guests.length - 1];
                                setNewInvite((value) => ({
                                    ...value,
                                    guests: [
                                        ...value.guests,
                                        createNewInviteGuestRow({
                                            isPlusOne: true,
                                            church: lastGuest?.church ?? true,
                                            dinner: lastGuest?.dinner ?? false,
                                        }),
                                    ],
                                }));
                            }}
                        >
                            <UserPlus size={16} />
                            Add +1 slot
                        </button>
                    </div>
                </div>
                <label className="mt-4 block">
                    <span className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">Internal notes</span>
                    <textarea
                        className="mt-2 min-h-20 w-full rounded-xs border border-taupe/20 bg-white px-3 py-2 text-ink focus:border-ink focus:outline-none"
                        value={newInvite.notes}
                        onChange={(event) => setNewInvite((value) => ({ ...value, notes: event.target.value }))}
                        placeholder="Optional"
                    />
                </label>
            </fieldset>
            <div className="mt-4 flex flex-wrap gap-2">
                <Button
                    onClick={onCreateInvite}
                    disabled={submitting}
                >
                    {submitting ? "Creating..." : "Create invite"}
                </Button>
                <label
                    className={`inline-flex min-h-11 items-center justify-center rounded-xs border border-taupe/30 bg-white/90 px-6 py-2 text-control font-medium uppercase tracking-[0.14em] text-ink shadow-xs transition ${
                        submitting ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:border-ink hover:bg-cream"
                    }`}
                >
                    Import CSV
                    <input
                        className="sr-only"
                        type="file"
                        accept=".csv,text/csv"
                        disabled={submitting}
                        onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) onImportCsv(file);
                        }}
                    />
                </label>
            </div>
        </FadeModal>
    );
}
