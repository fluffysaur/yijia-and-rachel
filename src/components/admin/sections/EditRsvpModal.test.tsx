import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EditRsvpModal } from "./EditRsvpModal";
import type { AdminRsvpEditState } from "../types";

const mockPassword = ["mock", "test", "pass"].join("-");

function makeEditState({ withRsvp }: { withRsvp: boolean }): AdminRsvpEditState {
    return {
        id: "invite-1",
        groupName: "Demo Family",
        notes: "",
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
                  lockedForGuestEdit: false,
                  submittedAt: "2026-09-01T10:00:00.000Z",
                  updatedAt: "2026-09-01T10:00:00.000Z",
              }
            : null,
        rsvpStatus: withRsvp ? "submitted" : "pending",
        hasExistingRsvp: withRsvp,
        editGuests: [
            {
                id: "guest-1",
                fullName: "Demo Guest",
                isPlusOne: false,
                customName: "",
                church: true,
                dinner: true,
                churchAttending: withRsvp,
                dinnerAttending: withRsvp,
                dinnerMeal: "Standard (Chinese Banquet)",
                dietaryPreference: "",
                remarks: "",
                churchCheckedIn: false,
                dinnerCheckedIn: false,
            },
        ],
    };
}

function Harness({
    initialState,
    open = true,
    saveError = null,
    onSave = vi.fn(),
    onClose = vi.fn(),
    categories = [],
    onRemove,
}: {
    initialState: AdminRsvpEditState;
    open?: boolean;
    saveError?: string | null;
    onSave?: () => void;
    onClose?: () => void;
    categories?: string[];
    onRemove?: () => void;
}) {
    const [editingRow, setEditingRow] = useState<AdminRsvpEditState | null>(initialState);

    return (
        <EditRsvpModal
            open={open}
            editingRow={editingRow}
            setEditingRow={setEditingRow}
            saving={false}
            saveError={saveError}
            onSave={onSave}
            onClose={onClose}
            categories={categories}
            onRemove={onRemove}
        />
    );
}

describe("EditRsvpModal", () => {
    it("asks for confirmation stating the guest reply will be deleted when changing an existing RSVP to Awaiting RSVP, and saves on confirm", () => {
        const onSave = vi.fn();
        render(<Harness initialState={makeEditState({ withRsvp: true })} onSave={onSave} />);

        fireEvent.change(screen.getByLabelText("RSVP status"), { target: { value: "pending" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(onSave).not.toHaveBeenCalled();
        expect(screen.getByText(/delete the guest's reply/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Delete reply & save" }));
        expect(onSave).toHaveBeenCalledTimes(1);
    });

    it("cancelling the delete confirmation changes nothing", () => {
        const onSave = vi.fn();
        const onClose = vi.fn();
        render(<Harness initialState={makeEditState({ withRsvp: true })} onSave={onSave} onClose={onClose} />);

        fireEvent.change(screen.getByLabelText("RSVP status"), { target: { value: "pending" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(screen.getByText(/delete the guest's reply/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        expect(onSave).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.queryByText(/delete the guest's reply/i)).toBeNull();
        expect(screen.getByLabelText("RSVP status")).toHaveValue("pending");
        expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    });

    it("saves an invite with an existing RSVP without confirmation when status stays RSVPed", () => {
        const onSave = vi.fn();
        render(<Harness initialState={makeEditState({ withRsvp: true })} onSave={onSave} />);

        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(screen.queryByText(/delete the guest's reply/i)).toBeNull();
        expect(onSave).toHaveBeenCalledTimes(1);
    });

    it("saves an invite without an existing RSVP as before without a confirmation prompt", () => {
        const onSave = vi.fn();
        render(<Harness initialState={makeEditState({ withRsvp: false })} onSave={onSave} />);

        fireEvent.change(screen.getByLabelText("Internal notes"), { target: { value: "Updated note" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(screen.queryByText(/delete the guest's reply/i)).toBeNull();
        expect(onSave).toHaveBeenCalledTimes(1);
    });

    it("does not prompt for confirmation on an invite without an existing RSVP even after toggling status", () => {
        const onSave = vi.fn();
        render(<Harness initialState={makeEditState({ withRsvp: false })} onSave={onSave} />);

        fireEvent.change(screen.getByLabelText("RSVP status"), { target: { value: "submitted" } });
        fireEvent.change(screen.getByLabelText("RSVP status"), { target: { value: "pending" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(screen.queryByText(/delete the guest's reply/i)).toBeNull();
        expect(onSave).toHaveBeenCalledTimes(1);
    });

    it("clears the confirmation state when the modal closes", () => {
        const onSave = vi.fn();
        const onClose = vi.fn();
        const { rerender } = render(
            <EditRsvpModal
                open
                editingRow={makeEditState({ withRsvp: true })}
                setEditingRow={vi.fn()}
                saving={false}
                onSave={onSave}
                onClose={onClose}
            />,
        );

        const pendingState: AdminRsvpEditState = {
            ...makeEditState({ withRsvp: true }),
            rsvpStatus: "pending",
        };
        rerender(
            <EditRsvpModal
                open
                editingRow={pendingState}
                setEditingRow={vi.fn()}
                saving={false}
                onSave={onSave}
                onClose={onClose}
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(screen.getByText(/delete the guest's reply/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Close Edit Invite & RSVP" }));
        expect(onClose).toHaveBeenCalledTimes(1);

        rerender(
            <EditRsvpModal
                open
                editingRow={pendingState}
                setEditingRow={vi.fn()}
                saving={false}
                onSave={onSave}
                onClose={onClose}
            />,
        );
        expect(screen.queryByText(/delete the guest's reply/i)).toBeNull();
    });

    it("renders saveError inside a role='alert' region only when provided", () => {
        const { rerender } = render(<Harness initialState={makeEditState({ withRsvp: true })} />);
        expect(screen.queryByRole("alert")).toBeNull();

        rerender(
            <Harness
                initialState={makeEditState({ withRsvp: true })}
                saveError="Invite password is required."
            />,
        );

        expect(screen.getByRole("alert")).toHaveTextContent("Invite password is required.");
    });

    it("clears delete confirmation and unlocks fields when a saveError occurs", () => {
        const onSave = vi.fn();
        const { rerender } = render(
            <EditRsvpModal
                open
                editingRow={{ ...makeEditState({ withRsvp: true }), rsvpStatus: "pending" }}
                setEditingRow={vi.fn()}
                saving={false}
                saveError={null}
                onSave={onSave}
                onClose={vi.fn()}
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(screen.getByText(/delete the guest's reply/i)).toBeInTheDocument();
        expect(screen.getByLabelText("Invite password")).toBeDisabled();

        rerender(
            <EditRsvpModal
                open
                editingRow={{ ...makeEditState({ withRsvp: true }), rsvpStatus: "pending" }}
                setEditingRow={vi.fn()}
                saving={false}
                saveError="Invite changes were saved, while the RSVP save failed (Network error). Saving again is safe to retry."
                onSave={onSave}
                onClose={vi.fn()}
            />,
        );

        expect(screen.queryByText(/delete the guest's reply/i)).toBeNull();
        expect(screen.getByLabelText("Invite password")).not.toBeDisabled();
        expect(screen.getByRole("alert")).toHaveTextContent(/invite changes were saved/i);
    });
});

function makeTwoGuestState(): AdminRsvpEditState {
    const base = makeEditState({ withRsvp: true });
    const first = base.editGuests[0];

    return {
        ...base,
        editGuests: [
            { ...first, dietaryPreference: "No shellfish" },
            { ...first, id: "guest-2", fullName: "Demo Partner", church: false, churchAttending: false },
        ],
    };
}

function mockPhone(matches: boolean) {
    vi.stubGlobal(
        "matchMedia",
        vi.fn().mockImplementation((query: string) => ({
            matches,
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        })),
    );
}

describe("EditRsvpModal attending toggles", () => {
    it("shows 44px toggle tiles instead of checkboxes and flips attendance", () => {
        render(<Harness initialState={makeEditState({ withRsvp: true })} />);

        // Attendance uses toggle tiles; the only checkboxes are the invited-to-event ones.
        expect(screen.queryByRole("checkbox", { name: /attend/i })).toBeNull();
        const church = screen.getByRole("button", { name: "Church" });
        expect(church).toHaveAttribute("aria-pressed", "true");
        expect(church.className).toContain("min-h-11");

        fireEvent.click(church);
        expect(screen.getByRole("button", { name: "Church" })).toHaveAttribute("aria-pressed", "false");
    });
});

describe("EditRsvpModal on phones", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("opens on a review summary with one row per guest", () => {
        mockPhone(true);
        render(<Harness initialState={makeTwoGuestState()} />);

        expect(screen.getByRole("heading", { name: "Review invite" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Edit invite/ })).toBeInTheDocument();
        const rows = within(screen.getByRole("list", { name: "Guests" })).getAllByRole("listitem");
        expect(rows).toHaveLength(2);
        expect(rows[0]).toHaveTextContent("Church ✓ · Dinner ✓ · Standard (Chinese Banquet) · No shellfish");
        expect(rows[1]).toHaveTextContent("Dinner ✓");
        expect(screen.queryByLabelText("Invite password")).toBeNull();
    });

    it("goes summary -> edit guest -> Done -> Save, keeping edits and moving focus", () => {
        mockPhone(true);
        const onSave = vi.fn();
        render(<Harness initialState={makeTwoGuestState()} onSave={onSave} />);

        fireEvent.click(screen.getByRole("button", { name: "Edit Demo Partner" }));
        const heading = screen.getByRole("heading", { name: "Guest 2 of 2" });
        expect(heading).toHaveFocus();
        expect(screen.getByRole("button", { name: /Demo Guest/ })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Save" })).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Dinner" }));
        fireEvent.click(screen.getByRole("button", { name: "Done" }));

        expect(screen.getByRole("heading", { name: "Review invite" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Edit Demo Partner" })).toHaveFocus();
        const rows = within(screen.getByRole("list", { name: "Guests" })).getAllByRole("listitem");
        expect(rows[1]).toHaveTextContent("Dinner ✗");

        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(onSave).toHaveBeenCalledTimes(1);
    });

    it("steps between guests by name without losing edits", () => {
        mockPhone(true);
        render(<Harness initialState={makeTwoGuestState()} />);

        fireEvent.click(screen.getByRole("button", { name: "Edit Demo Guest" }));
        expect(screen.getByRole("heading", { name: "Guest 1 of 2" })).toHaveFocus();
        fireEvent.change(screen.getByLabelText("Admin remarks"), { target: { value: "Table 4" } });

        fireEvent.click(screen.getByRole("button", { name: /Demo Partner/ }));
        expect(screen.getByRole("heading", { name: "Guest 2 of 2" })).toHaveFocus();
        fireEvent.click(screen.getByRole("button", { name: /Demo Guest/ }));
        expect(screen.getByLabelText("Admin remarks")).toHaveValue("Table 4");
    });

    it("edits the invite fields from the summary and returns focus to its Edit button", () => {
        mockPhone(true);
        render(<Harness initialState={makeTwoGuestState()} />);

        fireEvent.click(screen.getByRole("button", { name: /Edit invite/ }));
        expect(screen.getByRole("heading", { name: "Invite details" })).toHaveFocus();
        expect(screen.getByLabelText("Invite password")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Done" }));
        expect(screen.getByRole("button", { name: /Edit invite/ })).toHaveFocus();
    });

    it("shows a save error and the delete confirmation on the summary", () => {
        mockPhone(true);
        const state: AdminRsvpEditState = { ...makeTwoGuestState(), rsvpStatus: "pending" };
        const { rerender } = render(<Harness initialState={state} />);

        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(screen.getByRole("heading", { name: "Review invite" })).toBeInTheDocument();
        expect(screen.getByText(/delete the guest's reply/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        fireEvent.click(screen.getByRole("button", { name: "Edit Demo Guest" }));
        rerender(<Harness initialState={state} saveError="Invite password is required." />);

        expect(screen.getByRole("heading", { name: "Review invite" })).toBeInTheDocument();
        expect(screen.getByRole("alert")).toHaveTextContent("Invite password is required.");
        expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    });
});

describe("EditRsvpModal people and removal", () => {
    it("lists people with church and dinner checkboxes and adds a +1 and a child", () => {
        mockPhone(false);
        render(<Harness initialState={makeEditState({ withRsvp: false })} />);

        const church = screen.getByRole("checkbox", { name: "Church for Demo Guest" });
        expect(church).toBeChecked();
        fireEvent.click(church);
        expect(screen.getByRole("checkbox", { name: "Church for Demo Guest" })).not.toBeChecked();

        fireEvent.click(screen.getByRole("button", { name: "Add +1" }));
        fireEvent.click(screen.getByRole("button", { name: "Add child" }));
        const people = within(screen.getByRole("list", { name: "People on this invite" }));
        expect(people.getAllByRole("listitem")).toHaveLength(3);
        expect(people.getByText("+1")).toBeInTheDocument();
        expect(people.getByText("Child")).toBeInTheDocument();
    });

    it("edits the category with autocomplete from existing categories", () => {
        mockPhone(false);
        render(<Harness initialState={makeEditState({ withRsvp: false })} categories={["Family", "Friends"]} />);
        const input = screen.getByLabelText("Category");
        expect(input).toHaveAttribute("placeholder", "No category");
        expect(document.querySelectorAll("datalist option")).toHaveLength(2);
        fireEvent.change(input, { target: { value: "Colleagues" } });
        expect(screen.getByLabelText("Category")).toHaveValue("Colleagues");
    });

    it("asks before removing an invite, and Keep returns to the footer", () => {
        mockPhone(false);
        const onRemove = vi.fn();
        render(<Harness initialState={makeEditState({ withRsvp: false })} onRemove={onRemove} />);

        fireEvent.click(screen.getByRole("button", { name: "Remove" }));
        expect(screen.getByText("Remove this invite?")).toBeInTheDocument();
        expect(screen.getByText(/Notion pages are archived and can be restored for 30 days/)).toBeInTheDocument();
        expect(onRemove).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Keep" }));
        expect(screen.queryByText("Remove this invite?")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Remove" }));
        fireEvent.click(screen.getByRole("button", { name: "Remove invite" }));
        expect(onRemove).toHaveBeenCalledTimes(1);
    });

    it("adds new slots church only, removes an unreplied slot at once and never offers x on the main guest", () => {
        mockPhone(false);
        render(<Harness initialState={makeEditState({ withRsvp: false })} />);
        fireEvent.click(screen.getByRole("button", { name: "Add child" }));
        const people = within(screen.getByRole("list", { name: "People on this invite" }));
        // New slots copy the main guest's invited events (the fixture's main guest has both).
        expect(people.getByRole("checkbox", { name: "Church for Child" })).toBeChecked();
        expect(people.getByRole("checkbox", { name: "Dinner for Child" })).toBeChecked();
        fireEvent.click(people.getByRole("checkbox", { name: "Dinner for Demo Guest" }));
        fireEvent.click(people.getByRole("button", { name: "Remove child" }));
        fireEvent.click(screen.getByRole("button", { name: "Add child" }));
        expect(people.getByRole("checkbox", { name: "Dinner for Child" })).not.toBeChecked();
        expect(people.getAllByRole("button", { name: /^Remove/ })).toHaveLength(1);
        fireEvent.click(people.getByRole("button", { name: "Remove child" }));
        expect(people.queryByRole("button", { name: "Remove child" })).toBeNull();
    });

    it("marks a saved slot removed, and asks first when it has replied", () => {
        mockPhone(false);
        const base = makeEditState({ withRsvp: true });
        const slot = {
            ...base.editGuests[0],
            id: "slot-1",
            fullName: "Plus One",
            isPlusOne: true,
            slotType: "plus_one" as const,
            churchAttending: true,
        };
        render(<Harness initialState={{ ...base, editGuests: [base.editGuests[0], slot] }} />);
        const people = within(screen.getByRole("list", { name: "People on this invite" }));
        fireEvent.click(people.getByRole("button", { name: "Remove +1" }));
        expect(screen.getByText("This +1 has a name or a reply. Removing them deletes it.")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Keep" }));
        expect(people.getByRole("button", { name: "Remove +1" })).toBeInTheDocument();
        fireEvent.click(people.getByRole("button", { name: "Remove +1" }));
        const confirm = screen.getByText(/has a name or a reply/).closest("div") as HTMLElement;
        fireEvent.click(within(confirm).getByRole("button", { name: "Remove" }));
        expect(people.queryByRole("button", { name: "Remove +1" })).toBeNull();
        expect(people.getAllByRole("listitem")).toHaveLength(1);
    });

    it("fills the children from one comma-separated box, and holds extra names until a child is added", () => {
        const base = makeEditState({ withRsvp: false });
        render(<Harness initialState={base} />);
        expect(screen.queryByLabelText("Kids' names")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Add child" }));
        const box = screen.getByLabelText("Kids' names");
        fireEvent.change(box, { target: { value: "Millie, Lexi" } });
        fireEvent.blur(box);
        const people = screen.getByRole("list", { name: "People on this invite" });
        expect(people).toHaveTextContent("Millie");
        expect(people).not.toHaveTextContent("Lexi");
        expect(box).toHaveValue("Millie, Lexi");
        expect(box).toHaveAccessibleDescription(/more names than children/);

        // Still there to clear once the only child is gone.
        fireEvent.click(screen.getByRole("button", { name: "Remove child" }));
        expect(box).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Add child" }));

        fireEvent.click(screen.getByRole("button", { name: "Add child" }));
        expect(people).toHaveTextContent("Lexi");
        expect(box).toHaveAccessibleDescription("2 children on this invite. Separate names with commas.");
    });
});
