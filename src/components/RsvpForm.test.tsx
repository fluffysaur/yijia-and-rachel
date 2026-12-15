import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { InviteGroup, InviteGuest, RsvpResponse } from "../types/rsvp";
import { RsvpForm } from "./RsvpForm";

function makeGuest(id: string, name: string, overrides: Partial<InviteGuest> = {}): InviteGuest {
    return {
        id,
        sortOrder: 0,
        name,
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
        ...overrides,
    };
}

const inviteGroup: InviteGroup = {
    id: "invite-1",
    groupName: "Alexandrina Montgomery-Featherstone",
    guests: [
        makeGuest("g-1", "Alexandrina Montgomery-Featherstone", { sortOrder: 0 }),
        makeGuest("g-2", "Plus One", { sortOrder: 1, isPlusOne: true }),
    ],
};

describe("RsvpForm", () => {
    it("renders Accept and Decline per guest without upfront errors or Decline all link", () => {
        render(<RsvpForm inviteGroup={inviteGroup} onSubmit={vi.fn()} submitting={false} />);

        expect(screen.queryByRole("alert")).toBeNull();
        expect(screen.queryByText(/decline all/i)).toBeNull();
        expect(screen.getByRole("button", { name: "Submit RSVP" })).toBeEnabled();

        const g1Group = screen.getByRole("group", {
            name: "Response for Alexandrina Montgomery-Featherstone",
        });
        expect(g1Group.className).toContain("grid-cols-2");
        expect(within(g1Group).getByRole("button", { name: "Accept" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
        expect(within(g1Group).getByRole("button", { name: "Decline" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );

        const g2Group = screen.getByRole("group", { name: "Response for Plus One" });
        expect(within(g2Group).getByRole("button", { name: "Accept" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
        expect(within(g2Group).getByRole("button", { name: "Decline" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
    });

    it("explains what is missing only after submitting an incomplete form", () => {
        const onSubmit = vi.fn().mockResolvedValue(undefined);
        render(<RsvpForm inviteGroup={inviteGroup} onSubmit={onSubmit} submitting={false} />);

        fireEvent.click(screen.getByRole("button", { name: "Submit RSVP" }));

        expect(onSubmit).not.toHaveBeenCalled();
        const alert = screen.getByRole("alert");
        expect(alert.className).toContain("text-rose-text");
        expect(alert).toHaveTextContent(
            "Please enter the name of the person submitting this RSVP.",
        );
        expect(alert).toHaveTextContent(
            "Please choose Accept or Decline for Alexandrina Montgomery-Featherstone.",
        );
        expect(alert).toHaveTextContent("Please choose Accept or Decline for Plus One.");

        // Accepting without checking any event triggers the event-or-decline error;
        // accepting a +1 with an event checked requires the +1 guest name.
        const g1Group = screen.getByRole("group", {
            name: "Response for Alexandrina Montgomery-Featherstone",
        });
        fireEvent.click(within(g1Group).getByRole("button", { name: "Accept" }));
        fireEvent.click(screen.getByLabelText("Church & Lunch"));
        fireEvent.click(screen.getByLabelText("Dinner Banquet"));

        const g2Group = screen.getByRole("group", { name: "Response for Plus One" });
        fireEvent.click(within(g2Group).getByRole("button", { name: "Accept" }));

        fireEvent.click(screen.getByRole("button", { name: "Submit RSVP" }));

        const updatedAlert = screen.getByRole("alert");
        expect(updatedAlert).toHaveTextContent(
            "Please select at least one event for Alexandrina Montgomery-Featherstone, or choose Decline.",
        );
        expect(updatedAlert).toHaveTextContent("Please enter a name for Plus One.");
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("defaults invited events on Accept, hides them on Decline, and submits explicit decline", () => {
        const onSubmit = vi.fn().mockResolvedValue(undefined);
        render(<RsvpForm inviteGroup={inviteGroup} onSubmit={onSubmit} submitting={false} />);

        fireEvent.change(screen.getByLabelText("Responder name"), {
            target: { value: "Alexandrina Montgomery-Featherstone" },
        });

        const g1Group = screen.getByRole("group", {
            name: "Response for Alexandrina Montgomery-Featherstone",
        });
        fireEvent.click(within(g1Group).getByRole("button", { name: "Accept" }));
        expect(screen.getByLabelText("Church & Lunch")).toBeChecked();
        expect(screen.getByLabelText("Dinner Banquet")).toBeChecked();

        fireEvent.click(within(g1Group).getByRole("button", { name: "Decline" }));
        expect(screen.queryByLabelText("Church & Lunch")).toBeNull();
        expect(screen.queryByLabelText("Dinner Banquet")).toBeNull();

        const g2Group = screen.getByRole("group", { name: "Response for Plus One" });
        fireEvent.click(within(g2Group).getByRole("button", { name: "Decline" }));

        fireEvent.click(screen.getByRole("button", { name: "Submit RSVP" }));

        expect(screen.queryByRole("alert")).toBeNull();
        expect(onSubmit).toHaveBeenCalledWith({
            inviteGroupId: "invite-1",
            responderName: "Alexandrina Montgomery-Featherstone",
            generalNotes: "",
            guests: [
                {
                    guestId: "g-1",
                    customName: "",
                    churchAttending: false,
                    dinnerAttending: false,
                    dinnerMeal: "Standard (Chinese Banquet)",
                    dietaryPreference: "",
                },
                {
                    guestId: "g-2",
                    customName: "",
                    churchAttending: false,
                    dinnerAttending: false,
                    dinnerMeal: "Standard (Chinese Banquet)",
                    dietaryPreference: "",
                },
            ],
        });
    });

    it("initializes Accept and Decline choices when editing an existing RSVP", () => {
        const existingGroup: InviteGroup = {
            ...inviteGroup,
            guests: [
                makeGuest("g-1", "Alexandrina Montgomery-Featherstone", {
                    sortOrder: 0,
                    churchAttending: false,
                    dinnerAttending: false,
                }),
                makeGuest("g-2", "Plus One", {
                    sortOrder: 1,
                    isPlusOne: true,
                    customName: "Julian Vance",
                    churchAttending: true,
                    dinnerAttending: false,
                }),
            ],
        };
        const initialRsvp: RsvpResponse = {
            id: "rsvp-1",
            inviteGroupId: "invite-1",
            responderName: "Alexandrina Montgomery-Featherstone",
            generalNotes: "",
            lockedForGuestEdit: false,
            submittedAt: "2026-12-01T00:00:00Z",
            updatedAt: "2026-12-01T00:00:00Z",
        };

        render(
            <RsvpForm
                inviteGroup={existingGroup}
                initialRsvp={initialRsvp}
                onSubmit={vi.fn()}
                submitting={false}
            />,
        );

        const g1Group = screen.getByRole("group", {
            name: "Response for Alexandrina Montgomery-Featherstone",
        });
        expect(within(g1Group).getByRole("button", { name: "Decline" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );

        const g2Group = screen.getByRole("group", { name: "Response for Julian Vance" });
        expect(within(g2Group).getByRole("button", { name: "Accept" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
    });
});
