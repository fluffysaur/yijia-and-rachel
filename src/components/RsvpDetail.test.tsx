import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { InviteGroup, InviteGuest, RsvpResponse } from "../types/rsvp";
import { RsvpDetail } from "./RsvpDetail";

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

const baseRsvp: RsvpResponse = {
    id: "rsvp-1",
    inviteGroupId: "invite-1",
    responderName: "Alexandrina Montgomery-Featherstone",
    generalNotes: "",
    lockedForGuestEdit: false,
    submittedAt: "2026-12-10T10:00:00Z",
    updatedAt: "2026-12-10T10:00:00Z",
};

describe("RsvpDetail", () => {
    it("displays Declined and a warm message instead of RSVPed, 0 attending when all guests declined", () => {
        const declinedGroup: InviteGroup = {
            id: "invite-1",
            groupName: "Alexandrina Montgomery-Featherstone",
            guests: [makeGuest("g-1", "Alexandrina Montgomery-Featherstone")],
        };

        render(<RsvpDetail inviteGroup={declinedGroup} rsvp={baseRsvp} canEdit />);

        expect(screen.getByText("Declined")).toBeInTheDocument();
        expect(screen.queryByText("RSVPed")).toBeNull();
        expect(screen.queryByText(/0 attending/i)).toBeNull();
        expect(
            screen.getByText(
                "We're sorry you won't be able to join us. Thank you for letting us know.",
            ),
        ).toBeInTheDocument();
    });

    it("displays RSVPed and attending counts when at least one guest is attending", () => {
        const attendingGroup: InviteGroup = {
            id: "invite-1",
            groupName: "Alexandrina Montgomery-Featherstone",
            guests: [
                makeGuest("g-1", "Alexandrina Montgomery-Featherstone", {
                    churchAttending: true,
                    dinnerAttending: true,
                    dinnerMeal: "Vegetarian",
                }),
            ],
        };

        render(<RsvpDetail inviteGroup={attendingGroup} rsvp={baseRsvp} canEdit={false} />);

        const statusLabel = screen.getByText("RSVPed");
        expect(statusLabel).toBeInTheDocument();
        expect(statusLabel.className).toContain("text-olive");
        expect(screen.queryByText("Declined")).toBeNull();
        expect(screen.getAllByText("1 attending")).toHaveLength(2);
        const lockedNote = screen.getByText(
            "This RSVP is locked for guest editing. Please contact us for changes.",
        );
        expect(lockedNote.className).toContain("text-plum");
    });

    it("shows the personal link only when it is given one", () => {
        const group: InviteGroup = {
            id: "invite-1",
            groupName: "Harbour Teo",
            guests: [makeGuest("g-1", "Harbour Teo", { churchAttending: true })],
        };
        const { rerender } = render(<RsvpDetail inviteGroup={group} rsvp={baseRsvp} />);
        expect(screen.queryByText("Keep your personal link")).toBeNull();

        rerender(<RsvpDetail inviteGroup={group} rsvp={baseRsvp} invitePassword="harbour-teo-maple" />);
        expect(screen.getByText(/\/invite#harbour-teo-maple$/)).toBeInTheDocument();
    });

    it("lets a guest suggest a name fix after replying, for main guests only", async () => {
        const group: InviteGroup = {
            id: "invite-1",
            groupName: "Daniel Tan",
            guests: [
                makeGuest("g-1", "Daniel Tan", { churchAttending: true }),
                makeGuest("g-2", "Plus One", { isPlusOne: true, customName: "Sam Lee" }),
            ],
        };
        const onSuggestNameFix = vi.fn().mockImplementation(async (_id: string, name: string) => name);
        render(<RsvpDetail inviteGroup={group} rsvp={baseRsvp} onSuggestNameFix={onSuggestNameFix} />);

        expect(screen.getAllByRole("button", { name: /^Fix how/ })).toHaveLength(1);
        fireEvent.click(screen.getByRole("button", { name: "Fix how Daniel Tan is written" }));
        fireEvent.change(screen.getByLabelText("How should it read?"), { target: { value: "Daniel Wei Tan" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByText("Fix sent: Daniel Wei Tan")).toBeInTheDocument();
        expect(onSuggestNameFix).toHaveBeenCalledWith("g-1", "Daniel Wei Tan");
    });
});
