import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../../content/wedding";
import { openingTimeline, type Invitation } from "../../lib/inviteOpening";
import { inviteSoundMutedKey } from "../../lib/inviteSounds";
import type { EventDetails } from "../../types/wedding";
import { InviteOpening, inviteLeaveFadeMs } from "./InviteOpening";

const sounds = vi.hoisted(() => ({ play: vi.fn(), prime: vi.fn(), close: vi.fn(), create: vi.fn() }));

vi.mock("../../lib/inviteSounds", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../lib/inviteSounds")>()),
    createInviteSoundPlayer: sounds.create,
}));

vi.mock("../effects/BotanicalFallingLeaves", () => ({
    BotanicalFallingLeaves: ({ once }: { once?: boolean }) => <div data-testid={once ? "petals-once" : "petals"} />,
}));

const dinner: EventDetails = {
    ...demoContent.ceremony,
    id: "dinner",
    label: "Evening Celebration",
    venueName: "Sample Dinner Hall",
    startTime: "7:00 PM",
    endTime: "10:00 PM",
};

const lunchOnly: Invitation = { addressee: "Alex & family", events: [demoContent.ceremony], replied: false };

function stubReducedMotion(reduce: boolean) {
    vi.stubGlobal(
        "matchMedia",
        vi.fn().mockReturnValue({ matches: reduce, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
    );
}

function renderOpening(invitation: Invitation = lunchOnly) {
    const onRsvp = vi.fn();
    const onViewSite = vi.fn();
    render(
        <InviteOpening
            {...invitation}
            onRsvp={onRsvp}
            onViewSite={onViewSite}
        />,
    );
    return { onRsvp, onViewSite };
}

const seal = () => screen.getByRole("button", { name: "Open your invitation" });
const heading = () => screen.getByRole("heading", { level: 1, name: /Yi Jia & Rachel/ });
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("InviteOpening", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        stubReducedMotion(false);
        vi.stubGlobal("scrollTo", vi.fn());
        sounds.play.mockReset();
        sounds.prime.mockReset();
        sounds.close.mockReset();
        sounds.create.mockReset().mockReturnValue({ play: sounds.play, prime: sounds.prime, close: sounds.close });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        localStorage.clear();
    });

    it("shows a sealed envelope with the folded card addressed to the guests", () => {
        renderOpening();
        expect(screen.getByText("You’re invited")).toBeVisible();
        expect(screen.getByText("Alex & family")).toBeInTheDocument();
        expect(seal()).toBeEnabled();
        expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    });

    it("keeps the card's buttons out of reach until it has opened", () => {
        renderOpening();
        expect(screen.getByRole("button", { name: "RSVP", hidden: true }).closest("[inert]")).not.toBeNull();
    });

    it("snaps the seal the moment it is pressed, and only once", () => {
        renderOpening();
        fireEvent.pointerDown(seal(), { button: 0 });
        expect(sounds.prime).toHaveBeenCalled();
        expect(sounds.play).toHaveBeenCalledWith("seal");

        fireEvent.click(seal());
        expect(sounds.play).toHaveBeenCalledTimes(1);
    });

    it("ignores a press with another mouse button", () => {
        renderOpening();
        fireEvent.pointerDown(seal(), { button: 2 });
        expect(sounds.play).not.toHaveBeenCalled();
    });

    it("opens the card after the full sequence, with petals at the unfold and focus on the card", () => {
        renderOpening();
        fireEvent.click(seal());
        expect(sounds.play).toHaveBeenCalledWith("seal");

        advance(openingTimeline.rise);
        expect(sounds.play).toHaveBeenCalledWith("slide");
        expect(screen.queryByTestId("petals-once")).toBeNull();

        advance(openingTimeline.unfold - openingTimeline.rise);
        expect(sounds.play).toHaveBeenCalledWith("lift");
        expect(screen.getByTestId("petals-once")).toBeInTheDocument();

        advance(openingTimeline.done - openingTimeline.unfold);
        expect(heading()).toHaveFocus();
        expect(screen.queryByRole("button", { name: "Open your invitation" })).toBeNull();
        expect(screen.getByRole("button", { name: "RSVP" }).closest("[inert]")).toBeNull();
    });

    it("loads the sounds with the envelope and lets them go when it leaves", () => {
        const { unmount } = render(
            <InviteOpening
                {...lunchOnly}
                onRsvp={vi.fn()}
                onViewSite={vi.fn()}
            />,
        );
        expect(sounds.create).toHaveBeenCalledTimes(1);
        unmount();
        expect(sounds.close).toHaveBeenCalled();
    });

    it("plays through when tapped during the opening, so a stray tap can't skip it", () => {
        renderOpening();
        fireEvent.click(seal());
        advance(openingTimeline.flap);
        fireEvent.click(screen.getByRole("main"));
        expect(screen.getByRole("button", { name: "RSVP", hidden: true }).closest("[inert]")).not.toBeNull();

        advance(openingTimeline.done - openingTimeline.flap);
        expect(heading()).toHaveFocus();
    });

    it("mutes the sounds without finishing the opening, and remembers it", () => {
        renderOpening();
        fireEvent.click(seal());
        fireEvent.click(screen.getByRole("button", { name: "Turn sound off" }));

        // Still mid-opening: the envelope is there, the buttons are not yet live.
        expect(screen.getByRole("button", { name: "Open your invitation", hidden: true })).toBeInTheDocument();
        expect(localStorage.getItem(inviteSoundMutedKey)).toBe("true");
        advance(openingTimeline.done);
        expect(sounds.play).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("button", { name: "Turn sound on" })).toHaveAttribute("aria-pressed", "true");
    });

    it("opens straight to the card with no petals or sound when motion is reduced", () => {
        stubReducedMotion(true);
        const { onViewSite } = renderOpening();
        expect(screen.queryByRole("button", { name: /Turn sound/ })).toBeNull();
        expect(sounds.create).not.toHaveBeenCalled();

        fireEvent.click(seal());
        expect(heading()).toHaveFocus();
        expect(screen.queryByTestId("petals-once")).toBeNull();
        expect(sounds.play).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "View site" }));
        expect(onViewSite).toHaveBeenCalledTimes(1);
    });

    it("lists only the lunch for a lunch invite and offers to RSVP", () => {
        const { onRsvp } = renderOpening();
        fireEvent.click(seal());
        advance(openingTimeline.done);

        expect(screen.getByText("Church Ceremony")).toBeInTheDocument();
        expect(screen.getByText(demoContent.ceremony.venueName)).toBeInTheDocument();
        expect(screen.queryByText("Sample Dinner Hall")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "RSVP" }));
        advance(inviteLeaveFadeMs);
        expect(onRsvp).toHaveBeenCalled();
    });

    it("adds the dinner for a dinner invite and offers to view a sent RSVP", () => {
        renderOpening({ addressee: "Alex & Sam", events: [demoContent.ceremony, dinner], replied: true });
        expect(screen.getByText("Church Ceremony")).toBeInTheDocument();
        expect(screen.getByText("Dinner Banquet")).toBeInTheDocument();
        expect(screen.getByText("Sample Dinner Hall")).toBeInTheDocument();
        expect(screen.getByText("7:00 PM – 10:00 PM")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "View your RSVP", hidden: true })).toBeInTheDocument();
    });

    it("fades to white, then shows the site from the top", () => {
        const { onViewSite } = renderOpening();
        fireEvent.click(seal());
        advance(openingTimeline.done);
        fireEvent.click(screen.getByRole("button", { name: "View site" }));

        advance(inviteLeaveFadeMs - 1);
        expect(onViewSite).not.toHaveBeenCalled();
        advance(1);
        expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "instant" });
        expect(onViewSite).toHaveBeenCalledTimes(1);
    });
});
