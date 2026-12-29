import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { Button } from "../components/Button";
import { Layout } from "../components/Layout";
import {
    AdminCheckInQrCard,
    AdminCheckInRoster,
    AdminContentTab,
    AdminHeader,
    AdminInviteMessageSettings,
    AdminPasswordSettings,
    AdminRsvpDeadlineSettings,
    AdminSummaryCards,
    AdminSummaryLine,
    EditRsvpModal,
    exportCsv,
    InviteCardPreviewModal,
    InviteGroupsSection,
    InviteMessageModal,
    NotionSyncModal,
    type AdminInviteRow,
    type AdminRsvpEditState,
} from "../components/admin";
import { AdminLinksTab } from "../components/admin/links/AdminLinksTab";
import { useGeneralLinks } from "../components/admin/links/useGeneralLinks";
import {
    deleteAdminRsvp,
    getActiveCheckInEvent,
    getAdminSummary,
    getInviteMessageTemplates,
    getRsvpSettings,
    listAdminInvites,
    sendChangesToNotion,
    setActiveCheckInEvent,
    setAdminCheckIn,
    setAdminGuestTable,
    updateAdminInviteGroup,
    createAdminInvite,
    updateAdminInviteStatus,
    updateAdminRsvp,
    type AdminGuestEdit,
} from "../lib/rsvpRepository";
import { getInviteName, getKids, type AdminSummary, type CheckInEventType, type InviteGuest, type InviteMessageTemplates } from "../types/rsvp";
import { useDelayedInviteRemoval } from "../components/admin/useDelayedInviteRemoval";
import { InviteRemovedBar } from "../components/admin/sections/InviteRemovedBar";
import { applyMove, cleanCategoryInput, currentPosition, listCategories } from "../lib/inviteList";
import { parseKidsNames } from "../lib/kidsNames";
import { summaryLine } from "../lib/inviteCategories";
import type { NameFixDecision } from "../components/admin/sections/NameFixReview";
import { controlHeightClass } from "../components/admin/controlStyles";
import { useSiteContent } from "../components/content/ContentContext";
import { saveDashboardPath, saveGuestView } from "../lib/adminView";

type AdminTab = "overview" | "links" | "check-in" | "content" | "settings";

const MODAL_CLOSE_ANIMATION_MS = 300;

function createEditState(row: AdminInviteRow): AdminRsvpEditState {
    const editGuests = row.guests.map((guest) => ({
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
        slotType: guest.slotType,
    }));

    return {
        ...row,
        rsvpStatus: row.rsvp ? "submitted" : "pending",
        hasExistingRsvp: Boolean(row.rsvp),
        editGuests,
    };
}

export function AdminPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const { hash, search } = useLocation();
    const { retry: reloadSiteContent } = useSiteContent();
    const activeTab: AdminTab = useMemo(() => {
        const param = searchParams.get("tab");
        if (param === "links" || param === "check-in" || param === "content" || param === "settings") return param;
        return "overview";
    }, [searchParams]);
    const [summary, setSummary] = useState<AdminSummary | null>(null);
    const [rows, setRows] = useState<AdminInviteRow[]>([]);
    const [filter, setFilter] = useState("");
    const [message, setMessage] = useState<string | null>(null);
    const [checkInError, setCheckInError] = useState<string | null>(null);
    const [adminDataLoading, setAdminDataLoading] = useState(true);
    const [adminDataRefreshing, setAdminDataRefreshing] = useState(false);
    const [rowsLoaded, setRowsLoaded] = useState(false);
    const [editingRow, setEditingRow] = useState<AdminRsvpEditState | null>(null);
    const [inviteMessageRow, setInviteMessageRow] = useState<AdminInviteRow | null>(null);
    const [inviteMessageTemplates, setInviteMessageTemplates] = useState<InviteMessageTemplates | null>(null);
    const [inviteMessageDeadline, setInviteMessageDeadline] = useState<string | null>(null);
    const [inviteMessageLoadError, setInviteMessageLoadError] = useState<string | null>(null);
    const [notionSyncOpen, setNotionSyncOpen] = useState(false);
    const [updatingNotion, setUpdatingNotion] = useState(false);
    const [notionUpdateFailed, setNotionUpdateFailed] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [summaryOpen, setSummaryOpen] = useState(false);
    // The latest rows, for callbacks that outlive a render (Undo and Try again stay on screen).
    // A layout effect: with useEffect, a click right after an update could still read, and save, the old rows.
    const rowsRef = useRef<AdminInviteRow[]>([]);
    // For the quiet refresh below: what it fetched is stale once the rows have changed or a save has run.
    const rowsEpochRef = useRef(0);
    const savesRef = useRef(new Set<Promise<unknown>>());
    const refreshSeqRef = useRef(0);
    const latestRefreshRef = useRef<Promise<void>>(Promise.resolve());
    useLayoutEffect(() => {
        rowsRef.current = rows;
        rowsEpochRef.current += 1;
    }, [rows]);
    /** Every save that changes the rows goes through here, so a quiet refresh never lands on top of it. */
    const trackSave = useCallback(<T,>(save: Promise<T>): Promise<T> => {
        rowsEpochRef.current += 1;
        savesRef.current.add(save);
        const done = () => {
            savesRef.current.delete(save);
            rowsEpochRef.current += 1;
        };
        void save.then(done, done);
        return save;
    }, []);
    // Turns on the compact desktop controls (the `admin-fine:` variant), including inside portals.
    useEffect(() => {
        document.documentElement.dataset.admin = "";
        return () => {
            delete document.documentElement.dataset.admin;
        };
    }, []);
    // The way back from the wedding site returns to this tab.
    useEffect(() => saveDashboardPath(search), [search]);
    // Every visit to the wedding site starts on the dinner guest's version.
    useEffect(() => saveGuestView("full"), []);
    // Leaving the dashboard reloads the site copy, so saved edits show. Before paint, so the old copy never flashes.
    useLayoutEffect(() => reloadSiteContent, [reloadSiteContent]);
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [editModalError, setEditModalError] = useState<string | null>(null);
    const [inviteMessageModalOpen, setInviteMessageModalOpen] = useState(false);
    const [previewInviteId, setPreviewInviteId] = useState<string | null>(null);
    const [savingRsvpEdit, setSavingRsvpEdit] = useState(false);
    const [activeCheckInEvent, setActiveCheckInEventState] = useState<CheckInEventType>("ceremony");
    const [savingActiveEvent, setSavingActiveEvent] = useState(false);
    const hasPartialEditSaveRef = useRef(false);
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

    /** Hides the invite now and deletes it when the Undo bar runs out (see useDelayedInviteRemoval). */
    const reloadAfterRemovalRef = useRef<() => Promise<void>>(async () => {});
    const removal = useDelayedInviteRemoval({
        onRemoved: () => reloadAfterRemovalRef.current(),
        onFailed: (error) => setMessage(error),
    });

    const visibleRows = useMemo(
        () => rows.filter((row) => !removal.hiddenIds.has(row.id)),
        [rows, removal.hiddenIds],
    );

    /**
     * Reloads the invites without the loading states. What was fetched is dropped if the rows changed or a save
     * ran meanwhile, and fetched again (three tries at most); a newer refresh or a full load replaces this one.
     */
    const refreshInvites = useCallback(() => {
        const mine = ++refreshSeqRef.current;
        const overtaken = () => mine !== refreshSeqRef.current;
        const refresh = async () => {
            for (let attempt = 0; attempt < 3 && !overtaken(); attempt += 1) {
                await Promise.allSettled([...savesRef.current]);
                if (overtaken()) break;
                const epoch = rowsEpochRef.current;
                const { nextSummary, nextRows, nextActiveEvent } = await fetchAdminData();
                if (overtaken()) break;
                if (epoch !== rowsEpochRef.current || savesRef.current.size) continue;
                setSummary(nextSummary);
                setRows(nextRows);
                setRowsLoaded(true);
                setActiveCheckInEventState(nextActiveEvent);
                return;
            }
            // Resolve only once whatever replaced this one has landed.
            if (overtaken()) await latestRefreshRef.current;
        };
        const running = refresh();
        latestRefreshRef.current = running;
        return running;
    }, [fetchAdminData]);

    const links = useGeneralLinks(visibleRows, refreshInvites);
    const { reload: reloadLinks, refresh: refreshLinks } = links;

    // Changes made on another tab, or replies sent meanwhile, show on the way back.
    const previousTabRef = useRef(activeTab);
    useEffect(() => {
        if (previousTabRef.current === activeTab) return;
        previousTabRef.current = activeTab;
        if (activeTab === "links" || activeTab === "overview") void refreshLinks();
    }, [activeTab, refreshLinks]);

    const fullLoad = useCallback(async () => {
        setAdminDataRefreshing(true);
        setMessage(null);
        setNotice(null);
        void reloadLinks();

        try {
            const { nextSummary, nextRows, nextActiveEvent } = await fetchAdminData();
            setSummary(nextSummary);
            setRows(nextRows);
            setRowsLoaded(true);
            setActiveCheckInEventState(nextActiveEvent);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to load admin dashboard.");
        } finally {
            setAdminDataRefreshing(false);
        }
    }, [fetchAdminData, reloadLinks]);
    const loadAdminData = useCallback(() => {
        refreshSeqRef.current += 1;
        const running = fullLoad();
        latestRefreshRef.current = running;
        return running;
    }, [fullLoad]);
    useLayoutEffect(() => {
        reloadAfterRemovalRef.current = loadAdminData;
    }, [loadAdminData]);

    const handleActiveEventChange = async (event: CheckInEventType) => {
        setSavingActiveEvent(true);
        try {
            await trackSave(setActiveCheckInEvent(event));
            setActiveCheckInEventState(event);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to update active event.");
        } finally {
            setSavingActiveEvent(false);
        }
    };

    const saveRsvpEdit = async () => {
        if (savingRsvpEdit || !editingRow) return;

        if (!String(editingRow.invitePassword ?? "").trim()) {
            setEditModalError("Invite password is required.");
            return;
        }

        const kids = getKids(editingRow.editGuests).filter((guest) => !guest.removed);
        if (parseKidsNames(editingRow.kidsNamesDraft).length > kids.length) {
            setEditModalError("There are more kids' names than children on this invite. Add a child or remove a name.");
            return;
        }

        const isSubmitted = editingRow.rsvpStatus === "submitted";
        const mappedGuests: AdminGuestEdit[] = editingRow.editGuests
            .filter((guest) => !guest.isNew && !guest.removed)
            .map((guest) => ({
            id: guest.id,
            churchInvited: guest.church,
            dinnerInvited: guest.dinner,
            customName: guest.isPlusOne && guest.customName.trim() ? guest.customName.trim() : null,
            churchAttending: isSubmitted ? Boolean(guest.church && guest.churchAttending) : false,
            dinnerAttending: isSubmitted ? Boolean(guest.dinner && guest.dinnerAttending) : false,
            dinnerMeal: guest.dinnerMeal,
            dietaryPreference: guest.dietaryPreference.trim(),
            remarks: guest.remarks.trim(),
            churchCheckedIn: guest.churchCheckedIn,
            dinnerCheckedIn: guest.dinnerCheckedIn,
        }));
        const addGuests = editingRow.editGuests
            .filter((guest) => guest.isNew)
            .map((guest) => ({
                slotType: guest.slotType === "child" ? ("child" as const) : ("plus_one" as const),
                customName: guest.customName.trim() || null,
                churchInvited: guest.church,
                dinnerInvited: guest.dinner,
            }));
        const removeGuestIds = editingRow.editGuests
            .filter((guest) => guest.removed && !guest.isNew)
            .map((guest) => guest.id);
        const original = rows.find((item) => item.id === editingRow.id);
        const nextCategory = cleanCategoryInput(editingRow.category);
        const categoryChanged = (original?.category ?? null) !== nextCategory;

        setSavingRsvpEdit(true);
        setEditModalError(null);
        let inviteSavedThisAttempt = false;
        try {
            const updatedInvite = await trackSave(
                updateAdminInviteGroup({
                    id: editingRow.id,
                    invitePassword: String(editingRow.invitePassword ?? "").trim(),
                    guests: mappedGuests,
                    notes: editingRow.notes ?? "",
                    groupName: editingRow.groupName,
                    addGuests,
                    removeGuestIds,
                    ...(categoryChanged ? { category: nextCategory } : {}),
                }),
            );
            inviteSavedThisAttempt = true;
            hasPartialEditSaveRef.current = true;
            if (updatedInvite) {
                setRows((currentRows) =>
                    currentRows.map((item) =>
                        item.id === editingRow.id ? { ...updatedInvite, rsvp: item.rsvp } : item,
                    ),
                );
            }

            if (!isSubmitted) {
                if (editingRow.rsvp && (editingRow.hasExistingRsvp ?? true)) {
                    await trackSave(deleteAdminRsvp(editingRow.rsvp.id));
                }
            } else if (editingRow.rsvp) {
                await trackSave(
                    updateAdminRsvp({
                        ...editingRow.rsvp,
                        responderName: editingRow.rsvp.responderName.trim() || editingRow.groupName.trim(),
                        generalNotes: editingRow.rsvp.generalNotes.trim(),
                    }),
                );
            }

            hasPartialEditSaveRef.current = false;
            closeEditModal();
            await loadAdminData();
        } catch (error) {
            const detail = error instanceof Error ? error.message : "Unable to save changes.";
            if (inviteSavedThisAttempt) {
                setEditModalError(
                    `Invite changes were saved, while the RSVP save failed (${detail}). Saving again is safe to retry.`,
                );
            } else {
                setEditModalError(detail);
            }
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
        setCheckInError(null);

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
            await trackSave(setAdminCheckIn(row.id, eventType, nextIds));
        } catch (error) {
            setCheckInError(error instanceof Error ? error.message : "Unable to update check-in.");
            await loadAdminData();
        }
    };

    const changeGuestTable = async (guestId: string, tableName: string | null) => {
        try {
            const result = await trackSave(setAdminGuestTable(guestId, tableName));
            const moved = new Set(result.guestIds);
            setRows((currentRows) =>
                currentRows.map((item) => ({
                    ...item,
                    notionSyncPending:
                        item.notionSyncPending ||
                        (result.notionPending && item.guests.some((guest) => moved.has(guest.id))),
                    guests: item.guests.map((guest) =>
                        moved.has(guest.id) ? { ...guest, tableName: result.tableName } : guest,
                    ),
                })),
            );
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to update table.");
        }
    };

    /**
     * Move an invite (drag, arrow keys, the category rail). The list updates first; if the save fails the invite
     * goes back to its old category and place and this resolves false, so the list can offer Try again.
     */
    const moveInvite = async (id: string, category: string | null, position: number): Promise<true | string> => {
        // Always the current invite: the save also writes its notes and password, so a stale copy would revert edits.
        const latest = rowsRef.current;
        const row = latest.find((item) => item.id === id);
        if (!row) return "That invite no longer exists.";
        const back = { category: row.category ?? null, position: currentPosition(latest, id) };
        setMessage(null);
        setRows((current) => applyMove(current, id, category, position));
        try {
            const saved = await trackSave(
                updateAdminInviteGroup({
                    id,
                    invitePassword: row.invitePassword ?? "",
                    notes: row.notes ?? "",
                    guests: [],
                    category,
                    position,
                }),
            );
            setRows((current) => current.map((item) => (item.id === id ? { ...item, ...saved, rsvp: item.rsvp } : item)));
            return true;
        } catch (error) {
            setRows((current) => applyMove(current, id, back.category, back.position));
            return error instanceof Error && error.message ? error.message : "The save did not go through.";
        }
    };

    const addInvite = async (name: string, category: string | null, position: number): Promise<void> => {
        setMessage(null);
        try {
            const created = await trackSave(createAdminInvite({ groupName: name, category, position }));
            setRows((current) => applyMove([...current, { ...created, rsvp: null }], created.id, category, position));
            void reloadLinks();
            setSummary(await getAdminSummary());
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to add the invite.");
        }
    };

    /** Accept (renames the guest, flagging the invite for Notion) or dismiss a guest's suggested name fix. */
    const resolveNameFix = async (row: AdminInviteRow, guest: InviteGuest, decision: NameFixDecision) => {
        const saved = await trackSave(
            updateAdminInviteGroup({
                id: row.id,
                invitePassword: row.invitePassword ?? "",
                notes: row.notes ?? "",
                guests: [],
                ...(decision.type === "accept"
                    ? { acceptNameFixes: [{ guestId: guest.id, name: decision.name }] }
                    : { dismissNameFixGuestIds: [guest.id] }),
            }),
        );
        setRows((current) => current.map((item) => (item.id === row.id ? { ...item, ...saved, rsvp: item.rsvp } : item)));
        void reloadLinks();
        setSummary((current) =>
            current ? { ...current, nameFixes: Math.max(0, (current.nameFixes ?? 0) - 1) } : current,
        );
    };

    const toggleGuestInvited = async (
        row: AdminInviteRow,
        guest: InviteGuest,
        event: "church" | "dinner",
        value: boolean,
    ) => {
        setMessage(null);
        try {
            const saved = await trackSave(
                updateAdminInviteGroup({
                    id: row.id,
                    invitePassword: row.invitePassword ?? "",
                    notes: row.notes ?? "",
                    guests: [
                        {
                            id: guest.id,
                            customName: guest.customName,
                            churchAttending: guest.churchAttending,
                            dinnerAttending: guest.dinnerAttending,
                            dinnerMeal: guest.dinnerMeal,
                            dietaryPreference: guest.dietaryPreference,
                            remarks: guest.remarks,
                            churchCheckedIn: guest.churchCheckedIn,
                            dinnerCheckedIn: guest.dinnerCheckedIn,
                            churchInvited: event === "church" ? value : guest.churchInvited,
                            dinnerInvited: event === "dinner" ? value : guest.dinnerInvited,
                        },
                    ],
                }),
            );
            setRows((current) => current.map((item) => (item.id === row.id ? { ...item, ...saved, rsvp: item.rsvp } : item)));
            void reloadLinks();
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to update the invite.");
        }
    };

    const removeGuest = async (row: AdminInviteRow, guest: InviteGuest) => {
        setMessage(null);
        try {
            const saved = await trackSave(
                updateAdminInviteGroup({
                    id: row.id,
                    invitePassword: row.invitePassword ?? "",
                    notes: row.notes ?? "",
                    guests: [],
                    removeGuestIds: [guest.id],
                }),
            );
            setRows((current) => current.map((item) => (item.id === row.id ? { ...item, ...saved, rsvp: item.rsvp } : item)));
            void reloadLinks();
            setSummary(await getAdminSummary());
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Unable to remove the guest.");
        }
    };

    const removeInvite = (row: AdminInviteRow, label = getInviteName(row)) => {
        setMessage(null);
        removal.schedule({ id: row.id, name: label });
    };

    /** Send every waiting change to Notion; the list reloads so each row shows where it stands. */
    const updateNotion = async () => {
        if (updatingNotion) return;
        setUpdatingNotion(true);
        setNotionUpdateFailed(false);
        setMessage(null);
        setNotice(null);
        try {
            const result = await sendChangesToNotion();
            await loadAdminData();
            const left = `${result.waiting} invite${result.waiting === 1 ? "" : "s"}`;
            if (result.waiting === 0) setNotice("Notion is up to date.");
            else if (result.failed) {
                setNotionUpdateFailed(true);
                setMessage(`${left} couldn't be sent to Notion. Open ⋯ and choose Try again.`);
            } else if (result.needsReview)
                setMessage(`${left} also changed in Notion. Open Review Notion edits in the ⋯ menu to choose what to keep.`);
            else setMessage(`${left} still waiting. Open ⋯ and choose Update Notion to continue.`);
        } catch (error) {
            await loadAdminData();
            setNotionUpdateFailed(true);
            setMessage(error instanceof Error ? error.message : "Unable to update Notion.");
        } finally {
            setUpdatingNotion(false);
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

    const loadInviteMessageData = async () => {
        setInviteMessageLoadError(null);
        setInviteMessageTemplates(null);
        setInviteMessageDeadline(null);
        try {
            const [templates, settings] = await Promise.all([getInviteMessageTemplates(), getRsvpSettings()]);
            setInviteMessageTemplates(templates);
            setInviteMessageDeadline(settings.rsvpDeadline);
        } catch (error) {
            setInviteMessageLoadError(error instanceof Error ? error.message : "Unable to load invite message.");
        }
    };

    const openInviteMessage = async (row: AdminInviteRow) => {
        if (inviteMessageModalCloseTimeoutRef.current) {
            window.clearTimeout(inviteMessageModalCloseTimeoutRef.current);
            inviteMessageModalCloseTimeoutRef.current = null;
        }

        setMessage(null);
        setInviteMessageRow(row);
        setInviteMessageModalOpen(true);
        await loadInviteMessageData();
    };

    function closeEditModal() {
        const shouldRefreshAfterPartialSave = hasPartialEditSaveRef.current;
        hasPartialEditSaveRef.current = false;
        setEditModalOpen(false);
        if (editModalCloseTimeoutRef.current) {
            window.clearTimeout(editModalCloseTimeoutRef.current);
        }
        editModalCloseTimeoutRef.current = window.setTimeout(() => {
            setEditingRow(null);
            setEditModalError(null);
            editModalCloseTimeoutRef.current = null;
        }, MODAL_CLOSE_ANIMATION_MS);

        if (shouldRefreshAfterPartialSave) {
            void loadAdminData();
        }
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
            setInviteMessageLoadError(null);
            inviteMessageModalCloseTimeoutRef.current = null;
        }, MODAL_CLOSE_ANIMATION_MS);
    }

    const updateInviteStatus = async (row: AdminInviteRow, invitedAt: string | null) => {
        const updated = await trackSave(updateAdminInviteStatus(row.id, invitedAt));
        setRows((value) =>
            value.map((item) =>
                item.id === row.id
                    ? {
                          ...item,
                          invitedAt: updated.invitedAt ?? null,
                          notionSyncPending: item.notionSyncPending || updated.notionSyncPending,
                      }
                    : item,
            ),
        );
        setInviteMessageRow((value) =>
            value?.id === row.id ? { ...value, invitedAt: updated.invitedAt ?? null } : value,
        );
    };

    useEffect(() => {
        let active = true;

        void trackSave(fetchAdminData())
            .then(({ nextSummary, nextRows, nextActiveEvent }) => {
                if (!active) return;

                setSummary(nextSummary);
                setRows(nextRows);
                setRowsLoaded(true);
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
    }, [fetchAdminData, trackSave]);

    // Deep links such as /admin?tab=settings#invite-message-settings scroll to their section.
    useEffect(() => {
        if (!hash) return;
        document.getElementById(hash.slice(1))?.scrollIntoView();
    }, [activeTab, hash]);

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
        <Layout linksWaiting={links.waiting.count}>
            <main className="bg-linen/50 pb-14 pt-28">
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
                                            aria-pressed={activeCheckInEvent === "ceremony"}
                                            onClick={() => void handleActiveEventChange("ceremony")}
                                            className={`inline-flex ${controlHeightClass} cursor-pointer items-center justify-center rounded-xs px-5 text-xs font-semibold uppercase tracking-[0.16em] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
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
                                            aria-pressed={activeCheckInEvent === "dinner"}
                                            onClick={() => void handleActiveEventChange("dinner")}
                                            className={`inline-flex ${controlHeightClass} cursor-pointer items-center justify-center rounded-xs px-5 text-xs font-semibold uppercase tracking-[0.16em] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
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
                        {removal.pending ? <InviteRemovedBar removal={removal.pending} onUndo={removal.undo} /> : null}
                        {notice && !message ? (
                            <p
                                role="status"
                                className="mt-4 rounded-xs border border-olive/40 bg-olive/5 px-4 py-3 text-sm text-ink"
                            >
                                {notice}
                            </p>
                        ) : null}
                        {message ? (
                            <p
                                role="alert"
                                className="mt-4 rounded-xs border border-plum/20 bg-bloom-blush px-4 py-3 text-sm text-plum"
                            >
                                {message}
                            </p>
                        ) : null}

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
                            saveError={editModalError}
                            categories={listCategories(rows)}
                            removing={false}
                            onRemove={() => {
                                const row = rows.find((item) => item.id === editingRow?.id);
                                closeEditModal();
                                if (row) removeInvite(row);
                            }}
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
                            loadError={inviteMessageLoadError}
                            onRetryLoad={() => void loadInviteMessageData()}
                            onPreviewInvite={(row) => setPreviewInviteId(row.id)}
                            onMarkInvited={(row) => updateInviteStatus(row, new Date().toISOString())}
                            onClearInvited={(row) => updateInviteStatus(row, null)}
                            onClose={closeInviteMessageModal}
                        />

                        <InviteCardPreviewModal
                            open={previewInviteId !== null}
                            rows={visibleRows}
                            activeRowId={previewInviteId}
                            onSelectRowId={setPreviewInviteId}
                            onEditInvite={(row) => {
                                setPreviewInviteId(null);
                                if (editModalCloseTimeoutRef.current) {
                                    window.clearTimeout(editModalCloseTimeoutRef.current);
                                    editModalCloseTimeoutRef.current = null;
                                }
                                hasPartialEditSaveRef.current = false;
                                setEditModalError(null);
                                setEditingRow(createEditState(row));
                                setEditModalOpen(true);
                            }}
                            onClose={() => setPreviewInviteId(null)}
                        />

                        {activeTab === "overview" ? (
                            <div className="mt-8 space-y-8">
                                {summary && !adminDataRefreshing ? (
                                    <div className="space-y-4">
                                        <AdminSummaryLine
                                            line={summaryLine(summary, rows)}
                                            open={summaryOpen}
                                            onToggle={() => setSummaryOpen((value) => !value)}
                                            controlsId="summary"
                                        />
                                        {summaryOpen ? (
                                            <AdminSummaryCards
                                                summary={summary}
                                                churchCheckedIn={checkInSummary.churchCheckedIn}
                                                dinnerCheckedIn={checkInSummary.dinnerCheckedIn}
                                            />
                                        ) : null}
                                    </div>
                                ) : (
                                    <AdminSummaryLineSkeleton />
                                )}
                                {links.waiting.count ? (
                                    <Button
                                        variant="secondary"
                                        className="w-full text-apricot! sm:w-auto"
                                        onClick={() => {
                                            setSearchParams({ tab: "links" });
                                            window.scrollTo({ top: 0, behavior: "smooth" });
                                        }}
                                    >
                                        {links.waiting.count} waiting for you
                                    </Button>
                                ) : null}
                                <InviteGroupsSection
                                    rows={visibleRows}
                                    filter={filter}
                                    onFilterChange={setFilter}
                                    onSyncNotion={() => setNotionSyncOpen(true)}
                                    onUpdateNotion={() => void updateNotion()}
                                    updatingNotion={updatingNotion}
                                    notionUpdateFailed={notionUpdateFailed}
                                    onRefresh={() => void loadAdminData()}
                                    loading={adminDataLoading || adminDataRefreshing}
                                    refreshing={adminDataRefreshing}
                                    onExport={exportCsv}
                                    onToggleCheckIn={(row, eventType, guestId) =>
                                        void toggleCheckIn(row, eventType, guestId)
                                    }
                                    onInviteMessage={(row) => void openInviteMessage(row)}
                                    onPreviewInvite={(row) => setPreviewInviteId(row.id)}
                                    onMarkInvited={(row) => updateInviteStatus(row, new Date().toISOString())}
                                    onClearInvited={(row) => updateInviteStatus(row, null)}
                                    onMoveInvite={moveInvite}
                                    onAddInvite={addInvite}
                                    onRemoveGuest={(row, guest) => void removeGuest(row, guest)}
                                    onRemoveInvite={removeInvite}
                                    onResolveNameFix={resolveNameFix}
                                    onToggleGuestInvited={(row, guest, event, value) =>
                                        void toggleGuestInvited(row, guest, event, value)
                                    }
                                    onEditRsvp={(row) => {
                                        if (editModalCloseTimeoutRef.current) {
                                            window.clearTimeout(editModalCloseTimeoutRef.current);
                                            editModalCloseTimeoutRef.current = null;
                                        }
                                        hasPartialEditSaveRef.current = false;
                                        setEditModalError(null);
                                        setEditingRow(createEditState(row));
                                        setEditModalOpen(true);
                                    }}
                                />
                            </div>
                        ) : null}

                        {activeTab === "links" ? (
                            <AdminLinksTab
                                links={links}
                                rows={visibleRows}
                                loading={adminDataLoading}
                                rowsLoaded={rowsLoaded}
                                removalPending={Boolean(removal.pending)}
                                onRemoveInvite={removeInvite}
                            />
                        ) : null}

                        {activeTab === "check-in" ? (
                            <div className="mt-8 space-y-8">
                                <AdminCheckInRoster
                                    rows={visibleRows}
                                    activeEvent={activeCheckInEvent}
                                    onEventChange={handleActiveEventChange}
                                    savingEvent={savingActiveEvent}
                                    refreshing={adminDataRefreshing}
                                    onRefresh={() => void loadAdminData()}
                                    onToggleCheckIn={(row, eventType, guestId) =>
                                        void toggleCheckIn(row, eventType, guestId)
                                    }
                                    onTableChange={changeGuestTable}
                                    checkInError={checkInError}
                                />
                                <AdminCheckInQrCard activeEvent={activeCheckInEvent} />
                            </div>
                        ) : null}

                        {activeTab === "content" ? <AdminContentTab /> : null}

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

function AdminSummaryLineSkeleton() {
    return (
        <section id="summary" className="scroll-mt-24" aria-label="Loading summary">
            <div className="flex min-h-11 items-center gap-6 rounded-xs border border-taupe/15 bg-white/95 px-4 py-2 shadow-xs">
                {Array.from({ length: 4 }).map((_, index) => (
                    <div key={index} className="h-4 w-32 animate-pulse rounded-xs bg-taupe/15" />
                ))}
            </div>
        </section>
    );
}
