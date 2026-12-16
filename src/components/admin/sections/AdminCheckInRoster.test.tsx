import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { demoInviteGroups, demoResponses } from "../../../data/demo";
import type { CheckInEventType } from "../../../types/rsvp";
import type { AdminInviteRow } from "../types";
import { AdminCheckInRoster } from "./AdminCheckInRoster";

const rows: AdminInviteRow[] = demoInviteGroups.map((group) => ({
    ...group,
    rsvp: demoResponses.find((response) => response.inviteGroupId === group.id) ?? null,
}));

function renderRoster(
    activeEvent: CheckInEventType,
    onTableChange?: (guestId: string, table: string | null) => Promise<void>,
    checkInError?: string | null,
) {
    return render(
        <AdminCheckInRoster
            rows={rows}
            activeEvent={activeEvent}
            refreshing={false}
            onRefresh={() => {}}
            onToggleCheckIn={() => {}}
            onTableChange={onTableChange}
            checkInError={checkInError}
        />,
    );
}

describe("AdminCheckInRoster table column", () => {
    it("shows tables at dinner and hides them for the ceremony", () => {
        const { unmount } = renderRoster("dinner");
        expect(screen.getByRole("columnheader", { name: "Table" })).toBeInTheDocument();
        expect(screen.getAllByText("Table 3").length).toBeGreaterThan(0);
        unmount();

        renderRoster("ceremony");
        expect(screen.queryByRole("columnheader", { name: "Table" })).not.toBeInTheDocument();
    });

    it("saves an edited table on Enter and skips unchanged values", async () => {
        const onTableChange = vi.fn(async () => {});
        renderRoster("dinner", onTableChange);

        const table = screen.getByRole("table");
        const input = within(table).getByRole("combobox", { name: "Table for Andrew Ong" });
        expect(input).toHaveValue("Table 3");

        fireEvent.blur(input);
        expect(onTableChange).not.toHaveBeenCalled();

        fireEvent.change(input, { target: { value: " Table 8 " } });
        fireEvent.keyDown(input, { key: "Enter" });
        fireEvent.blur(input);
        expect(onTableChange).toHaveBeenCalledWith("demo-guest-ong-1", "Table 8");
    });

    it("finds guests by table at dinner", () => {
        renderRoster("dinner");
        fireEvent.change(screen.getByPlaceholderText("Search guest, invite or table..."), {
            target: { value: "table 4" },
        });
        const table = screen.getByRole("table");
        expect(within(table).getByText("Priya Nair")).toBeInTheDocument();
        expect(within(table).queryByText("Andrew Ong")).not.toBeInTheDocument();
    });
});

describe("AdminCheckInRoster mobile cards", () => {
    it("renders stacked mobile cards with check-in toggle and table edit actions", async () => {
        const onToggleCheckIn = vi.fn();
        const onTableChange = vi.fn(async () => {});

        render(
            <AdminCheckInRoster
                rows={rows}
                activeEvent="dinner"
                refreshing={false}
                onRefresh={() => {}}
                onToggleCheckIn={onToggleCheckIn}
                onTableChange={onTableChange}
            />,
        );

        const mobileList = screen.getByRole("list", { name: "Check-in roster list" });
        expect(mobileList.parentElement?.className).toContain("md:hidden");
        expect(screen.getByRole("table").parentElement?.className).toContain("hidden");
        expect(screen.getByRole("table").parentElement?.className).toContain("md:block");

        const cards = within(mobileList).getAllByRole("listitem");
        expect(cards.length).toBeGreaterThan(0);

        const andrewCheckbox = within(mobileList).getByRole("checkbox", { name: "Check in Andrew Ong" });
        expect(andrewCheckbox.className).toContain("size-11");
        fireEvent.click(andrewCheckbox);
        expect(onToggleCheckIn).toHaveBeenCalledWith(
            expect.objectContaining({ id: rows.find((r) => r.guests.some((g) => g.id === "demo-guest-ong-1"))?.id }),
            "dinner",
            "demo-guest-ong-1",
        );

        const mobileTableInput = within(mobileList).getByRole("combobox", { name: "Table for Andrew Ong" });
        expect(mobileTableInput.className).toContain("min-h-11");
        expect(mobileTableInput).toHaveValue("Table 3");
        fireEvent.change(mobileTableInput, { target: { value: "Table 9" } });
        await act(async () => {
            fireEvent.blur(mobileTableInput);
        });
        expect(onTableChange).toHaveBeenCalledWith("demo-guest-ong-1", "Table 9");
    });

    it("renders mobile empty-state message outside the desktop-only table when no attendees match", () => {
        renderRoster("ceremony");

        fireEvent.change(screen.getByPlaceholderText("Search guest or invite name..."), {
            target: { value: "nonexistent-attendee-xyz" },
        });

        const table = screen.getByRole("table");
        expect(within(table).getByText("No matching attendees for this check-in view.")).toBeInTheDocument();

        const emptyStates = screen.getAllByText("No matching attendees for this check-in view.");
        expect(emptyStates).toHaveLength(2);
        const mobileEmptyState = emptyStates.find((el) => !table.contains(el));
        expect(mobileEmptyState).toBeDefined();
        expect(mobileEmptyState?.closest(".md\\:hidden")).not.toBeNull();
    });
});

describe("AdminCheckInRoster pagination", () => {
    const manyRows: AdminInviteRow[] = Array.from({ length: 120 }, (_, index) => ({
        id: `group-${index}`,
        groupName: `Group ${index}`,
        notes: "",
        invitedAt: "2026-09-01T00:00:00.000Z",
        invitePassword: "x",
        guests: [
            {
                id: `guest-${index}`,
                sortOrder: 0,
                name: `Guest ${String(index).padStart(3, "0")}`,
                isPlusOne: false,
                customName: null,
                churchInvited: true,
                dinnerInvited: true,
                churchAttending: true,
                dinnerAttending: true,
                dinnerMeal: "Standard (Chinese Banquet)",
                dietaryPreference: "",
                remarks: "",
                churchCheckedIn: index < 7,
                dinnerCheckedIn: false,
            },
        ],
        rsvp: {
            id: `rsvp-${index}`,
            inviteGroupId: `group-${index}`,
            responderName: "x",
            generalNotes: "",
            lockedForGuestEdit: false,
            submittedAt: "2026-09-01T10:00:00.000Z",
            updatedAt: "2026-09-01T10:00:00.000Z",
        },
    })) as AdminInviteRow[];

    const renderMany = () =>
        render(
            <AdminCheckInRoster
                rows={manyRows}
                activeEvent="ceremony"
                refreshing={false}
                onRefresh={() => {}}
                onToggleCheckIn={() => {}}
            />,
        );

    it("renders 50 rows per page and moves with Next", () => {
        renderMany();
        const table = screen.getByRole("table");
        const mobileList = screen.getByRole("list", { name: "Check-in roster list" });
        expect(within(table).getAllByRole("checkbox")).toHaveLength(50);
        expect(within(mobileList).getAllByRole("checkbox")).toHaveLength(50);
        expect(screen.getByText("Showing 1–50 of 120")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();

        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        expect(screen.getByText("Showing 51–100 of 120")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
        expect(within(table).getByRole("checkbox", { name: "Check in Guest 050" })).toBeInTheDocument();
        expect(within(mobileList).getByRole("checkbox", { name: "Check in Guest 050" })).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Page 3" }));
        expect(within(table).getAllByRole("checkbox")).toHaveLength(20);
        expect(within(mobileList).getAllByRole("checkbox")).toHaveLength(20);
        expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    });

    it("resets to page 1 when the search changes", () => {
        renderMany();
        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        fireEvent.change(screen.getByPlaceholderText("Search guest or invite name..."), {
            target: { value: "Guest 0" },
        });
        expect(screen.getByText("Showing 1–50 of 100")).toBeInTheDocument();
    });

    it("hides page buttons but shows the range for a single page", () => {
        renderRoster("ceremony");
        expect(screen.queryByRole("navigation", { name: "Pagination" })).not.toBeInTheDocument();
        expect(screen.getByText(/^Showing 1–\d+ of \d+$/)).toBeInTheDocument();
    });
});

describe("AdminCheckInRoster check-in error", () => {
    it("shows a failed check-in as an alert inside the roster", () => {
        renderRoster("ceremony", undefined, "Unable to update check-in.");
        expect(screen.getByRole("alert")).toHaveTextContent("Unable to update check-in.");
    });

    it("renders no alert when there is no error", () => {
        renderRoster("ceremony");
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
});
