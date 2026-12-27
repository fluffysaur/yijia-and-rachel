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
        expect(headers).toEqual(["Invite", "Status", "Church", "Dinner", "Table", "Actions"]);
        const alpha = screen.getByRole("button", { name: "Expand Alpha & family" }).closest("tr") as HTMLElement;
        expect(within(alpha).getByText("Table 3")).toBeInTheDocument();
        expect(within(alpha).getByRole("img", { name: "Not invited" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /^Reorder/ })).toBeNull();
        expect(alpha.className).toContain("h-12");
    });

    it("shows Notion state as a dot by the name: hollow when not in Notion yet, solid when changed there", () => {
        setup();
        const alpha = screen.getByRole("button", { name: "Expand Alpha & family" }).closest("tr") as HTMLElement;
        expect(within(alpha).getByRole("img", { name: "Not in Notion yet" })).toBeInTheDocument();
        const bravo = screen.getByRole("button", { name: "Expand Bravo" }).closest("tr") as HTMLElement;
        expect(within(bravo).queryByRole("img", { name: /Notion/ })).toBeNull();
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
        fireEvent.keyDown(screen.getByRole("button", { name: "Expand Charlie" }), { key: "ArrowDown" });
        expect(props.onMoveInvite).not.toHaveBeenCalled();
        fireEvent.keyDown(screen.getByRole("button", { name: "Expand Charlie" }), { key: "ArrowUp" });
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
        fireEvent.keyDown(screen.getByRole("button", { name: "Expand Bravo" }), { key: "ArrowDown" });
        expect(onMoveInvite).toHaveBeenCalledWith("r2", "Family", 2);
        const body = document.querySelector("tbody[data-drop-category='Family']") as HTMLElement;
        expect(body.dataset.dropBefore).toBe("r3");
    });

    it("shows the status as an icon: Replied, Waiting, or a button that sends the invite message when not invited", () => {
        const onInviteMessage = vi.fn();
        const replied: AdminInviteRow = { ...rows[1], id: "rep", groupName: "Replied one", rsvp: { id: "x" } as AdminInviteRow["rsvp"] };
        const waiting: AdminInviteRow = { ...rows[1], id: "wait", groupName: "Waiting one", invitedAt: "2026-01-01T00:00:00Z" };
        const all = [rows[0], replied, waiting];
        render(
            <InviteEditorTable
                pageRows={all}
                allRows={all}
                canEdit
                loading={false}
                renderActions={() => null}
                onInviteMessage={onInviteMessage}
                emptyState="Nothing"
            />,
        );
        const rowOf = (name: string) => screen.getByRole("button", { name: `Expand ${name}` }).closest("tr") as HTMLElement;
        expect(within(rowOf("Replied one")).getByRole("img", { name: "Replied" })).toBeInTheDocument();
        expect(within(rowOf("Waiting one")).getByRole("img", { name: "Waiting" })).toBeInTheDocument();
        fireEvent.click(within(rowOf("Alpha & family")).getByRole("button", { name: "Not invited: send the invite message" }));
        expect(onInviteMessage).toHaveBeenCalledWith(rows[0]);
    });

    it("totals church and dinner invites for the rows shown in a sticky footer", () => {
        setup();
        const footer = document.querySelector("tfoot") as HTMLElement;
        expect(footer.className).toContain("sticky");
        expect(within(footer).getByText("All invites · 3")).toBeInTheDocument();
        // Alpha: 2 church, 1 dinner (the child is not on the dinner list); Bravo and Charlie: 1 each.
        expect(within(footer).getByLabelText("Church total")).toHaveTextContent("4");
        expect(within(footer).getByLabelText("Dinner total")).toHaveTextContent("3");
    });

    it("lets a plain press and click on a row's name expand it, and moves the whole row by drag", async () => {
        setup();
        const name = screen.getByRole("button", { name: "Expand Bravo" });
        const tr = name.closest("tr") as HTMLElement;
        expect(tr.className).toContain("cursor-grab");
        fireEvent.pointerDown(name, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
        fireEvent.pointerMove(window, { clientX: 11, clientY: 10, pointerId: 1 });
        fireEvent.pointerUp(window, { pointerId: 1 });
        fireEvent.click(name);
        expect(screen.getByRole("button", { name: "Collapse Bravo" })).toBeInTheDocument();
        // Moving past the threshold starts a drag: the row dims.
        document.elementFromPoint = () => null;
        fireEvent.pointerDown(tr, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
        fireEvent.pointerMove(window, { clientX: 40, clientY: 40, pointerId: 1 });
        expect(tr.className).toContain("cursor-grabbing");
        fireEvent.pointerUp(window, { pointerId: 1 });
        expect(tr.className).not.toContain("cursor-grabbing");
        // The click that ends a drag is swallowed for one tick.
        await new Promise((resolve) => setTimeout(resolve, 0));
    });

    it("expands a row into people with their own invited checkboxes", () => {
        const props = setup();
        expect(screen.queryByRole("checkbox")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Expand Alpha & family" }));
        expect(screen.getAllByRole("checkbox")).toHaveLength(4);
        fireEvent.click(screen.getByRole("checkbox", { name: "Dinner invite for a2" }));
        expect(props.onToggleGuestInvited).toHaveBeenCalledWith(rows[0], rows[0].guests[1], "dinner", true);
    });

    it("reorders with the handle's arrow keys and adds an invite at the end of a category", () => {
        const props = setup();
        fireEvent.keyDown(screen.getByRole("button", { name: "Expand Alpha & family" }), { key: "ArrowDown" });
        expect(props.onMoveInvite).toHaveBeenCalledWith("r1", "Family", 1);
        expect(screen.queryByRole("button", { name: "+ Add invite here" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Add invite to Family" }));
        fireEvent.change(screen.getByLabelText("New invite name"), { target: { value: "Delta" } });
        fireEvent.click(screen.getByRole("button", { name: "Add" }));
        expect(props.onAddInvite).toHaveBeenCalledWith("Delta", "Family", 3);
    });

    it("labels the Status column with an icon and no longer shows add gaps between rows", () => {
        setup();
        expect(screen.getByRole("columnheader", { name: "Status" })).toBeInTheDocument();
        expect(screen.queryAllByRole("button", { name: /Add invite here/ })).toHaveLength(0);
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
        expect(screen.getByText("This child has a name or a reply. Removing them deletes it.")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Keep" }));
        expect(screen.queryByText(/has a name or a reply/)).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Remove child" }));
        fireEvent.click(screen.getByRole("button", { name: /^Remove$/ }));
        expect(onRemoveGuest).toHaveBeenCalledWith(replied, replied.guests[1]);
    });
});
