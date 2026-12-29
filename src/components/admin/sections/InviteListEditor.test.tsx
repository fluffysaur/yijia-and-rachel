import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { InviteListEditor } from "./InviteListEditor";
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

function row(id: string, category: string | null, sortOrder: number, extra: Partial<AdminInviteRow> = {}): AdminInviteRow {
    return { id, groupName: id, category, sortOrder, guests: [guest(`${id}-g`)], rsvp: null, ...extra };
}

const rows = [
    row("Alpha", "Family", 0, {
        guests: [
            guest("a1"),
            guest("a2", { isPlusOne: true, slotType: "child", dinnerInvited: false }),
            guest("a3", { isPlusOne: true, slotType: "child" }),
        ],
    }),
    row("Bravo", "Family", 1),
    row("Charlie", null, 0),
];

function setup(overrides: Partial<Parameters<typeof InviteListEditor>[0]> = {}) {
    const props = {
        pageRows: rows,
        allRows: rows,
        canEdit: true,
        onEditRsvp: vi.fn(),
        onInviteMessage: vi.fn(),
        onMoveInvite: vi.fn(),
        onAddInvite: vi.fn(),
        ...overrides,
    };
    render(<InviteListEditor {...props} />);
    return props;
}

describe("InviteListEditor", () => {
    it("shows category sections with one-line rows: status, name, church and dinner", () => {
        setup({ pageRows: [row("Alpha", "Family", 0, { guests: [guest("a1", { tableName: "Table 2" }), guest("a2", { dinnerInvited: false })] }), rows[1], rows[2]], allRows: rows });
        const headings = screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
        expect(headings[0]).toContain("Family");
        expect(headings[1]).toContain("No category");
        const first = screen.getByRole("button", { name: "Open Alpha" });
        expect(first).toHaveTextContent("Alpha");
        expect(first).not.toHaveTextContent("T2");
        expect(screen.queryByText("Tbl")).toBeNull();
        expect(within(first).getByRole("img", { name: "Not invited" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Invite message for/ })).toBeNull();
        expect(screen.queryByText("Not invited", { selector: "button *" })).toBeNull();
        expect(screen.getByLabelText("Family church total")).toHaveTextContent("3");
        expect(screen.getByLabelText("Family dinner total")).toHaveTextContent("2");
    });

    it("shows All invites totals in a sticky footer", () => {
        setup();
        const footer = screen.getByText("All invites · 3").parentElement as HTMLElement;
        expect(footer.className).toContain("sticky");
        expect(within(footer).getByLabelText("Church total")).toHaveTextContent("5");
        expect(within(footer).getByLabelText("Dinner total")).toHaveTextContent("4");
    });

    it("opens an action sheet when a row is tapped, and closes it with Escape", () => {
        setup();
        expect(screen.queryByRole("dialog")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Open Bravo" }));
        const sheet = screen.getByRole("dialog", { name: "Bravo" });
        expect(within(sheet).getByRole("button", { name: "Send invite message" })).toBeInTheDocument();
        fireEvent.keyDown(document, { key: "Escape" });
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("runs the sheet actions: message, preview, edit, move up and move down (disabled at the category edges)", () => {
        const onPreviewInvite = vi.fn();
        const props = setup({ onPreviewInvite });
        fireEvent.click(screen.getByRole("button", { name: "Open Bravo" }));
        const sheet = screen.getByRole("dialog", { name: "Bravo" });
        fireEvent.click(within(sheet).getByRole("button", { name: "Preview invite card" }));
        expect(onPreviewInvite).toHaveBeenCalledWith(rows[1]);
        expect(screen.queryByRole("dialog")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Open Bravo" }));
        const reopened = screen.getByRole("dialog", { name: "Bravo" });
        fireEvent.click(within(reopened).getByRole("button", { name: "Move up" }));
        expect(props.onMoveInvite).toHaveBeenCalledWith("Bravo", "Family", 0);
        fireEvent.click(within(reopened).getByRole("button", { name: "Move down" }));
        expect(props.onMoveInvite).toHaveBeenLastCalledWith("Bravo", null, 0);
        fireEvent.click(within(reopened).getByRole("button", { name: "Edit invite and guests" }));
        expect(props.onEditRsvp).toHaveBeenCalledWith(rows[1]);
        expect(screen.queryByRole("dialog")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Open Alpha & family" }));
        fireEvent.click(screen.getByRole("button", { name: "Send invite message" }));
        expect(props.onInviteMessage).toHaveBeenCalledWith(rows[0]);
    });

    it("disables Move up on the first invite and Move down on the last of a single category", () => {
        setup({ showCategoryHeadings: false, pageRows: [rows[0], rows[1]], allRows: [rows[0], rows[1]] });
        fireEvent.click(screen.getByRole("button", { name: "Open Alpha & family" }));
        expect(screen.getByRole("button", { name: "Move up" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Move down" })).toBeEnabled();
        fireEvent.keyDown(document, { key: "Escape" });
        fireEvent.click(screen.getByRole("button", { name: "Open Bravo" }));
        expect(screen.getByRole("button", { name: "Move down" })).toBeDisabled();
    });

    it("hides the Move items when a filter hides invites", () => {
        setup({ canEdit: false });
        fireEvent.click(screen.getByRole("button", { name: "Open Bravo" }));
        expect(screen.getByRole("button", { name: "Move up" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Move down" })).toBeDisabled();
    });

    it("ends each category with an Add invite link and has no Add invites toggle", () => {
        setup();
        expect(screen.queryByRole("button", { name: "Add invites" })).toBeNull();
        expect(screen.getByRole("button", { name: "Add invite to Family" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add invite to No category" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Add invite here/ })).toBeNull();
    });

    it("adds an invite at the end of its category", () => {
        const props = setup();
        fireEvent.click(screen.getByRole("button", { name: "Add invite to Family" }));
        fireEvent.change(screen.getByLabelText("New invite name"), { target: { value: "Delta" } });
        fireEvent.click(screen.getByRole("button", { name: "Add" }));
        expect(props.onAddInvite).toHaveBeenCalledWith("Delta", "Family", 2);
    });

    it("lets a new category be created and filled", () => {
        const props = setup();
        fireEvent.click(screen.getByRole("button", { name: "Add category" }));
        fireEvent.change(screen.getByLabelText("New category name"), { target: { value: "Colleagues" } });
        fireEvent.click(screen.getByRole("button", { name: "Add category" }));
        expect(screen.getByText("No invites in Colleagues yet")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Add invite to Colleagues" }));
        fireEvent.change(screen.getByLabelText("New invite name"), { target: { value: "Echo" } });
        fireEvent.submit(screen.getByLabelText("New invite name").closest("form") as HTMLFormElement);
        expect(props.onAddInvite).toHaveBeenCalledWith("Echo", "Colleagues", 0);
    });

    it("hides the add links and says why while filters hide invites", () => {
        setup({ canEdit: false });
        expect(screen.queryByRole("button", { name: /Add invite to/ })).toBeNull();
        expect(screen.getByText("Clear the filters to add or move invites.")).toBeInTheDocument();
    });

    it("shows the sheet's meta line and asks before deleting", () => {
        const onRemoveInvite = vi.fn();
        const tabled = [row("Alpha", "Family", 0, { guests: [guest("a1", { tableName: "Table 2" })] })];
        setup({ onRemoveInvite, pageRows: tabled, allRows: tabled });
        fireEvent.click(screen.getByRole("button", { name: "Open Alpha" }));
        const sheet = screen.getByRole("dialog", { name: "Alpha" });
        expect(sheet).toHaveTextContent("Table 2");
        fireEvent.click(within(sheet).getByRole("button", { name: "Delete invite" }));
        expect(onRemoveInvite).not.toHaveBeenCalled();
        expect(screen.getByText("Remove this invite and its replies?")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Keep" }));
        expect(screen.queryByText("Remove this invite and its replies?")).toBeNull();
        fireEvent.click(within(sheet).getByRole("button", { name: "Delete invite" }));
        fireEvent.click(screen.getByRole("button", { name: "Remove" }));
        expect(onRemoveInvite).toHaveBeenCalledWith(expect.objectContaining({ id: "Alpha" }));
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("marks Notion state with a dot by the name", () => {
        setup({ pageRows: [row("Alpha", null, 0, { notionSyncPending: true }), row("Bravo", null, 1, { notionChanged: true, notionSyncPending: true })] });
        expect(screen.getAllByRole("img", { name: "Not in Notion yet" })).toHaveLength(1);
        expect(screen.getAllByRole("img", { name: "Changed in Notion" })).toHaveLength(1);
    });
});
