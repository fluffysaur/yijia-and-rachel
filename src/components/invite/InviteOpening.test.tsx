import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../../content/wedding";
import { openingTimeline, type Invitation } from "../../lib/inviteOpening";
import { inviteSoundMutedKey, markInviteSeen } from "../../lib/inviteSounds";
import type { EventDetails } from "../../types/wedding";
import {
    InviteOpening,
    inviteLeaveFadeMs,
    inviteLoaderDelayMs,
    inviteSettleMs,
    inviteSlowMs,
    type InviteLoadError,
} from "./InviteOpening";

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

const lunchOnly: Invitation = { groupKey: "group-maple", addressee: "Alex & family", events: [demoContent.ceremony], replied: false };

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
            invitation={invitation}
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

    it("prints the drawing and both names in one line on the card, with no corner sprigs", () => {
        renderOpening();
        const top = document.querySelector<HTMLElement>(".invite-card-top")!;
        expect(top.querySelector("img")).toHaveAttribute("src", expect.stringContaining("art-tablescape"));
        expect(screen.getByText("Yi Jia & Rachel")).toHaveClass("font-script", "whitespace-nowrap");
        expect(document.querySelectorAll(".invite-sheet svg")).toHaveLength(0);
    });

    it("writes guest names in the serif, never the script", () => {
        renderOpening({ ...lunchOnly, addressee: "Christopher & Alexandrina-Genevieve Tan-O’Sullivan" });
        const name = screen.getByText("Christopher & Alexandrina-Genevieve Tan-O’Sullivan");
        expect(name).toHaveClass("font-display");
        expect(name).not.toHaveClass("font-script");
    });

    it("shows a sealed envelope with the folded card addressed to the guests", () => {
        renderOpening();
        expect(screen.getByText("You’re invited")).toBeVisible();
        expect(screen.getByText("Alex & family")).toBeInTheDocument();
        expect(seal()).toBeEnabled();
        expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    });

    describe("repeat opens", () => {
        const skipButton = () => screen.getByRole("button", { name: "Skip" });

        it("plays the first open in full with no Skip, then remembers it for that group only", () => {
            renderOpening();
            expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
            fireEvent.click(seal());
            advance(openingTimeline.done - 1);
            expect(localStorage.length).toBe(0);
            advance(1);
            expect(heading()).toHaveFocus();
            expect(localStorage.getItem("wedding-invite-opened:group-maple")).toBe("true");
            expect(localStorage.getItem("wedding-invite-opened:group-oak")).toBeNull();
        });

        it("shows Skip from the start of a repeat open, beside the mute button", () => {
            markInviteSeen("group-maple");
            renderOpening();
            expect(skipButton()).toBeVisible();
            expect(screen.getByRole("button", { name: "Turn sound off" })).toBeVisible();
        });

        it("gives another group on the same device a first opening", () => {
            markInviteSeen("group-oak");
            renderOpening();
            expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
        });

        it("jumps to the open card, focuses the heading and plays no further sounds", () => {
            markInviteSeen("group-maple");
            renderOpening();
            fireEvent.click(seal());
            sounds.play.mockClear();
            fireEvent.click(skipButton());
            expect(sounds.close).toHaveBeenCalled();
            expect(screen.getByRole("main")).toHaveAttribute("data-phase", "open");
            expect(heading()).toHaveFocus();
            expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
            advance(openingTimeline.done);
            expect(sounds.play).not.toHaveBeenCalled();
            expect(screen.queryByTestId("petals-once")).toBeNull();
        });

        it("can skip while the envelope is still settling", () => {
            markInviteSeen("group-maple");
            renderOpening();
            fireEvent.click(skipButton());
            advance(inviteSettleMs);
            expect(screen.getByRole("main")).toHaveAttribute("data-phase", "open");
        });

        it("shows no Skip under reduced motion", () => {
            stubReducedMotion(true);
            markInviteSeen("group-maple");
            renderOpening();
            expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
        });

        it("does not mark an open as seen under reduced motion", () => {
            stubReducedMotion(true);
            renderOpening();
            fireEvent.click(seal());
            expect(localStorage.length).toBe(0);
        });

        it("shows no Skip and does not throw when storage is unavailable", () => {
            vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
                throw new Error("denied");
            });
            vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
                throw new Error("denied");
            });
            renderOpening();
            expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
            fireEvent.click(seal());
            advance(openingTimeline.done);
            expect(heading()).toHaveFocus();
            vi.restoreAllMocks();
        });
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
                invitation={lunchOnly}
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
        renderOpening({ groupKey: "group-oak", addressee: "Alex & Sam", events: [demoContent.ceremony, dinner], replied: true });
        expect(screen.getByText("Church Ceremony")).toBeInTheDocument();
        expect(screen.getByText("Dinner Banquet")).toBeInTheDocument();
        expect(screen.getByText("Sample Dinner Hall")).toBeInTheDocument();
        expect(screen.getByText("7:00 PM – 10:00 PM")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "View your RSVP", hidden: true })).toBeInTheDocument();
    });

    it("fades to ivory, then shows the site from the top", () => {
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

    describe("loading screen", () => {
        const stage = () => screen.getByRole("main");
        const fakeSeal = () => screen.getByRole("button", { name: "Open your invitation", hidden: true });
        const loadError = (overrides: Partial<InviteLoadError> = {}): InviteLoadError => ({
            message: "We couldn't reach the site.",
            onRetry: vi.fn(),
            onPassword: vi.fn(),
            ...overrides,
        });
        const renderLoader = (props: { invitation?: Invitation | null; loadError?: InviteLoadError | null } = {}) => {
            const ui = (next: typeof props) => (
                <InviteOpening
                    invitation={next.invitation ?? null}
                    loadError={next.loadError ?? null}
                    onRsvp={vi.fn()}
                    onViewSite={vi.fn()}
                />
            );
            const view = render(ui(props));
            return { ...view, update: (next: typeof props) => view.rerender(ui(next)) };
        };

        it("shows the monogram ring with a status line, the artwork hidden from screen readers", () => {
            renderLoader();
            expect(stage()).toHaveAttribute("data-phase", "loading");
            expect(screen.getByRole("status")).toHaveTextContent("Your invitation is on its way…");
            expect(screen.queryByText(/longer than usual/)).toBeNull();
            expect(document.querySelector(".monogram-ring")).toHaveAttribute("aria-hidden", "true");
            expect(fakeSeal().closest("[aria-hidden='true']")).not.toBeNull();
            expect(fakeSeal()).toBeDisabled();
            expect(screen.queryByRole("button", { name: "Open your invitation" })).toBeNull();
        });

        it("says so when loading takes longer than 6 seconds", () => {
            renderLoader();
            advance(inviteSlowMs - 1);
            expect(screen.queryByText(/longer than usual/)).toBeNull();
            advance(1);
            expect(screen.getByRole("status")).toHaveTextContent("This is taking a little longer than usual.");
        });

        it("clears its timers when it unmounts", () => {
            const { unmount } = renderLoader();
            unmount();
            expect(vi.getTimerCount()).toBe(0);
        });

        it("drops the slow timer once the invitation is ready", () => {
            const { update } = renderLoader();
            advance(inviteSlowMs - 1000);
            update({ invitation: lunchOnly });
            advance(inviteSlowMs);
            expect(screen.queryByText(/longer than usual/)).toBeNull();
        });

        it("drops the slow timer when loading fails", () => {
            const { update } = renderLoader();
            advance(inviteSlowMs - 1000);
            update({ loadError: loadError() });
            advance(inviteSlowMs);
            expect(screen.queryByText(/longer than usual/)).toBeNull();
        });

        it("goes straight to the envelope when the invitation is ready, with no added wait", () => {
            const { update } = renderLoader();
            update({ invitation: lunchOnly });
            expect(stage()).toHaveAttribute("data-phase", "settling");
        });

        it("keeps the seal out of reach until the envelope has settled, even if no animation event fires", () => {
            const { update } = renderLoader();
            update({ invitation: lunchOnly });
            expect(fakeSeal()).toBeDisabled();
            fireEvent.click(fakeSeal());
            expect(stage()).toHaveAttribute("data-phase", "settling");

            advance(inviteSettleMs - 1);
            expect(fakeSeal()).toBeDisabled();
            advance(1);
            expect(stage()).toHaveAttribute("data-phase", "sealed");
            expect(seal()).toBeEnabled();
            expect(screen.getByText("You’re invited")).toBeVisible();
            expect(screen.queryByRole("status")).toBeNull();

            fireEvent.click(seal());
            expect(stage()).toHaveAttribute("data-phase", "opening");
        });

        it("lets a seal that settled open the card as usual", () => {
            const { update } = renderLoader();
            update({ invitation: lunchOnly });
            advance(inviteSettleMs);
            fireEvent.click(seal());
            advance(openingTimeline.done);
            expect(heading()).toHaveFocus();
        });

        it("keeps the ring above Try again and the password button, and focuses the message", () => {
            const error = loadError();
            renderLoader({ loadError: error });
            expect(stage()).toHaveAttribute("data-phase", "error");
            expect(screen.getByRole("alert")).toHaveTextContent("We couldn't reach the site.");
            expect(screen.getByRole("alert")).toHaveFocus();
            expect(screen.queryByRole("status")).toBeNull();
            expect(document.querySelector(".monogram-ring")).not.toBeNull();

            fireEvent.click(screen.getByRole("button", { name: "Try again" }));
            expect(error.onRetry).toHaveBeenCalledTimes(1);
            fireEvent.click(screen.getByRole("button", { name: "Enter your password instead" }));
            expect(error.onPassword).toHaveBeenCalledTimes(1);
        });

        it("hides the password button when a password would not help", () => {
            renderLoader({ loadError: loadError({ onPassword: undefined }) });
            expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
            expect(screen.queryByRole("button", { name: "Enter your password instead" })).toBeNull();
        });

        it("returns cleanly from the error to loading, and the slow timer starts over", () => {
            const { update } = renderLoader({ loadError: loadError() });
            update({ loadError: null });
            expect(stage()).toHaveAttribute("data-phase", "loading");
            expect(screen.getByRole("status")).toHaveTextContent("Your invitation is on its way…");
            expect(screen.queryByRole("alert")).toBeNull();
            expect(screen.queryByText(/longer than usual/)).toBeNull();

            advance(inviteSlowMs);
            expect(screen.getByText(/longer than usual/)).toBeInTheDocument();
        });

        it("waits half a second before showing the ring, but announces loading at once", () => {
            renderLoader();
            expect(screen.getByRole("status")).toHaveTextContent("Your invitation is on its way…");
            advance(inviteLoaderDelayMs - 1);
            expect(stage()).not.toHaveAttribute("data-waited");
            advance(1);
            expect(stage()).toHaveAttribute("data-waited");
        });

        it("never shows the ring when the invitation arrives within half a second", () => {
            const { update } = renderLoader();
            advance(inviteLoaderDelayMs - 1);
            update({ invitation: lunchOnly });
            advance(inviteSettleMs);
            expect(stage()).toHaveAttribute("data-phase", "sealed");
            expect(stage()).not.toHaveAttribute("data-waited");
        });

        it("keeps the ring in view when trying again after a failure", () => {
            const { update } = renderLoader({ loadError: loadError() });
            update({ loadError: null });
            expect(stage()).toHaveAttribute("data-phase", "loading");
            expect(stage()).toHaveAttribute("data-waited");
        });

        it("fades to the envelope sooner when motion is reduced", () => {
            stubReducedMotion(true);
            const { update } = renderLoader();
            expect(stage()).toHaveAttribute("data-reduced");
            expect(screen.getByRole("status")).toHaveTextContent("Your invitation is on its way…");

            update({ invitation: lunchOnly });
            expect(fakeSeal()).toBeDisabled();
            advance(499);
            expect(stage()).toHaveAttribute("data-phase", "settling");
            advance(1);
            expect(seal()).toBeEnabled();
        });
    });
});
