import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { InviteGroupsSection } from "./InviteGroupsSection";
import type { AdminInviteRow } from "../types";
import type { InviteGuest } from "../../../types/rsvp";

function render(ui: ReactElement) {
    return rtlRender(ui, { wrapper: MemoryRouter });
}

function guest(id: string): InviteGuest {
    return {
        id,
        sortOrder: 0,
        name: id,
        isPlusOne: false,
        customName: null,
        churchInvited: true,
        dinnerInvited: true,
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Standard (Chinese Banquet)",
        dietaryPreference: "",
        remarks: "",
        churchCheckedIn: false,
        dinnerCheckedIn: false,
    };
}

function invite(id: string, name: string, category: string | null, sortOrder: number, replied = true): AdminInviteRow {
    return {
        id,
        groupName: name,
        category,
        sortOrder,
        invitedAt: "2026-09-01T00:00:00.000Z",
        guests: [guest(`${id}-g`)],
        rsvp: replied
            ? {
                  id: `rsvp-${id}`,
                  inviteGroupId: id,
                  responderName: name,
                  generalNotes: "",
                  lockedForGuestEdit: false,
                  submittedAt: "2026-09-01T10:00:00.000Z",
                  updatedAt: "2026-09-01T10:00:00.000Z",
              }
            : null,
    };
}

const rows: AdminInviteRow[] = [
    invite("a", "Alpha", "Family", 0),
    invite("b", "Bravo", "Family", 1, false),
    invite("c", "Charlie", "Friends", 0),
    invite("d", "Delta", "Friends", 1),
    invite("e", "Echo", null, 0),
];

const baseProps = {
    onSyncNotion: vi.fn(),
    onRefresh: vi.fn(),
    loading: false,
    refreshing: false,
    onExport: vi.fn(),
    onToggleCheckIn: vi.fn(),
    onInviteMessage: vi.fn(),
    onEditRsvp: vi.fn(),
};

function stubMatchMedia(matches: (query: string) => boolean) {
    window.matchMedia = ((query: string) => ({
        matches: matches(query),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
    Reflect.deleteProperty(window, "matchMedia");
});

function Harness(extra: Partial<React.ComponentProps<typeof InviteGroupsSection>> = {}) {
    const [filter, setFilter] = useState("");
    return <InviteGroupsSection {...baseProps} rows={rows} filter={filter} onFilterChange={setFilter} {...extra} />;
}

function masterNames() {
    return Array.from(
        screen.getByRole("table", { name: "Invites table" }).querySelectorAll<HTMLElement>("[data-invite-row]"),
    ).map((row) => row.querySelector("button")?.getAttribute("aria-label")?.replace(/^(Expand|Collapse) /, ""));
}

describe("category rail from xl", () => {
    it("shows the rail instead of the picker, narrows every view to one category and hides the headings", () => {
        stubMatchMedia((query) => query.includes("min-width"));
        render(<Harness />);
        expect(screen.queryByRole("button", { name: /^Category:/ })).toBeNull();
        const table = screen.getByRole("table", { name: "Invites table" });
        expect(within(table).getAllByRole("rowheader")).toHaveLength(3);

        fireEvent.click(screen.getByRole("radio", { name: /^Friends/ }));
        expect(masterNames()).toEqual(["Charlie", "Delta"]);
        expect(within(table).queryAllByRole("rowheader")).toHaveLength(0);

        fireEvent.click(screen.getByRole("button", { name: "Church" }));
        expect(within(screen.getByRole("table")).getAllByRole("checkbox")).toHaveLength(2);
        fireEvent.click(screen.getByRole("button", { name: "Dinner" }));
        expect(within(screen.getByRole("table")).getAllByRole("checkbox")).toHaveLength(2);

        fireEvent.click(screen.getByRole("radio", { name: /^All invites/ }));
        fireEvent.click(screen.getByRole("button", { name: "Master" }));
        expect(masterNames()).toHaveLength(5);
    });

    it("combines the category with search and the other filters, and Clear filters resets all of them", () => {
        stubMatchMedia((query) => query.includes("min-width"));
        render(<Harness />);
        fireEvent.click(screen.getByRole("radio", { name: /^Family/ }));
        expect(masterNames()).toEqual(["Alpha", "Bravo"]);

        fireEvent.change(screen.getByLabelText("Filter RSVP status"), { target: { value: "pending" } });
        expect(masterNames()).toEqual(["Bravo"]);

        fireEvent.change(screen.getByLabelText("Filter invites"), { target: { value: "alpha" } });
        expect(screen.getAllByText("No invites match").length).toBeGreaterThan(0);

        fireEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[0]);
        expect(masterNames()).toHaveLength(5);
        expect(screen.getByRole("radio", { name: /^All invites/ })).toHaveAttribute("aria-checked", "true");
    });

    it("keeps reordering on for a category alone and turns it off, with a note, for search or another filter", () => {
        stubMatchMedia((query) => query.includes("min-width"));
        render(<Harness onMoveInvite={vi.fn()} onAddInvite={vi.fn()} />);
        fireEvent.click(screen.getByRole("radio", { name: /^Family/ }));
        expect(screen.getByRole("button", { name: "Expand Alpha" }).closest("tr")?.className).toContain("cursor-grab");
        fireEvent.click(screen.getByRole("button", { name: "Actions for Alpha" }));
        expect(screen.getByRole("button", { name: "Move up" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Move down" })).toBeEnabled();
        fireEvent.keyDown(document, { key: "Escape" });
        expect(screen.queryByText(/Clear the search and filters/)).toBeNull();

        fireEvent.change(screen.getByLabelText("Filter RSVP status"), { target: { value: "rsvped" } });
        expect(screen.getByRole("button", { name: "Expand Alpha" }).closest("tr")?.className).not.toContain("cursor-grab");
        fireEvent.click(screen.getByRole("button", { name: "Actions for Alpha" }));
        expect(screen.queryByRole("button", { name: "Move up" })).toBeNull();
        expect(screen.getByText("Clear the search and filters to reorder or add invites.")).toBeInTheDocument();
    });

    it("goes back to every invite when the chosen category empties out", () => {
        stubMatchMedia((query) => query.includes("min-width"));
        function Moving() {
            const [list, setList] = useState(rows);
            return (
                <>
                    <button type="button" onClick={() => setList((current) => current.map((row) => (row.category === "Friends" ? { ...row, category: "Family" } : row)))}>
                        Empty Friends
                    </button>
                    <InviteGroupsSection {...baseProps} rows={list} filter="" onFilterChange={vi.fn()} />
                </>
            );
        }
        render(<Moving />);
        fireEvent.click(screen.getByRole("radio", { name: /^Friends/ }));
        fireEvent.click(screen.getByRole("button", { name: "Empty Friends" }));
        expect(screen.getByRole("radio", { name: /^All invites/ })).toHaveAttribute("aria-checked", "true");
        expect(masterNames()).toHaveLength(5);
    });

    it("moves an invite across a category edge, offers Undo with its old category and place, then restores it", async () => {
        stubMatchMedia((query) => query.includes("min-width"));
        const onMoveInvite = vi.fn().mockResolvedValue(true);
        render(<Harness onMoveInvite={onMoveInvite} onAddInvite={vi.fn()} />);
        fireEvent.keyDown(screen.getByRole("button", { name: "Expand Bravo" }), { key: "ArrowDown" });
        expect(onMoveInvite).toHaveBeenCalledWith("b", "Friends", 0);
        expect(await screen.findByRole("status")).toHaveTextContent("Moved Bravo to Friends");

        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        expect(onMoveInvite).toHaveBeenLastCalledWith("b", "Family", 1);
        await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    });

    it("moves an invite from the Actions menu with Move up and Move down, and shows the legend without the Notion one", () => {
        stubMatchMedia((query) => query.includes("min-width"));
        const onMoveInvite = vi.fn().mockResolvedValue(true);
        render(<Harness onMoveInvite={onMoveInvite} onAddInvite={vi.fn()} />);
        const trigger = screen.getByRole("button", { name: "Actions for Bravo" });
        expect(trigger.className).not.toContain("border");
        fireEvent.click(trigger);
        fireEvent.click(screen.getByRole("button", { name: "Move up" }));
        expect(onMoveInvite).toHaveBeenCalledWith("b", "Family", 0);
        const legend = screen.getByRole("list", { name: "Legend" });
        expect(within(legend).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
            "Replied",
            "Waiting",
            "Not invited",
            "Church",
            "Dinner",
        ]);
        expect(screen.queryByText("Changed in Notion")).toBeNull();
    });

    it("says so when a move failed, and Try again repeats it", async () => {
        stubMatchMedia((query) => query.includes("min-width"));
        const onMoveInvite = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
        render(<Harness onMoveInvite={onMoveInvite} onAddInvite={vi.fn()} />);
        fireEvent.keyDown(screen.getByRole("button", { name: "Expand Bravo" }), { key: "ArrowDown" });
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not move Bravo. It is back where it was.");

        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        await waitFor(() => expect(onMoveInvite).toHaveBeenCalledTimes(2));
        expect(onMoveInvite).toHaveBeenLastCalledWith("b", "Friends", 0);
        expect(await screen.findByRole("status")).toHaveTextContent("Moved Bravo to Friends");
    });

    it("adds a category by creating its first invite, then shows that category", async () => {
        stubMatchMedia((query) => query.includes("min-width"));
        const onAddInvite = vi.fn().mockResolvedValue(undefined);
        render(<Harness onMoveInvite={vi.fn()} onAddInvite={onAddInvite} />);
        fireEvent.click(screen.getByRole("button", { name: "+ Add category" }));
        fireEvent.change(screen.getByLabelText("New category name"), { target: { value: "Colleagues" } });
        fireEvent.click(screen.getByRole("button", { name: "Next" }));
        fireEvent.change(screen.getByLabelText("First invite in Colleagues"), { target: { value: "Casey Demo" } });
        fireEvent.click(screen.getByRole("button", { name: "Add invite" }));
        expect(onAddInvite).toHaveBeenCalledWith("Casey Demo", "Colleagues", 0);
    });
});

describe("category picker below xl", () => {
    it("shows a full-width All categories picker that filters the list", () => {
        render(<Harness />);
        expect(screen.queryByRole("radiogroup")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Category: All categories" }));
        fireEvent.click(screen.getByRole("radio", { name: /^No category/ }));
        expect(screen.getByRole("button", { name: "Category: No category" })).toBeInTheDocument();
        expect(masterNames()).toEqual(["Echo"]);
    });
});
