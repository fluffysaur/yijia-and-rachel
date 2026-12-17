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
        onRetryNotion: vi.fn(),
        onMoveInvite: vi.fn(),
        onAddInvite: vi.fn(),
        ...overrides,
    };
    render(<InviteListEditor {...props} />);
    return props;
}

describe("InviteListEditor", () => {
    it("shows category sections with two-line rows and no middle dots", () => {
        setup();
        const headings = screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
        expect(headings[0]).toContain("Family");
        expect(headings[1]).toContain("No category");
        const first = screen.getByRole("button", { name: "Edit Alpha & family" });
        expect(first).toHaveTextContent("Alpha");
        expect(first).toHaveTextContent("3 guests, 2 children");
        expect(first).toHaveTextContent("Mixed");
        expect(document.body.textContent).not.toContain("·");
    });

    it("opens the edit sheet when a row is tapped", () => {
        const props = setup();
        fireEvent.click(screen.getByRole("button", { name: "Edit Bravo" }));
        expect(props.onEditRsvp).toHaveBeenCalledWith(rows[1]);
    });

    it("toggles Edit mode, swapping the message button for drag handles", () => {
        setup();
        expect(screen.queryByRole("button", { name: "Reorder Alpha & family" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        expect(screen.getByRole("button", { name: "Reorder Alpha & family" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Invite message for/ })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Done" }));
        expect(screen.queryByRole("button", { name: "Reorder Alpha & family" })).toBeNull();
    });

    it("moves an invite with the arrow keys on its handle, across categories at the edge", () => {
        const props = setup();
        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        fireEvent.keyDown(screen.getByRole("button", { name: "Reorder Alpha & family" }), { key: "ArrowDown" });
        expect(props.onMoveInvite).toHaveBeenCalledWith("Alpha", "Family", 1);
        fireEvent.keyDown(screen.getByRole("button", { name: "Reorder Bravo" }), { key: "ArrowDown" });
        expect(props.onMoveInvite).toHaveBeenLastCalledWith("Bravo", null, 0);
    });

    it("adds an invite from a divider at that position", () => {
        const props = setup();
        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        fireEvent.click(screen.getAllByRole("button", { name: "Add invite here in Family" })[1]);
        fireEvent.change(screen.getByLabelText("New invite name"), { target: { value: "Delta" } });
        fireEvent.click(screen.getByRole("button", { name: "Add" }));
        expect(props.onAddInvite).toHaveBeenCalledWith("Delta", "Family", 1);
    });

    it("offers Add on a category with no invites and lets a new category be created", () => {
        const props = setup();
        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        fireEvent.click(screen.getByRole("button", { name: "Add category" }));
        fireEvent.change(screen.getByLabelText("New category name"), { target: { value: "Colleagues" } });
        fireEvent.click(screen.getByRole("button", { name: "Add category" }));
        const section = screen.getByRole("heading", { name: /Colleagues/ }).parentElement as HTMLElement;
        fireEvent.click(within(section).getByRole("button", { name: "Add" }));
        fireEvent.change(screen.getByLabelText("New invite name"), { target: { value: "Echo" } });
        fireEvent.submit(screen.getByLabelText("New invite name").closest("form") as HTMLFormElement);
        expect(props.onAddInvite).toHaveBeenCalledWith("Echo", "Colleagues", 0);
    });

    it("disables Edit mode while filters hide invites", () => {
        setup({ canEdit: false });
        expect(screen.getByRole("button", { name: "Edit" })).toBeDisabled();
    });

    it("flags an invite not saved to Notion with Retry", () => {
        const props = setup({ pageRows: [row("Alpha", null, 0, { notionSyncPending: true })] });
        expect(screen.getByText(/Not saved to Notion/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /Retry saving Alpha/ }));
        expect(props.onRetryNotion).toHaveBeenCalled();
    });

    it("marks an invite Notion changed on the phone list", () => {
        setup({ pageRows: [row("Alpha", null, 0, { notionChanged: true, notionSyncPending: true })] });
        expect(screen.getByText("Notion changed")).toBeInTheDocument();
        expect(screen.queryByText(/Not saved to Notion/)).not.toBeInTheDocument();
    });
});
