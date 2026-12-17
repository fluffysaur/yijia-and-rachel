import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { InviteEditorTable } from "./InviteEditorTable";
import type { AdminInviteRow } from "../types";
import type { InviteGuest } from "../../../types/rsvp";

function guest(id: string, options: Partial<InviteGuest> = {}): InviteGuest {
    return {
        id,
        sortOrder: 0,
        name: id,
        isPlusOne: false,
        customName: null,
        churchInvited: true,
        dinnerInvited: true,
        churchAttending: false,
        dinnerAttending: false,
        dinnerMeal: "Standard (Chinese Banquet)",
        dietaryPreference: "",
        remarks: "",
        churchCheckedIn: false,
        dinnerCheckedIn: false,
        ...options,
    };
}

const rows: AdminInviteRow[] = [
    {
        id: "r1",
        groupName: "Alpha",
        category: "Family",
        sortOrder: 0,
        notionSyncPending: true,
        rsvp: null,
        guests: [guest("a1", { tableName: "Table 3" }), guest("a2", { isPlusOne: true, slotType: "child", dinnerInvited: false })],
    },
    { id: "r2", groupName: "Bravo", category: "Family", sortOrder: 1, rsvp: null, guests: [guest("b1")] },
    { id: "r3", groupName: "Charlie", category: "Family", sortOrder: 2, notionChanged: true, notionSyncPending: true, rsvp: null, guests: [guest("c1")] },
];

function setup() {
    const props = {
        pageRows: rows,
        allRows: rows,
        canEdit: true,
        loading: false,
        renderActions: () => null,
        onRetryNotion: vi.fn(),
        onMoveInvite: vi.fn(),
        onAddInvite: vi.fn(),
        onToggleGuestInvited: vi.fn(),
        onRemoveGuest: vi.fn(),
        emptyState: "Nothing",
    };
    render(<InviteEditorTable {...props} />);
    return props;
}

describe("InviteEditorTable", () => {
    it("shows the editor columns with counts, table and Notion status", () => {
        setup();
        const headers = screen.getAllByRole("columnheader").map((header) => header.textContent);
        expect(headers).toEqual(expect.arrayContaining(["Invite", "Guests", "Church", "Dinner", "Kids", "Table", "Notion status"]));
        const alpha = screen.getByRole("button", { name: "Expand Alpha & family" }).closest("tr") as HTMLElement;
        expect(within(alpha).getByText("Table 3")).toBeInTheDocument();
        expect(within(alpha).getByText(/Not saved to Notion/)).toBeInTheDocument();
        const bravo = screen.getByRole("button", { name: "Expand Bravo" }).closest("tr") as HTMLElement;
        expect(within(bravo).getByText("Saved")).toBeInTheDocument();
    });

    it("marks a row Notion changed instead of offering a retry that would be held again", () => {
        setup();
        const charlie = screen.getByRole("button", { name: "Expand Charlie" }).closest("tr") as HTMLElement;
        expect(within(charlie).getByText("Notion changed")).toBeInTheDocument();
        expect(within(charlie).queryByText(/Retry/)).not.toBeInTheDocument();
    });

    it("retries a row that was not saved to Notion", () => {
        const props = setup();
        fireEvent.click(screen.getByRole("button", { name: "Retry saving Alpha & family to Notion" }));
        expect(props.onRetryNotion).toHaveBeenCalledWith(rows[0]);
    });

    it("expands a row into people with their own invited checkboxes", () => {
        const props = setup();
        expect(screen.queryByRole("checkbox")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Expand Alpha & family" }));
        expect(screen.getAllByRole("checkbox")).toHaveLength(4);
        fireEvent.click(screen.getByRole("checkbox", { name: "Dinner invite for a2" }));
        expect(props.onToggleGuestInvited).toHaveBeenCalledWith(rows[0], rows[0].guests[1], "dinner", true);
    });

    it("reorders with the handle's arrow keys and adds an invite at a divider", () => {
        const props = setup();
        fireEvent.keyDown(screen.getByRole("button", { name: "Reorder Alpha & family" }), { key: "ArrowDown" });
        expect(props.onMoveInvite).toHaveBeenCalledWith("r1", "Family", 1);
        fireEvent.click(screen.getAllByRole("button", { name: "+ Add invite here" })[1]);
        fireEvent.change(screen.getByLabelText("New invite name"), { target: { value: "Delta" } });
        fireEvent.click(screen.getByRole("button", { name: "Add" }));
        expect(props.onAddInvite).toHaveBeenCalledWith("Delta", "Family", 1);
    });

    it("removes an unreplied slot at once, asks first when it has replied, and never offers x on the main guest", () => {
        const props = setup();
        fireEvent.click(screen.getByRole("button", { name: "Expand Alpha & family" }));
        expect(screen.getAllByRole("button", { name: /^Remove/ })).toHaveLength(1);
        fireEvent.click(screen.getByRole("button", { name: "Remove child" }));
        expect(props.onRemoveGuest).toHaveBeenCalledWith(rows[0], rows[0].guests[1]);
    });
});

describe("InviteEditorTable replied slot", () => {
    it("confirms before removing a slot that has replied", () => {
        const replied: AdminInviteRow = {
            ...rows[0],
            guests: [rows[0].guests[0], { ...rows[0].guests[1], churchAttending: true }],
        };
        const onRemoveGuest = vi.fn();
        render(
            <InviteEditorTable
                pageRows={[replied]}
                allRows={[replied]}
                canEdit
                loading={false}
                renderActions={() => null}
                onRemoveGuest={onRemoveGuest}
                emptyState="Nothing"
            />,
        );
        fireEvent.click(screen.getByRole("button", { name: "Expand Alpha & family" }));
        fireEvent.click(screen.getByRole("button", { name: "Remove child" }));
        expect(onRemoveGuest).not.toHaveBeenCalled();
        expect(screen.getByText("This child has replied. Removing them deletes their reply.")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Keep" }));
        expect(screen.queryByText(/has replied/)).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Remove child" }));
        fireEvent.click(screen.getByRole("button", { name: /^Remove$/ }));
        expect(onRemoveGuest).toHaveBeenCalledWith(replied, replied.guests[1]);
    });
});
