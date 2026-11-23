import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { demoInviteGroups, demoResponses } from "../../../data/demo";
import type { CheckInEventType } from "../../../types/rsvp";
import type { AdminInviteRow } from "../types";
import { AdminCheckInRoster } from "./AdminCheckInRoster";

const rows: AdminInviteRow[] = demoInviteGroups.map((group) => ({
    ...group,
    rsvp: demoResponses.find((response) => response.inviteGroupId === group.id) ?? null,
}));

function renderRoster(activeEvent: CheckInEventType, onTableChange?: (guestId: string, table: string | null) => Promise<void>) {
    return render(
        <AdminCheckInRoster
            rows={rows}
            activeEvent={activeEvent}
            refreshing={false}
            onRefresh={() => {}}
            onToggleCheckIn={() => {}}
            onTableChange={onTableChange}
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

        const input = screen.getByRole("combobox", { name: "Table for Andrew Ong" });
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
        fireEvent.change(screen.getByPlaceholderText("Search guest, group or table..."), {
            target: { value: "table 4" },
        });
        expect(screen.getByText("Priya Nair")).toBeInTheDocument();
        expect(screen.queryByText("Andrew Ong")).not.toBeInTheDocument();
    });
});
