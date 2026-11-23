import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { Layout } from "../components/Layout";
import {
    AddInviteModal,
    AdminCheckInQrCard,
    AdminCheckInRoster,
    AdminHeader,
    AdminInviteMessageSettings,
    AdminMealCounts,
    AdminPasswordSettings,
    AdminRsvpDeadlineSettings,
    AdminSummaryCards,
    createNewInviteGuestRow,
    DeleteInviteModal,
    EditRsvpModal,
    exportCsv,
    InviteGroupsSection,
    InviteMessageModal,
    NotionSyncModal,
    type AdminInviteRow,
    type AdminRsvpEditState,
} from "../components/admin";
import {
    createAdminInviteGroup,
    deleteAdminInviteGroup,
    deleteAdminRsvp,
    getActiveCheckInEvent,
    getAdminSummary,
    getInviteMessageTemplates,
    getRsvpSettings,
    listAdminInvites,
    setActiveCheckInEvent,
    setAdminCheckIn,
    setAdminGuestTable,
    updateAdminInviteGroup,
    updateAdminInviteStatus,
    updateAdminRsvp,
} from "../lib/rsvpRepository";
import { createInvitePassword } from "../lib/invitePassword";
import type { AdminSummary, CheckInEventType, InviteGuest, InviteMessageTemplates } from "../types/rsvp";

type AdminTab = "overview" | "check-in" | "settings";

const MODAL_CLOSE_ANIMATION_MS = 300;

function createEditState(row: AdminInviteRow): AdminRsvpEditState {
    const editGuests = row.guests.length
        ? row.guests.map((guest) => ({
              id: guest.id,
              fullName: guest.name,
              isPlusOne: guest.isPlusOne,
              customName: guest.customName ?? "",
              church: guest.churchInvited,
              dinner: guest.dinnerInvited,
              churchAttending: guest.churchAttending,
              dinnerAttending: guest.dinnerAttending,
              dinnerMeal: guest.dinnerMeal,
              dietaryPreference: guest.dietaryPreference,
              remarks: guest.remarks,
              churchCheckedIn: guest.churchCheckedIn,
              dinnerCheckedIn: guest.dinnerCheckedIn,
              notionPageId: guest.notionPageId ?? null,
          }))
        : [createNewInviteGuestRow()];

    return {
        ...row,
        rsvpStatus: row.rsvp ? "submitted" : "pending",
        editGuests,
    };
}

export function AdminPage() {
    const [searchParams] = useSearchParams();
    const activeTab: AdminTab = useMemo(() => {
        const param = searchParams.get("tab");
        if (param === "check-in" || param === "settings") return param;
        return "overview";
    }, [searchParams]);
    const [summary, setSummary] = useState<AdminSummary | null>(null);
    const [rows, setRows] = useState<AdminInviteRow[]>([]);
    const [filter, setFilter] = useState("");
    const [message, setMessage] = useState<string | null>(null);
    const [adminDataLoading, setAdminDataLoading] = useState(true);
    const [adminDataRefreshing, setAdminDataRefreshing] = useState(false);
    const [newInvite, setNewInvite] = useState({
        groupName: "",
        invitePassword: createInvitePassword(),
        guests: [createNewInviteGuestRow()],
        notes: "",
    });
    const [editingRow, setEditingRow] = useState<AdminRsvpEditState | null>(null);
    const [inviteMessageRow, setInviteMessageRow] = useState<AdminInviteRow | null>(null);
    const [inviteMessageTemplates, setInviteMessageTemplates] = useState<InviteMessageTemplates | null>(null);
    const [inviteMessageDeadline, setInviteMessageDeadline] = useState<string | null>(null);
    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [notionSyncOpen, setNotionSyncOpen] = useState(false);
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [inviteMessageModalOpen, setInviteMessageModalOpen] = useState(false);
    const [deleteInviteRow, setDeleteInviteRow] = useState<AdminInviteRow | null>(null);
    const [creatingInvite, setCreatingInvite] = useState(false);
    const [savingRsvpEdit, setSavingRsvpEdit] = useState(false);
    const [deletingInvite, setDeletingInvite] = useState(false);
    const [activeCheckInEvent, setActiveCheckInEventState] = useState<CheckInEventType>("ceremony");
    const [savingActiveEvent, setSavingActiveEvent] = useState(false);
    const editModalCloseTimeoutRef = useRef<number | null>(null);
    const inviteMessageModalCloseTimeoutRef = useRef<number | null>(null);

    const fetchAdminData = useCallback(async () => {
        const [nextSummary, nextRows, nextActiveEvent] = await Promise.all([
            getAdminSummary(),
            listAdminInvites(),
            getActiveCheckInEvent(),
        ]);

        return { nextSummary, nextRows, nextActiveEvent };
    }, []);

    const loadAdminData = useCallback(async () => {
        setAdminDataRefreshing(true);
        setMessage(null);

        try {
            const { nextSummary, nextRows, nextActiveEvent } = await fetchAdminData();
            setSummary(nextSummary);
            setRows(nextRows);
            setActiveCheckInEventState(nextActiveEvent);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to load admin dashboard.");
        } finally {
            setAdminDataRefreshing(false);
        }
    }, [fetchAdminData]);

    const handleActiveEventChange = async (event: CheckInEventType) => {
        setSavingActiveEvent(true);
        try {
            await setActiveCheckInEvent(event);
            setActiveCheckInEventState(event);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to update active event.");
        } finally {
            setSavingActiveEvent(false);
        }
    };

    const createInvite = async () => {
        if (creatingInvite) return;

        if (!newInvite.groupName.trim()) {
            setMessage("Invite group name is required.");
            return;
        }

        const guestRows = newInvite.guests
            .map((guest) => ({
                name: guest.fullName.trim() || (guest.isPlusOne ? "Plus One" : ""),
                isPlusOne: guest.isPlusOne,
                churchInvited: guest.church,
                dinnerInvited: guest.dinner,
                remarks: guest.remarks.trim(),
            }))
            .filter((guest) => guest.name);

        if (!guestRows.length) {
            setMessage("Please add at least one guest.");
            return;
        }

        setCreatingInvite(true);
        setMessage(null);
        try {
            await createAdminInviteGroup({
                groupName: newInvite.groupName,
                invitePassword: newInvite.invitePassword,
                guests: guestRows,
                notes: newInvite.notes,
            });

            setNewInvite({
                groupName: "",
                invitePassword: createInvitePassword(),
                guests: [createNewInviteGuestRow()],
                notes: "",
            });
            setCreateModalOpen(false);
            await loadAdminData();
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to create invite.");
        } finally {
            setCreatingInvite(false);
        }
    };

    const importCsv = async (file: File) => {
        const text = await file.text();
        const lines = text.split(/\r?\n/).filter(Boolean);
        const [headerLine, ...dataLines] = lines;
        const headers = headerLine.split(",").map((header) => header.trim());

        for (const line of dataLines) {
            const values = line.split(",").map((value) => value.trim().replace(/^"|"$/g, ""));
            const row = Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
            const churchNames = String(row.guest_names || row.guestNames || "")
                .split(/;|\|/)
                .map((name) => name.trim())
                .filter(Boolean);
            const dinnerNames = String(row.dinner_guest_names || row.dinnerGuestNames || "")
                .split(/;|\|/)
                .map((name) => name.trim())
                .filter(Boolean);
            const allNames = Array.from(new Set([...churchNames, ...dinnerNames]));
            const guests = allNames.map((name) => {
                const isPlusOne = /\+1/i.test(name);
                return {
                    name,
                    isPlusOne,
                    churchInvited: churchNames.length ? churchNames.includes(name) : true,
                    dinnerInvited: dinnerNames.includes(name),
                    remarks: "",
                };
            });

            if (!guests.length) continue;

            await createAdminInviteGroup({
                groupName: row.group_name || row.groupName || row.name || "",
                invitePassword: row.invite_password || row.invitePassword || "",
                guests,
                notes: row.notes || "",
            });
        }

        await loadAdminData();
    };

    const saveRsvpEdit = async () => {
        if (savingRsvpEdit || !editingRow) return;

        if (!editingRow.groupName.trim()) {
            setMessage("Invite group name is required.");
            return;
        }
        if (!String(editingRow.invitePassword ?? "").trim()) {
            setMessage("Invite password is required.");
            return;
        }

        const isSubmitted = editingRow.rsvpStatus === "submitted";
        const mappedGuests: InviteGuest[] = editingRow.editGuests
            .map((guest, index) => ({
                id: guest.id,
                sortOrder: index,
                name: guest.fullName.trim() || (guest.isPlusOne ? "Plus One" : ""),
                isPlusOne: guest.isPlusOne,
                customName: guest.isPlusOne && guest.customName.trim() ? guest.customName.trim() : null,
                churchInvited: guest.church,
                dinnerInvited: guest.dinner,
                churchAttending: isSubmitted ? Boolean(guest.church && guest.churchAttending) : false,
                dinnerAttending: isSubmitted ? Boolean(guest.dinner && guest.dinnerAttending) : false,
                dinnerMeal: guest.dinnerMeal,
                dietaryPreference: guest.dietaryPreference.trim(),
                remarks: guest.remarks.trim(),
                churchCheckedIn: guest.churchCheckedIn,
                dinnerCheckedIn: guest.dinnerCheckedIn,
            }))
            .filter((guest) => guest.name);

        if (!mappedGuests.length) {
            setMessage("Please keep at least one guest.");
            return;
        }

        setSavingRsvpEdit(true);
        setMessage(null);
        try {
            await updateAdminInviteGroup({
                id: editingRow.id,
                groupName: editingRow.groupName.trim(),
                invitePassword: String(editingRow.invitePassword ?? "").trim(),
                guests: mappedGuests,
                notes: editingRow.notes ?? "",
            });

            if (!isSubmitted) {
                if (editingRow.rsvp) {
                    await deleteAdminRsvp(editingRow.rsvp.id);
                }
            } else if (editingRow.rsvp) {
                await updateAdminRsvp({
                    ...editingRow.rsvp,
                    responderName: editingRow.rsvp.responderName.trim() || editingRow.groupName.trim(),
                    generalNotes: editingRow.rsvp.generalNotes.trim(),
                });
            }

            closeEditModal();
            await loadAdminData();
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to save changes.");
        } finally {
            setSavingRsvpEdit(false);
        }
    };

    const toggleCheckIn = async (row: AdminInviteRow, eventType: CheckInEventType, guestId: string) => {
        const currentIds = row.guests
            .filter((guest) => (eventType === "ceremony" ? guest.churchCheckedIn : guest.dinnerCheckedIn))
            .map((guest) => guest.id);

        const nextIds = currentIds.includes(guestId)
            ? currentIds.filter((id) => id !== guestId)
            : [...currentIds, guestId];

        const nextSet = new Set(nextIds);

        // Optimistic update
        setRows((currentRows) =>
            currentRows.map((item) =>
                item.id === row.id
                    ? {
                          ...item,
                          guests: item.guests.map((guest) =>
                              eventType === "ceremony"
                                  ? { ...guest, churchCheckedIn: nextSet.has(guest.id) }
                                  : { ...guest, dinnerCheckedIn: nextSet.has(guest.id) },
                          ),
                      }
                    : item,
            ),
        );

        try {
            await setAdminCheckIn(row.id, eventType, nextIds);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to update check-in.");
            await loadAdminData();
        }
    };

    const changeGuestTable = async (guestId: string, tableName: string | null) => {
        try {
            const result = await setAdminGuestTable(guestId, tableName);
            const moved = new Set(result.guestIds);
            setRows((currentRows) =>
                currentRows.map((item) => ({
                    ...item,
                    guests: item.guests.map((guest) =>
                        moved.has(guest.id) ? { ...guest, tableName: result.tableName } : guest,
                    ),
                })),
            );
            if (result.notionPending) {
                setMessage("Table saved. Notion couldn't be updated; the next Sync from Notion will retry it.");
            }
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to update table.");
        }
    };

    const checkInSummary = useMemo(
        () =>
            rows.reduce(
                (counts, row) => ({
                    churchCheckedIn:
                        counts.churchCheckedIn + row.guests.filter((guest) => guest.churchCheckedIn).length,
                    dinnerCheckedIn:
                        counts.dinnerCheckedIn + row.guests.filter((guest) => guest.dinnerCheckedIn).length,
                }),
                { churchCheckedIn: 0, dinnerCheckedIn: 0 },
            ),
        [rows],
    );

    const openInviteMessage = async (row: AdminInviteRow) => {
        if (inviteMessageModalCloseTimeoutRef.current) {
            window.clearTimeout(inviteMessageModalCloseTimeoutRef.current);
            inviteMessageModalCloseTimeoutRef.current = null;
        }

        setMessage(null);
        setInviteMessageRow(row);
        setInviteMessageTemplates(null);
        setInviteMessageDeadline(null);
        setInviteMessageModalOpen(true);
        try {
            const [templates, settings] = await Promise.all([getInviteMessageTemplates(), getRsvpSettings()]);
            setInviteMessageTemplates(templates);
            setInviteMessageDeadline(settings.rsvpDeadline);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to load invite message.");
        }
    };

    function closeEditModal() {
        setEditModalOpen(false);
        if (editModalCloseTimeoutRef.current) {
            window.clearTimeout(editModalCloseTimeoutRef.current);
        }
        editModalCloseTimeoutRef.current = window.setTimeout(() => {
            setEditingRow(null);
            editModalCloseTimeoutRef.current = null;
        }, MODAL_CLOSE_ANIMATION_MS);
    }

    function closeInviteMessageModal() {
        setInviteMessageModalOpen(false);
        if (inviteMessageModalCloseTimeoutRef.current) {
            window.clearTimeout(inviteMessageModalCloseTimeoutRef.current);
        }
        inviteMessageModalCloseTimeoutRef.current = window.setTimeout(() => {
            setInviteMessageRow(null);
            setInviteMessageTemplates(null);
            setInviteMessageDeadline(null);
            inviteMessageModalCloseTimeoutRef.current = null;
        }, MODAL_CLOSE_ANIMATION_MS);
    }

    const updateInviteStatus = async (row: AdminInviteRow, invitedAt: string | null) => {
        const updated = await updateAdminInviteStatus(row.id, invitedAt);
        setRows((value) =>
            value.map((item) => (item.id === row.id ? { ...item, invitedAt: updated.invitedAt ?? null } : item)),
        );
        setInviteMessageRow((value) =>
            value?.id === row.id ? { ...value, invitedAt: updated.invitedAt ?? null } : value,
        );
    };

    const confirmDeleteInvite = async () => {
        if (!deleteInviteRow || deletingInvite) return;

        setDeletingInvite(true);
        setMessage(null);
        try {
            await deleteAdminInviteGroup(deleteInviteRow.id);
            await loadAdminData();
            setDeleteInviteRow(null);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to delete invite group.");
        } finally {
            setDeletingInvite(false);
        }
    };

    useEffect(() => {
        let active = true;

        void fetchAdminData()
            .then(({ nextSummary, nextRows, nextActiveEvent }) => {
                if (!active) return;

                setSummary(nextSummary);
                setRows(nextRows);
                setActiveCheckInEventState(nextActiveEvent);
            })
            .catch((error) => {
                if (!active) return;

                setMessage(error instanceof Error ? error.message : "Unable to load admin dashboard.");
            })
            .finally(() => {
                if (!active) return;

                setAdminDataLoading(false);
            });

        return () => {
            active = false;
        };
    }, [fetchAdminData]);

    useEffect(
        () => () => {
            if (editModalCloseTimeoutRef.current) {
                window.clearTimeout(editModalCloseTimeoutRef.current);
            }
            if (inviteMessageModalCloseTimeoutRef.current) {
                window.clearTimeout(inviteMessageModalCloseTimeoutRef.current);
            }
        },
        [],
    );

    return (
        <Layout>
            <main className="bg-cream/50 pb-14 pt-28">
                <div className="section-shell">
                    <AdminHeader
                        activeTab={activeTab}
                        rightSlot={
                            activeTab === "check-in" ? (
                                <div className="space-y-2">
                                    <span className="block text-xs font-semibold uppercase tracking-[0.16em] text-taupe md:text-right">
                                        Active Event
                                    </span>
                                    <div className="inline-flex rounded-xs border border-taupe/20 bg-taupe/10 p-1">
                                        <button
                                            type="button"
                                            disabled={savingActiveEvent}
                                            onClick={() => void handleActiveEventChange("ceremony")}
                                            className={`inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xs px-5 text-xs font-semibold uppercase tracking-[0.16em] transition ${
                                                activeCheckInEvent === "ceremony"
                                                    ? "bg-white text-ink shadow-xs"
                                                    : "text-ink/75 hover:text-ink"
                                            }`}
                                        >
                                            Church
                                        </button>
                                        <button
                                            type="button"
                                            disabled={savingActiveEvent}
                                            onClick={() => void handleActiveEventChange("dinner")}
                                            className={`inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xs px-5 text-xs font-semibold uppercase tracking-[0.16em] transition ${
                                                activeCheckInEvent === "dinner"
                                                    ? "bg-white text-ink shadow-xs"
                                                    : "text-ink/75 hover:text-ink"
                                            }`}
                                        >
                                            Dinner
                                        </button>
                                    </div>
                                </div>
                            ) : null
                        }
                    />

                    <div>
                        {message ? (
                            <p className="mt-4 rounded-xs border border-rose/20 bg-rose/10 px-4 py-3 text-sm text-rose">
                                {message}
                            </p>
                        ) : null}

                        <AddInviteModal
                            open={createModalOpen}
                            newInvite={newInvite}
                            setNewInvite={setNewInvite}
                            submitting={creatingInvite}
                            onClose={() => {
                                if (creatingInvite) return;
                                setCreateModalOpen(false);
                            }}
                            onCreateInvite={() => void createInvite()}
                            onImportCsv={(file) => void importCsv(file)}
                        />

                        <NotionSyncModal
                            open={notionSyncOpen}
                            onClose={() => setNotionSyncOpen(false)}
                            onApplied={() => void loadAdminData()}
                        />

                        <EditRsvpModal
                            open={editModalOpen}
                            editingRow={editingRow}
                            setEditingRow={setEditingRow}
                            saving={savingRsvpEdit}
                            onSave={() => void saveRsvpEdit()}
                            onClose={() => {
                                if (savingRsvpEdit) return;
                                closeEditModal();
                            }}
                        />

                        <InviteMessageModal
                            open={inviteMessageModalOpen}
                            row={inviteMessageRow}
                            templates={inviteMessageTemplates}
                            rsvpDeadline={inviteMessageDeadline}
                            onMarkInvited={(row) => updateInviteStatus(row, new Date().toISOString())}
                            onClearInvited={(row) => updateInviteStatus(row, null)}
                            onClose={closeInviteMessageModal}
                        />

                        <DeleteInviteModal
                            row={deleteInviteRow}
                            deleting={deletingInvite}
                            onCancel={() => {
                                if (deletingInvite) return;
                                setDeleteInviteRow(null);
                            }}
                            onDelete={() => void confirmDeleteInvite()}
                        />

                        {activeTab === "overview" ? (
                            <div className="mt-8 space-y-8">
                                {summary && !adminDataRefreshing ? (
                                    <AdminSummaryCards
                                        summary={summary}
                                        churchCheckedIn={checkInSummary.churchCheckedIn}
                                        dinnerCheckedIn={checkInSummary.dinnerCheckedIn}
                                    />
                                ) : (
                                    <AdminSummaryCardsSkeleton />
                                )}
                                {summary && !adminDataRefreshing ? (
                                    <AdminMealCounts summary={summary} />
                                ) : (
                                    <AdminMealCountsSkeleton />
                                )}
                                <InviteGroupsSection
                                    rows={rows}
                                    filter={filter}
                                    onFilterChange={setFilter}
                                    onAddInvite={() => setCreateModalOpen(true)}
                                    onImportCsv={(file) => void importCsv(file)}
                                    onSyncNotion={() => setNotionSyncOpen(true)}
                                    onRefresh={() => void loadAdminData()}
                                    loading={adminDataLoading || adminDataRefreshing}
                                    refreshing={adminDataRefreshing}
                                    onExport={exportCsv}
                                    onToggleCheckIn={(row, eventType, guestId) =>
                                        void toggleCheckIn(row, eventType, guestId)
                                    }
                                    onInviteMessage={(row) => void openInviteMessage(row)}
                                    onEditRsvp={(row) => {
                                        if (editModalCloseTimeoutRef.current) {
                                            window.clearTimeout(editModalCloseTimeoutRef.current);
                                            editModalCloseTimeoutRef.current = null;
                                        }
                                        setEditingRow(createEditState(row));
                                        setEditModalOpen(true);
                                    }}
                                    onDeleteInvite={setDeleteInviteRow}
                                />
                            </div>
                        ) : null}

                        {activeTab === "check-in" ? (
                            <div className="mt-8 space-y-8">
                                <AdminCheckInRoster
                                    rows={rows}
                                    activeEvent={activeCheckInEvent}
                                    onEventChange={handleActiveEventChange}
                                    savingEvent={savingActiveEvent}
                                    refreshing={adminDataRefreshing}
                                    onRefresh={() => void loadAdminData()}
                                    onToggleCheckIn={(row, eventType, guestId) =>
                                        void toggleCheckIn(row, eventType, guestId)
                                    }
                                    onTableChange={changeGuestTable}
                                />
                                <AdminCheckInQrCard activeEvent={activeCheckInEvent} />
                            </div>
                        ) : null}

                        {activeTab === "settings" ? (
                            <div className="mt-8 space-y-8">
                                <AdminRsvpDeadlineSettings />
                                <AdminPasswordSettings onRegenerated={() => void loadAdminData()} />
                                <AdminInviteMessageSettings />
                            </div>
                        ) : null}
                    </div>
                </div>
            </main>
        </Layout>
    );
}

function AdminSummaryCardsSkeleton() {
    return (
        <section
            id="summary"
            className="grid gap-4 scroll-mt-24 lg:grid-cols-3"
            aria-label="Loading summary"
        >
            {Array.from({ length: 3 }).map((_, index) => (
                <article
                    key={index}
                    className="relative rounded-xs border border-taupe/15 bg-white/95 p-6 shadow-xs before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10"
                >
                    <div className="h-6 w-24 animate-pulse rounded-xs bg-taupe/15" />
                    <div className="mt-4 grid grid-cols-3 gap-3">
                        {Array.from({ length: 3 }).map((__, statIndex) => (
                            <div
                                key={statIndex}
                                className="rounded-xs border border-taupe/15 bg-cream/30 p-3"
                            >
                                <div className="h-3 w-14 animate-pulse rounded-xs bg-taupe/15" />
                                <div className="mt-3 h-8 w-10 animate-pulse rounded-xs bg-taupe/15" />
                            </div>
                        ))}
                    </div>
                </article>
            ))}
        </section>
    );
}

function AdminMealCountsSkeleton() {
    return (
        <section
            id="meals"
            className="relative rounded-xs border border-taupe/15 bg-white/95 p-6 shadow-xs scroll-mt-24 before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10"
            aria-label="Loading meal counts"
        >
            <div className="h-8 w-56 animate-pulse rounded-xs bg-taupe/15" />
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {Array.from({ length: 3 }).map((_, index) => (
                    <div
                        key={index}
                        className="rounded-xs border border-taupe/15 bg-cream/30 p-3"
                    >
                        <div className="h-4 w-20 animate-pulse rounded-xs bg-taupe/15" />
                        <div className="mt-3 h-8 w-10 animate-pulse rounded-xs bg-taupe/15" />
                    </div>
                ))}
            </div>
        </section>
    );
}
