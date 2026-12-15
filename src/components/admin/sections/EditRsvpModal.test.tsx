import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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
}: {
    initialState: AdminRsvpEditState;
    open?: boolean;
    saveError?: string | null;
    onSave?: () => void;
    onClose?: () => void;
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
        />
    );
}

describe("EditRsvpModal", () => {
    it("asks for confirmation stating the guest reply will be deleted when changing an existing RSVP to Awaiting RSVP, and saves on confirm", () => {
        const onSave = vi.fn();
        render(<Harness initialState={makeEditState({ withRsvp: true })} onSave={onSave} />);

        fireEvent.change(screen.getByLabelText("RSVP status"), { target: { value: "pending" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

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
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

        expect(screen.getByText(/delete the guest's reply/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        expect(onSave).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.queryByText(/delete the guest's reply/i)).toBeNull();
        expect(screen.getByLabelText("RSVP status")).toHaveValue("pending");
        expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    });

    it("saves an invite with an existing RSVP without confirmation when status stays RSVPed", () => {
        const onSave = vi.fn();
        render(<Harness initialState={makeEditState({ withRsvp: true })} onSave={onSave} />);

        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

        expect(screen.queryByText(/delete the guest's reply/i)).toBeNull();
        expect(onSave).toHaveBeenCalledTimes(1);
    });

    it("saves an invite without an existing RSVP as before without a confirmation prompt", () => {
        const onSave = vi.fn();
        render(<Harness initialState={makeEditState({ withRsvp: false })} onSave={onSave} />);

        fireEvent.change(screen.getByLabelText("Internal notes"), { target: { value: "Updated note" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

        expect(screen.queryByText(/delete the guest's reply/i)).toBeNull();
        expect(onSave).toHaveBeenCalledTimes(1);
    });

    it("does not prompt for confirmation on an invite without an existing RSVP even after toggling status", () => {
        const onSave = vi.fn();
        render(<Harness initialState={makeEditState({ withRsvp: false })} onSave={onSave} />);

        fireEvent.change(screen.getByLabelText("RSVP status"), { target: { value: "submitted" } });
        fireEvent.change(screen.getByLabelText("RSVP status"), { target: { value: "pending" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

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

        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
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

        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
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
