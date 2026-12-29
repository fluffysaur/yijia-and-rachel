import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AuthProvider } from "../components/auth/AuthContext";
import { ContentProvider } from "../components/content/ContentContext";
import { RsvpModalProvider } from "../components/RsvpModal";
import * as generalInvites from "../lib/generalInvites";
import * as repository from "../lib/rsvpRepository";
import type { AdminInviteRow } from "../components/admin";
import type { AdminSummary } from "../types/rsvp";
import { AdminPage } from "./AdminPage";

const mockPassword = ["mock", "invite", "pass"].join("-");

const mockSummary: AdminSummary = {
    totalInviteGroups: 1,
    repliedGroups: 1,
    declinedGroups: 0,
    nameFixes: 0,
    church: { invited: 1, attending: 1, declined: 0, awaiting: 0 },
    dinner: { invited: 1, attending: 1, declined: 0, awaiting: 0 },
    mealCounts: {
        "Standard (Chinese Banquet)": 1,
        Halal: 0,
        Vegetarian: 0,
    },
};

function makeRow({ withRsvp = true }: { withRsvp?: boolean } = {}): AdminInviteRow {
    return {
        id: "invite-1",
        groupName: "Demo Family",
        notes: "Initial note",
        invitedAt: "2026-09-01T00:00:00.000Z",
        invitePassword: mockPassword,
        guests: [
            {
                id: "guest-1",
                sortOrder: 0,
                name: "Demo Guest",
                isPlusOne: false,
                customName: null,
                churchInvited: true,
                dinnerInvited: true,
                churchAttending: withRsvp,
                dinnerAttending: withRsvp,
                dinnerMeal: "Standard (Chinese Banquet)",
                dietaryPreference: "",
                remarks: "",
                churchCheckedIn: false,
                dinnerCheckedIn: false,
            },
        ],
        rsvp: withRsvp
            ? {
                  id: "rsvp-1",
                  inviteGroupId: "invite-1",
                  responderName: "Demo Guest",
                  generalNotes: "Looking forward",
                  lockedForGuestEdit: true,
                  submittedAt: "2026-09-01T10:00:00.000Z",
                  updatedAt: "2026-09-01T10:00:00.000Z",
              }
            : null,
    };
}

function setupAdminLoad(row: AdminInviteRow = makeRow()) {
    // In demo mode the links overview reads the invites itself, which the live route does not.
    vi.spyOn(generalInvites, "getGeneralInvitesOverview").mockResolvedValue({
        links: [],
        requests: [],
        duplicates: [],
        waitingCount: 0,
    });
    vi.spyOn(repository, "getAdminSummary").mockResolvedValue(mockSummary);
    vi.spyOn(repository, "listAdminInvites").mockResolvedValue([row]);
    vi.spyOn(repository, "getActiveCheckInEvent").mockResolvedValue("ceremony");
}

/** Finds the buttons by label and text: a role lookup over the whole admin page is slow enough to time out under load. */
function openEditModal(inviteName: string) {
    fireEvent.click(screen.getByLabelText(`Actions for ${inviteName}`));
    fireEvent.click(screen.getAllByText("Edit").at(-1) as HTMLElement);

    return screen.getByRole("dialog", { name: "Edit Invite & RSVP" });
}

async function renderAdminAndOpenEditModal(row: AdminInviteRow = makeRow()) {
    setupAdminLoad(row);

    render(
        <MemoryRouter initialEntries={["/admin"]}>
            <AuthProvider>
                <ContentProvider>
                    <RsvpModalProvider>
                        <AdminPage />
                    </RsvpModalProvider>
                </ContentProvider>
            </AuthProvider>
        </MemoryRouter>,
    );

    await screen.findByLabelText("Actions for Demo Family");
    return openEditModal("Demo Family");
}

describe("AdminPage Edit Invite & RSVP save errors", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("shows missing password error inside the modal without rendering a behind-modal banner", async () => {
        const updateInviteSpy = vi.spyOn(repository, "updateAdminInviteGroup");
        const dialog = await renderAdminAndOpenEditModal();

        fireEvent.change(within(dialog).getByLabelText("Invite password"), { target: { value: "   " } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        const alert = within(dialog).getByRole("alert");
        expect(alert).toHaveTextContent("Invite password is required.");
        expect(screen.getAllByRole("alert")).toHaveLength(1);
        expect(updateInviteSpy).not.toHaveBeenCalled();
        expect(dialog).toHaveAttribute("aria-hidden", "false");
    });

    it("shows invite save errors inside the modal when updateAdminInviteGroup fails", async () => {
        const updateInviteSpy = vi
            .spyOn(repository, "updateAdminInviteGroup")
            .mockRejectedValue(new Error("Invite password must be unique."));
        const updateRsvpSpy = vi.spyOn(repository, "updateAdminRsvp");
        const deleteRsvpSpy = vi.spyOn(repository, "deleteAdminRsvp");

        const dialog = await renderAdminAndOpenEditModal();
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        await waitFor(() => {
            expect(within(dialog).getByRole("alert")).toHaveTextContent("Invite password must be unique.");
        });
        expect(screen.getAllByRole("alert")).toHaveLength(1);
        expect(updateInviteSpy).toHaveBeenCalledTimes(1);
        expect(updateRsvpSpy).not.toHaveBeenCalled();
        expect(deleteRsvpSpy).not.toHaveBeenCalled();
        expect(dialog).toHaveAttribute("aria-hidden", "false");
    });

    it("states that invite changes were saved when RSVP update fails and allows safe retry", async () => {
        const row = makeRow({ withRsvp: true });
        const updatedGroup = { ...row, notes: "Updated internal note" };
        const updateInviteSpy = vi
            .spyOn(repository, "updateAdminInviteGroup")
            .mockResolvedValue(updatedGroup);
        const updateRsvpSpy = vi
            .spyOn(repository, "updateAdminRsvp")
            .mockRejectedValueOnce(new Error("RSVP endpoint unavailable"))
            .mockResolvedValueOnce(undefined);

        const dialog = await renderAdminAndOpenEditModal(row);

        fireEvent.change(within(dialog).getByLabelText("Internal notes"), {
            target: { value: "Updated internal note" },
        });
        fireEvent.change(within(dialog).getByLabelText("Guest RSVP remarks"), {
            target: { value: "Updated guest remark" },
        });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        await waitFor(() => {
            const alert = within(dialog).getByRole("alert");
            expect(alert).toHaveTextContent(/invite changes were saved/i);
            expect(alert).toHaveTextContent(/rsvp save failed/i);
            expect(alert).toHaveTextContent(/RSVP endpoint unavailable/);
            expect(alert).toHaveTextContent(/safe to retry/i);
        });
        expect(screen.getAllByRole("alert")).toHaveLength(1);
        expect(dialog).toHaveAttribute("aria-hidden", "false");
        expect(within(dialog).getByLabelText("Guest RSVP remarks")).toHaveValue("Updated guest remark");

        // Retry with preserved edits
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        await waitFor(() => {
            expect(updateRsvpSpy).toHaveBeenCalledTimes(2);
            expect(dialog).toHaveAttribute("aria-hidden", "true");
        });
        expect(updateInviteSpy).toHaveBeenCalledTimes(2);
        expect(updateRsvpSpy).toHaveBeenLastCalledWith(
            expect.objectContaining({
                id: "rsvp-1",
                inviteGroupId: "invite-1",
                generalNotes: "Updated guest remark",
            }),
        );
    });

    async function failFirstRsvpDelete(row: AdminInviteRow) {
        const updateInviteSpy = vi.spyOn(repository, "updateAdminInviteGroup").mockResolvedValue({
            ...row,
            guests: row.guests.map((guest) => ({ ...guest, churchAttending: false, dinnerAttending: false })),
        });
        const deleteRsvpSpy = vi
            .spyOn(repository, "deleteAdminRsvp")
            .mockRejectedValueOnce(new Error("Delete failed"))
            .mockResolvedValueOnce(undefined);

        const dialog = await renderAdminAndOpenEditModal(row);

        fireEvent.change(within(dialog).getByLabelText("RSVP status"), { target: { value: "pending" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        fireEvent.click(await within(dialog).findByRole("button", { name: "Delete reply & save" }));

        return { dialog, updateInviteSpy, deleteRsvpSpy };
    }

    it("states that invite changes were saved when deleting an existing RSVP fails", async () => {
        const { dialog } = await failFirstRsvpDelete(makeRow({ withRsvp: true }));

        const alert = await within(dialog).findByRole("alert");
        await waitFor(() => {
            expect(alert).toHaveTextContent(/invite changes were saved/i);
            expect(alert).toHaveTextContent(/rsvp save failed/i);
            expect(alert).toHaveTextContent(/Delete failed/);
            expect(alert).toHaveTextContent(/safe to retry/i);
        });
        expect(dialog).toHaveAttribute("aria-hidden", "false");
        expect(within(dialog).getByLabelText("Invite password")).not.toBeDisabled();
    });

    it("unlocks retry after deleting an existing RSVP fails", async () => {
        const { dialog, updateInviteSpy, deleteRsvpSpy } = await failFirstRsvpDelete(makeRow({ withRsvp: true }));
        await within(dialog).findByRole("alert");

        fireEvent.click(await within(dialog).findByRole("button", { name: "Save" }));
        fireEvent.click(await within(dialog).findByRole("button", { name: "Delete reply & save" }));

        await waitFor(() => {
            expect(deleteRsvpSpy).toHaveBeenCalledTimes(2);
            expect(dialog).toHaveAttribute("aria-hidden", "true");
        });
        expect(updateInviteSpy).toHaveBeenCalledTimes(2);
    });

    it("refreshes dashboard data when closing the modal after a partial save", async () => {
        const row = makeRow({ withRsvp: true });
        vi.spyOn(repository, "updateAdminInviteGroup").mockResolvedValue({ ...row, notes: "Saved note" });
        vi.spyOn(repository, "updateAdminRsvp").mockRejectedValue(new Error("RSVP endpoint unavailable"));

        const dialog = await renderAdminAndOpenEditModal(row);
        const listInvitesSpy = vi.mocked(repository.listAdminInvites);
        expect(listInvitesSpy).toHaveBeenCalledTimes(1);

        fireEvent.change(within(dialog).getByLabelText("Internal notes"), { target: { value: "Saved note" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        await waitFor(() => {
            expect(within(dialog).getByRole("alert")).toHaveTextContent(/invite changes were saved/i);
        });

        fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

        await waitFor(() => {
            expect(listInvitesSpy).toHaveBeenCalledTimes(2);
        });
    });
});

describe("AdminPage active event toggle", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("exposes the selected event through aria-pressed", async () => {
        setupAdminLoad();
        vi.spyOn(repository, "setActiveCheckInEvent").mockResolvedValue("dinner");

        render(
            <MemoryRouter initialEntries={["/admin?tab=check-in"]}>
                <AuthProvider>
                    <ContentProvider>
                        <RsvpModalProvider>
                            <AdminPage />
                        </RsvpModalProvider>
                    </ContentProvider>
                </AuthProvider>
            </MemoryRouter>,
        );

        const church = await screen.findByRole("button", { name: "Church" });
        const dinner = screen.getByRole("button", { name: "Dinner" });
        await waitFor(() => expect(church).toHaveAttribute("aria-pressed", "true"));
        expect(dinner).toHaveAttribute("aria-pressed", "false");

        fireEvent.click(dinner);

        await waitFor(() => expect(dinner).toHaveAttribute("aria-pressed", "true"));
        expect(church).toHaveAttribute("aria-pressed", "false");
    });
});

function renderAdmin() {
    return render(
        <MemoryRouter initialEntries={["/admin"]}>
            <AuthProvider>
                <ContentProvider>
                    <RsvpModalProvider>
                        <AdminPage />
                    </RsvpModalProvider>
                </ContentProvider>
            </AuthProvider>
        </MemoryRouter>,
    );
}

describe("AdminPage summary line", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("folds the summary into one line that opens the full cards", async () => {
        setupAdminLoad();
        renderAdmin();

        const line = await screen.findByRole("button", { name: /1 of 1 invites replied/ });
        expect(line).toHaveTextContent("1 coming to church");
        expect(line).toHaveTextContent("1 coming to dinner");
        expect(line).toHaveTextContent("0 not invited yet");
        expect(screen.queryByRole("heading", { name: "Dinner meals" })).toBeNull();

        fireEvent.click(line);
        expect(line).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByRole("region", { name: "Summary" })).toBeInTheDocument();
        fireEvent.click(line);
        expect(screen.queryByRole("region", { name: "Summary" })).toBeNull();
    });
});

describe("AdminPage quiet refresh on a tab switch", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    const rowIn = (id: string, name: string, category: string, sortOrder: number): AdminInviteRow => ({
        ...makeRow(),
        id,
        groupName: name,
        category,
        sortOrder,
        guests: [{ ...makeRow().guests[0], id: `${id}-g` }],
    });
    const oldRows = [rowIn("a", "Alpha", "Family", 0), rowIn("b", "Bravo", "Family", 1), rowIn("c", "Charlie", "Friends", 0)];
    const movedRows = [oldRows[0], { ...oldRows[1], category: "Friends" }, oldRows[2]];

    function setup() {
        setupAdminLoad();
        const list = vi.mocked(repository.listAdminInvites);
        list.mockResolvedValue(oldRows);
        return list;
    }
    /** The next fetch of the invites waits until released, then returns what was there before. */
    function delayNextFetch(list: ReturnType<typeof setup>) {
        let release = () => {};
        list.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    release = () => resolve(oldRows);
                }),
        );
        return () => release();
    }
    const openTab = (name: string) => fireEvent.click(screen.getAllByRole("button", { name, hidden: true })[0]);
    const inFriends = () =>
        within(document.querySelector<HTMLElement>("tbody[data-drop-category='Friends']") as HTMLElement).queryByLabelText(
            "Expand Bravo",
        );

    it("keeps a move made while the fetch was on its way, then fetches again", async () => {
        const list = setup();
        const update = vi.spyOn(repository, "updateAdminInviteGroup").mockResolvedValue({ ...movedRows[1] });
        renderAdmin();
        await screen.findByLabelText("Expand Bravo");

        openTab("Settings");
        const release = delayNextFetch(list);
        list.mockResolvedValue(movedRows);
        openTab("Overview");
        await waitFor(() => expect(list).toHaveBeenCalledTimes(2));

        fireEvent.keyDown(screen.getByLabelText("Expand Bravo"), { key: "ArrowDown" });
        await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
        release();

        await waitFor(() => expect(list).toHaveBeenCalledTimes(3));
        expect(inFriends()).toBeInTheDocument();
    });

    it("waits for a save still on its way before fetching", async () => {
        const list = setup();
        let finishSave = () => {};
        vi.spyOn(repository, "updateAdminInviteGroup").mockImplementation(
            () =>
                new Promise((resolve) => {
                    finishSave = () => resolve({ ...movedRows[1] });
                }),
        );
        renderAdmin();
        fireEvent.keyDown(await screen.findByLabelText("Expand Bravo"), { key: "ArrowDown" });

        openTab("Settings");
        openTab("Overview");
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(list).toHaveBeenCalledTimes(1);

        list.mockResolvedValue(movedRows);
        finishSave();
        await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
        expect(inFriends()).toBeInTheDocument();
    });
});

describe("AdminPage moving an invite", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    function rowIn(id: string, name: string, category: string, sortOrder: number): AdminInviteRow {
        return { ...makeRow(), id, groupName: name, category, sortOrder, guests: [{ ...makeRow().guests[0], id: `${id}-g` }] };
    }

    /**
     * Runs `action` the moment `ready` turns true on screen. React shows a change before it runs that change's
     * useEffect callbacks, so this is the earliest a click or key press can land.
     */
    async function actAsSoonAs(ready: () => boolean, action: () => void) {
        let done = false;
        const observer = new MutationObserver(() => {
            if (done || !ready()) return;
            done = true;
            action();
        });
        observer.observe(document.body, { subtree: true, childList: true, attributes: true });
        try {
            await waitFor(() => expect(done).toBe(true), { timeout: 2000 });
        } finally {
            observer.disconnect();
        }
    }

    /** A small stand-in server: saves are kept, so a reload returns them. */
    function setupServer() {
        const rows = [rowIn("a", "Alpha", "Family", 0), rowIn("b", "Bravo", "Family", 1), rowIn("c", "Charlie", "Friends", 0)];
        vi.spyOn(repository, "getAdminSummary").mockResolvedValue(mockSummary);
        vi.spyOn(repository, "getActiveCheckInEvent").mockResolvedValue("ceremony");
        let stored = rows;
        vi.spyOn(repository, "listAdminInvites").mockImplementation(async () => stored);
        vi.spyOn(repository, "updateAdminRsvp").mockResolvedValue(undefined);
        return vi.spyOn(repository, "updateAdminInviteGroup").mockImplementation(async (input) => {
            const saved = {
                ...(stored.find((item) => item.id === input.id) as AdminInviteRow),
                category: input.category ?? "Family",
                notes: input.notes,
            };
            stored = stored.map((item) => (item.id === input.id ? saved : item));
            return saved;
        });
    }

    it("puts the invite back and offers Try again when the save fails", async () => {
        vi.spyOn(repository, "getAdminSummary").mockResolvedValue(mockSummary);
        vi.spyOn(repository, "getActiveCheckInEvent").mockResolvedValue("ceremony");
        vi.spyOn(repository, "listAdminInvites").mockResolvedValue([
            rowIn("a", "Alpha", "Family", 0),
            rowIn("b", "Bravo", "Family", 1),
            rowIn("c", "Charlie", "Friends", 0),
        ]);
        const update = vi.spyOn(repository, "updateAdminInviteGroup").mockRejectedValue(new Error("offline"));
        renderAdmin();

        const handle = await screen.findByLabelText("Expand Bravo");
        fireEvent.keyDown(handle, { key: "ArrowDown" });

        expect(await screen.findByRole("alert")).toHaveTextContent("Could not move Bravo: offline. It is back where it was.");
        const table = screen.getByRole("table", { name: "Invites table" });
        const family = table.querySelector("tbody[data-drop-category='Family']") as HTMLElement;
        expect(within(family).getByRole("button", { name: "Expand Bravo" })).toBeInTheDocument();
        expect(update).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByText("Try again"));
        await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    });

    it("moves an invite on a key press that lands as soon as the list shows", async () => {
        const update = setupServer();
        renderAdmin();

        const expandBravo = () => document.querySelector<HTMLElement>("[aria-label='Expand Bravo']");
        await actAsSoonAs(
            () => expandBravo() !== null,
            () => expandBravo()?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })),
        );

        await waitFor(() => expect(update).toHaveBeenCalledTimes(1), { timeout: 2000 });
        expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ id: "b", category: "Friends" }));
    });

    it("Undo sends the notes as they are now, not as they were when the invite was moved", async () => {
        const update = setupServer();
        renderAdmin();

        fireEvent.keyDown(await screen.findByLabelText("Expand Bravo"), { key: "ArrowDown" });
        expect(await screen.findByRole("status", {}, { timeout: 2000 })).toHaveTextContent("Moved Bravo to Friends");

        const undo = screen.getByText("Undo");
        const dialog = openEditModal("Bravo");
        fireEvent.change(within(dialog).getByLabelText("Internal notes"), { target: { value: "Seat by the door" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await actAsSoonAs(
            () => dialog.getAttribute("aria-hidden") === "true",
            () => undo.click(),
        );

        // The move, the edit, then the Undo.
        await waitFor(() => expect(update).toHaveBeenCalledTimes(3), { timeout: 2000 });
        expect(update).toHaveBeenLastCalledWith(
            expect.objectContaining({ id: "b", category: "Family", notes: "Seat by the door" }),
        );
    });

    it("places a drop made as soon as the list changes by the order now on screen", async () => {
        vi.spyOn(repository, "getAdminSummary").mockResolvedValue(mockSummary);
        vi.spyOn(repository, "getActiveCheckInEvent").mockResolvedValue("ceremony");
        vi.spyOn(repository, "listAdminInvites").mockResolvedValue(
            ["Alpha", "Bravo", "Charlie", "Delta"].map((name, index) => rowIn(name[0], name, "Family", index)),
        );
        let failFirstSave = () => {};
        const update = vi
            .spyOn(repository, "updateAdminInviteGroup")
            .mockImplementationOnce(
                () =>
                    new Promise((_, reject) => {
                        failFirstSave = () => reject(new Error("offline"));
                    }),
            )
            .mockReturnValue(new Promise(() => {}));
        renderAdmin();

        // The desktop table only: the phone list is in the DOM too and has its own drag.
        const table = () => document.querySelector<HTMLElement>("[aria-label='Invites table']");
        const rowEl = (id: string) => table()?.querySelector<HTMLElement>(`[data-invite-row='${id}']`) as HTMLElement;
        const order = () =>
            [...(table()?.querySelectorAll<HTMLElement>("[data-invite-row]") ?? [])]
                .map((row) => row.dataset.inviteRow)
                .join("");
        await waitFor(() => expect(order()).toBe("ABCD"));
        fireEvent.keyDown(within(rowEl("C")).getByLabelText("Expand Charlie"), { key: "ArrowUp" });
        expect(order()).toBe("ACBD");

        // jsdom has no layout: say which row is under the pointer and where it sits. Delta is held over Bravo's top half.
        const originalElementFromPoint = document.elementFromPoint;
        document.elementFromPoint = () => rowEl("B");
        vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 500, 48));
        try {
            fireEvent.pointerDown(rowEl("D"), { button: 0, clientX: 10, clientY: 200 });
            fireEvent.pointerMove(window, { clientX: 10, clientY: 110 });

            // The first move fails and the list goes back while Delta is still held, then Delta is dropped.
            failFirstSave();
            await actAsSoonAs(
                () => order() === "ABCD",
                () => window.dispatchEvent(new PointerEvent("pointerup")),
            );
        } finally {
            document.elementFromPoint = originalElementFromPoint;
        }

        await waitFor(() => expect(update).toHaveBeenCalledTimes(2), { timeout: 2000 });
        await waitFor(() => expect(order()).toBe("ADBC"), { timeout: 2000 });
        expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ id: "D", position: 1 }));
    });
});
