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

    it("asks for each attending child's name and submits it on that child", () => {
        const onSubmit = vi.fn();
        const child = { isPlusOne: true, slotType: "child" as const, dinnerInvited: false };
        const family = { ...inviteGroup, guests: [makeGuest("k-1", "Child", child)] };
        render(<RsvpForm inviteGroup={family} onSubmit={onSubmit} submitting={false} />);

        expect(screen.queryByText("+1")).toBeNull();
        fireEvent.change(screen.getByLabelText("Responder name"), { target: { value: "Alex" } });
        fireEvent.click(screen.getByRole("button", { name: "Accept" }));
        fireEvent.click(screen.getByRole("button", { name: "Submit RSVP" }));
        expect(screen.getByRole("alert")).toHaveTextContent("Please enter a name for each child who is coming.");

        fireEvent.change(screen.getByLabelText(/Child's name/), { target: { value: "Millie" } });
        fireEvent.click(screen.getByRole("button", { name: "Submit RSVP" }));
        expect(onSubmit.mock.calls[0][0].guests[0]).toMatchObject({ guestId: "k-1", customName: "Millie" });
    });

    describe("name fix", () => {
        const sendFix = () => vi.fn().mockImplementation(async (_guestId: string, name: string) => name);

        it("puts a pencil beside main guests only, and only when sending is wired up", () => {
            const { rerender } = render(<RsvpForm inviteGroup={inviteGroup} onSubmit={vi.fn()} submitting={false} />);
            expect(screen.queryByRole("button", { name: /^Fix how/ })).toBeNull();

            rerender(
                <RsvpForm inviteGroup={inviteGroup} onSubmit={vi.fn()} submitting={false} onSuggestNameFix={sendFix()} />,
            );
            expect(
                screen.getByRole("button", { name: "Fix how Alexandrina Montgomery-Featherstone is written" }),
            ).toBeInTheDocument();
            expect(screen.getAllByRole("button", { name: /^Fix how/ })).toHaveLength(1);
        });

        it("saves the fix straight away, leaves the name alone and shows a sage tag", async () => {
            const onSuggestNameFix = sendFix();
            const onSubmit = vi.fn();
            render(
                <RsvpForm
                    inviteGroup={inviteGroup}
                    onSubmit={onSubmit}
                    submitting={false}
                    onSuggestNameFix={onSuggestNameFix}
                />,
            );
            fireEvent.click(screen.getByRole("button", { name: /^Fix how/ }));
            fireEvent.change(screen.getByLabelText("How should it read?"), { target: { value: "Alexandrina M. Featherstone" } });
            fireEvent.click(screen.getByRole("button", { name: "Send" }));

            expect(await screen.findByText("Fix sent: Alexandrina M. Featherstone")).toBeInTheDocument();
            expect(onSuggestNameFix).toHaveBeenCalledWith("g-1", "Alexandrina M. Featherstone");
            expect(onSubmit).not.toHaveBeenCalled();
            expect(screen.queryByText("Alexandrina M. Featherstone")).toBeNull();
            expect(screen.getAllByText("Alexandrina Montgomery-Featherstone").length).toBeGreaterThan(0);
        });

        it("shows a fix already pending on the invite and lets a new one replace it", async () => {
            const withPending: InviteGroup = {
                ...inviteGroup,
                guests: [{ ...inviteGroup.guests[0], suggestedName: "Alex Featherstone" }, inviteGroup.guests[1]],
            };
            render(
                <RsvpForm inviteGroup={withPending} onSubmit={vi.fn()} submitting={false} onSuggestNameFix={sendFix()} />,
            );
            expect(screen.getByText("Fix sent: Alex Featherstone")).toBeInTheDocument();

            fireEvent.click(screen.getByRole("button", { name: /^Fix how/ }));
            expect(screen.getByLabelText("How should it read?")).toHaveValue("Alex Featherstone");
            fireEvent.change(screen.getByLabelText("How should it read?"), { target: { value: "Alexandrina Featherstone" } });
            fireEvent.click(screen.getByRole("button", { name: "Send" }));

            expect(await screen.findByText("Fix sent: Alexandrina Featherstone")).toBeInTheDocument();
            expect(screen.queryByText("Fix sent: Alex Featherstone")).toBeNull();
        });
    });
});
