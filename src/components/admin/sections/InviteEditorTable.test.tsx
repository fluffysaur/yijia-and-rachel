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
    it("shows the slim columns with the table and a status, and no Guests, Kids or Notion status column", () => {
        setup();
        const headers = screen.getAllByRole("columnheader").map((header) => header.textContent);
        expect(headers).toEqual(["Reorder", "Invite", "Church", "Dinner", "Status", "Table", "Actions"]);
        const alpha = screen.getByRole("button", { name: "Expand Alpha & family" }).closest("tr") as HTMLElement;
        expect(within(alpha).getByText("Table 3")).toBeInTheDocument();
        expect(within(alpha).getByText("Not invited")).toBeInTheDocument();
        expect(alpha.className).toContain("h-12");
    });

    it("shows Notion state as a dot by the name: hollow when not in Notion yet, solid when changed there", () => {
        setup();
        const alpha = screen.getByRole("button", { name: "Expand Alpha & family" }).closest("tr") as HTMLElement;
        expect(within(alpha).getByRole("img", { name: "Not in Notion yet" })).toBeInTheDocument();
        const bravo = screen.getByRole("button", { name: "Expand Bravo" }).closest("tr") as HTMLElement;
        expect(within(bravo).queryByRole("img")).toBeNull();
        const charlie = screen.getByRole("button", { name: "Expand Charlie" }).closest("tr") as HTMLElement;
        expect(within(charlie).getByRole("img", { name: "Changed in Notion" })).toBeInTheDocument();
        expect(within(charlie).queryByRole("img", { name: "Not in Notion yet" })).not.toBeInTheDocument();
    });

    it("hides the category headings when one category is chosen and keeps arrow keys inside it", () => {
        const props = {
            pageRows: rows,
            allRows: rows,
            canEdit: true,
            loading: false,
            renderActions: () => null,
            onMoveInvite: vi.fn(),
            onAddInvite: vi.fn(),
            emptyState: "Nothing",
        };
        const { rerender } = render(<InviteEditorTable {...props} />);
        expect(screen.getByRole("rowheader", { name: /Family/ })).toBeInTheDocument();
        rerender(<InviteEditorTable {...props} showCategoryHeadings={false} stepWithinCategory />);
        expect(screen.queryByRole("rowheader", { name: /Family/ })).toBeNull();
        fireEvent.keyDown(screen.getByRole("button", { name: "Reorder Charlie" }), { key: "ArrowDown" });
        expect(props.onMoveInvite).not.toHaveBeenCalled();
        fireEvent.keyDown(screen.getByRole("button", { name: "Reorder Charlie" }), { key: "ArrowUp" });
        expect(props.onMoveInvite).toHaveBeenCalledWith("r3", "Family", 1);
    });

    it("places a move against the whole category when the table shows only a page of it", () => {
        const onMoveInvite = vi.fn();
        render(
            <InviteEditorTable
                pageRows={[rows[0], rows[1]]}
                allRows={rows}
                canEdit
                loading={false}
                renderActions={() => null}
                onMoveInvite={onMoveInvite}
                onAddInvite={vi.fn()}
                emptyState="Nothing"
            />,
        );
        fireEvent.keyDown(screen.getByRole("button", { name: "Reorder Bravo" }), { key: "ArrowDown" });
        expect(onMoveInvite).toHaveBeenCalledWith("r2", "Family", 2);
        const body = document.querySelector("tbody[data-drop-category='Family']") as HTMLElement;
        expect(body.dataset.dropBefore).toBe("r3");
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
