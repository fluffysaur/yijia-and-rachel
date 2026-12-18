import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { InviteActionSheet } from "./InviteActionSheet";
import { NameFixReview } from "./NameFixReview";
import type { AdminInviteRow } from "../types";

const row: AdminInviteRow = {
    id: "invite-1",
    groupName: "Daniel Tan",
    rsvp: null,
    guests: [
        {
            id: "g-1",
            sortOrder: 0,
            name: "Daniel Tan",
            isPlusOne: false,
            customName: null,
            churchInvited: true,
            dinnerInvited: false,
            churchAttending: false,
            dinnerAttending: false,
            dinnerMeal: "Standard (Chinese Banquet)",
            dietaryPreference: "",
            remarks: "",
            churchCheckedIn: false,
            dinnerCheckedIn: false,
            suggestedName: "Daniel Wei Tan",
        },
    ],
};

describe("NameFixReview", () => {
    it("accepts the suggestion as typed, so the admin can edit it first", async () => {
        const onDecide = vi.fn().mockResolvedValue(undefined);
        render(<NameFixReview guestName="Daniel Tan" suggestedName="Daniel Wei Tan" onDecide={onDecide} />);
        const field = screen.getByLabelText("Name for Daniel Tan");
        expect(field).toHaveValue("Daniel Wei Tan");
        fireEvent.change(field, { target: { value: "  Daniel  Wei-Ming Tan " } });
        fireEvent.click(screen.getByRole("button", { name: "Accept" }));
        await waitFor(() => expect(onDecide).toHaveBeenCalledWith({ type: "accept", name: "Daniel Wei-Ming Tan" }));
    });

    it("dismisses without sending any name", async () => {
        const onDecide = vi.fn().mockResolvedValue(undefined);
        render(<NameFixReview guestName="Daniel Tan" suggestedName="Daniel Wei Tan" onDecide={onDecide} />);
        fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
        await waitFor(() => expect(onDecide).toHaveBeenCalledWith({ type: "dismiss" }));
    });

    it("blocks Accept on an empty name and shows an error when saving fails", async () => {
        const onDecide = vi.fn().mockRejectedValue(new Error("Unable to update invite."));
        render(<NameFixReview guestName="Daniel Tan" suggestedName="Daniel Wei Tan" onDecide={onDecide} />);
        fireEvent.change(screen.getByLabelText("Name for Daniel Tan"), { target: { value: " " } });
        expect(screen.getByRole("button", { name: "Accept" })).toBeDisabled();
        fireEvent.change(screen.getByLabelText("Name for Daniel Tan"), { target: { value: "Dan Tan" } });
        fireEvent.click(screen.getByRole("button", { name: "Accept" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Unable to update invite.");
        expect(screen.getByRole("button", { name: "Accept" })).toBeEnabled();
    });
});

describe("InviteActionSheet name fix", () => {
    const renderSheet = (onResolveNameFix = vi.fn().mockResolvedValue(undefined)) => {
        render(
            <MemoryRouter>
                <InviteActionSheet row={row} onClose={vi.fn()} onInviteMessage={vi.fn()} onEditRsvp={vi.fn()} onResolveNameFix={onResolveNameFix} />
            </MemoryRouter>,
        );
        return onResolveNameFix;
    };

    it("offers Accept and Dismiss beside the guest's name and reports the decision", async () => {
        const onResolve = renderSheet();
        const review = screen.getByRole("group", { name: "Name fix for Daniel Tan" });
        fireEvent.click(within(review).getByRole("button", { name: "Accept" }));
        await waitFor(() => expect(onResolve).toHaveBeenCalledWith(row, row.guests[0], { type: "accept", name: "Daniel Wei Tan" }));
        fireEvent.click(within(review).getByRole("button", { name: "Dismiss" }));
        await waitFor(() => expect(onResolve).toHaveBeenCalledWith(row, row.guests[0], { type: "dismiss" }));
    });

    it("shows nothing for guests without a suggestion", () => {
        render(
            <MemoryRouter>
                <InviteActionSheet
                    row={{ ...row, guests: [{ ...row.guests[0], suggestedName: null }] }}
                    onClose={vi.fn()}
                    onInviteMessage={vi.fn()}
                    onEditRsvp={vi.fn()}
                    onResolveNameFix={vi.fn()}
                />
            </MemoryRouter>,
        );
        expect(screen.queryByRole("group", { name: /Name fix/ })).toBeNull();
    });
});
