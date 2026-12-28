import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { InviteGroup, InviteGuest } from "../../types/rsvp";
import { GeneralThankYou } from "./GeneralThankYou";

const promise = "We can’t wait to celebrate with you.";
const hashFixture = "harbour-teo-maple";

function reply(places: Partial<InviteGuest>): InviteGroup {
    const guest = {
        id: "one",
        name: "Harbour Teo",
        isPlusOne: false,
        customName: null,
        churchAttending: false,
        dinnerAttending: false,
        churchRequest: null,
        dinnerRequest: null,
        ...places,
    } as InviteGuest;
    return { id: "g", groupName: guest.name, guests: [guest] };
}

const show = (places: Partial<InviteGuest>, mobile: string | null = null) =>
    render(<GeneralThankYou inviteGroup={reply(places)} invitePassword={hashFixture} mobile={mobile} />);

describe("GeneralThankYou", () => {
    it("looks forward to celebrating once a place is confirmed", () => {
        show({ churchAttending: true, dinnerRequest: "requested" });
        expect(screen.getByText(promise)).toBeInTheDocument();
    });

    it.each([
        ["only requested", { churchRequest: "requested", dinnerRequest: "requested" } as const],
        ["unable to host", { churchRequest: "declined", dinnerRequest: "declined" } as const],
    ])("promises nothing when everything is %s", (_, places) => {
        show(places);
        expect(screen.queryByText(promise)).not.toBeInTheDocument();
        expect(screen.getByText("We’ve received your reply.")).toBeInTheDocument();
    });

    it.each([
        ["to the number just typed", "+6580000000", "https://wa.me/6580000000?text="],
        ["to a chat they pick", null, "https://wa.me/?text="],
    ])("opens WhatsApp in a new tab %s", (_, mobile, start) => {
        show({ churchAttending: true }, mobile);
        const link = screen.getByRole("link", { name: "Send to my WhatsApp" });
        expect(link.getAttribute("href")).toContain(start);
        expect(decodeURIComponent(link.getAttribute("href") ?? "")).toContain(`/invite#${hashFixture}`);
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noreferrer");
    });
});
