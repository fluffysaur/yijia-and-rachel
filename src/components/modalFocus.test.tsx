import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { siteConfig } from "../content/siteConfig";
import { getTabbableElements } from "../lib/useDialogFocus";
import { FadeModal } from "./FadeModal";
import { GalleryModal } from "./GalleryModal";
import { RsvpModalProvider } from "./RsvpModal";
import { useRsvpModal } from "./RsvpModalContext";
import { PrintReceptionSignModal } from "./admin/sections/PrintReceptionSignModal";
import { AuthProvider } from "./auth/AuthContext";
import { ContentProvider } from "./content/ContentContext";

vi.mock("qrcode", () => ({
    default: {
        toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,mock-qr"),
    },
}));

function pressKey(key: string, options: KeyboardEventInit = {}) {
    fireEvent.keyDown(document, { key, ...options });
}

function FadeModalHarness({ closeDisabled = false }: { closeDisabled?: boolean }) {
    const [open, setOpen] = useState(false);

    return (
        <div>
            <button type="button" onClick={() => setOpen(true)}>
                Open fade modal
            </button>
            <FadeModal
                open={open}
                title="Test Modal"
                onClose={() => setOpen(false)}
                closeDisabled={closeDisabled}
            >
                <input aria-label="First field" />
                <button type="button">Last action</button>
            </FadeModal>
        </div>
    );
}

function RsvpModalHarness() {
    const { openRsvp } = useRsvpModal();

    return (
        <button type="button" onClick={openRsvp}>
            Open RSVP
        </button>
    );
}

function GalleryModalHarness() {
    const [activeIndex, setActiveIndex] = useState<number | null>(null);

    return (
        <div>
            <button type="button" onClick={() => setActiveIndex(0)}>
                Open gallery
            </button>
            {activeIndex !== null ? (
                <GalleryModal
                    images={siteConfig.gallery.slice(0, 3)}
                    activeIndex={activeIndex}
                    onChange={setActiveIndex}
                    onClose={() => setActiveIndex(null)}
                />
            ) : null}
        </div>
    );
}

function PrintModalHarness() {
    const [open, setOpen] = useState(false);

    return (
        <div>
            <button type="button" onClick={() => setOpen(true)}>
                Open print sign
            </button>
            <PrintReceptionSignModal
                open={open}
                onClose={() => setOpen(false)}
                checkInUrl="https://example.com/check-in"
                activeEvent="ceremony"
            />
        </div>
    );
}

describe("Modal focus management", () => {
    beforeEach(() => {
        localStorage.clear();
        Element.prototype.scrollIntoView = vi.fn();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe("FadeModal", () => {
        it("has zero Tab stops when closed", () => {
            render(<FadeModalHarness />);

            const dialog = screen.getByRole("dialog", { hidden: true });
            expect(dialog).toHaveAttribute("inert");
            expect(dialog).toHaveAttribute("aria-hidden", "true");
            expect(getTabbableElements(dialog)).toHaveLength(0);
        });

        it("moves focus in on open, wraps Tab forward and backward, closes on Escape, and restores trigger focus", () => {
            render(<FadeModalHarness />);

            const trigger = screen.getByRole("button", { name: "Open fade modal" });
            trigger.focus();
            fireEvent.click(trigger);

            const dialog = screen.getByRole("dialog", { name: "Test Modal" });
            expect(dialog).not.toHaveAttribute("inert");

            const closeButton = screen.getByRole("button", { name: "Close Test Modal" });
            const lastAction = screen.getByRole("button", { name: "Last action" });
            expect(document.activeElement).toBe(closeButton);

            // Reverse Tab from first focusable element wraps to last.
            pressKey("Tab", { shiftKey: true });
            expect(document.activeElement).toBe(lastAction);

            // Forward Tab from last focusable element wraps to first.
            pressKey("Tab");
            expect(document.activeElement).toBe(closeButton);

            // Escape closes and restores focus to trigger.
            pressKey("Escape");
            expect(dialog).toHaveAttribute("inert");
            expect(getTabbableElements(dialog)).toHaveLength(0);
            expect(document.activeElement).toBe(trigger);
        });

        it("does not close on Escape when closeDisabled is true", () => {
            render(<FadeModalHarness closeDisabled />);

            const trigger = screen.getByRole("button", { name: "Open fade modal" });
            trigger.focus();
            fireEvent.click(trigger);

            const dialog = screen.getByRole("dialog", { name: "Test Modal" });
            pressKey("Escape");
            expect(dialog).not.toHaveAttribute("inert");
        });

        it("skips disabled controls inside a disabled fieldset when trapping Tab", () => {
            render(
                <FadeModal open title="Fieldset Modal" onClose={vi.fn()}>
                    <fieldset disabled>
                        <input aria-label="Locked input" />
                        <button type="button">Locked button</button>
                    </fieldset>
                    <button type="button">Confirm action</button>
                </FadeModal>,
            );

            const closeButton = screen.getByRole("button", { name: "Close Fieldset Modal" });
            const confirmButton = screen.getByRole("button", { name: "Confirm action" });

            expect(document.activeElement).toBe(closeButton);

            pressKey("Tab", { shiftKey: true });
            expect(document.activeElement).toBe(confirmButton);

            pressKey("Tab");
            expect(document.activeElement).toBe(closeButton);
        });
    });

    describe("RsvpModalProvider", () => {
        function renderRsvpHarness() {
            return render(
                <MemoryRouter>
                    <AuthProvider>
                        <ContentProvider>
                            <RsvpModalProvider>
                                <RsvpModalHarness />
                            </RsvpModalProvider>
                        </ContentProvider>
                    </AuthProvider>
                </MemoryRouter>,
            );
        }

        it("renders no dialog or Tab stops when closed", () => {
            renderRsvpHarness();
            expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
        });

        it("takes focus on open, traps Tab, closes on Escape, removes Tab stops immediately, and restores focus", async () => {
            vi.useFakeTimers();
            renderRsvpHarness();

            const trigger = screen.getByRole("button", { name: "Open RSVP" });
            trigger.focus();
            fireEvent.click(trigger);

            const dialog = screen.getByRole("dialog", { name: "RSVP" });
            const tabbable = getTabbableElements(dialog);
            expect(tabbable.length).toBeGreaterThan(0);
            expect(document.activeElement).toBe(tabbable[0]);

            // Reverse wrap from first to last.
            pressKey("Tab", { shiftKey: true });
            expect(document.activeElement).toBe(tabbable[tabbable.length - 1]);

            // Forward wrap from last to first.
            pressKey("Tab");
            expect(document.activeElement).toBe(tabbable[0]);

            // Escape starts closing: zero Tab stops immediately during fade-out and focus restored.
            pressKey("Escape");
            expect(dialog).toHaveAttribute("inert");
            expect(getTabbableElements(dialog)).toHaveLength(0);
            expect(document.activeElement).toBe(trigger);

            // Fade-out timer finishes and unmounts the dialog.
            act(() => {
                vi.advanceTimersByTime(550);
            });
            expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
        });
    });

    describe("GalleryModal", () => {
        it("takes focus on open, wraps Tab, keeps focus across photo changes, closes on Escape, and restores trigger focus", () => {
            render(<GalleryModalHarness />);

            const trigger = screen.getByRole("button", { name: "Open gallery" });
            trigger.focus();
            fireEvent.click(trigger);

            const dialog = screen.getByRole("dialog", { name: "Photo Gallery" });
            const closeButton = screen.getByRole("button", { name: "Close gallery" });
            const lastThumb = screen.getByRole("button", { name: "Go to photo 3" });
            expect(document.activeElement).toBe(closeButton);

            // Reverse Tab wraps to last thumbnail.
            pressKey("Tab", { shiftKey: true });
            expect(document.activeElement).toBe(lastThumb);

            // Forward Tab wraps back to close button.
            pressKey("Tab");
            expect(document.activeElement).toBe(closeButton);

            // Advancing photo via Next button keeps focus on Next button rather than resetting.
            const nextButton = screen.getByRole("button", { name: "Next image" });
            nextButton.focus();
            fireEvent.click(nextButton);
            expect(screen.getByText("2 of 3")).toBeInTheDocument();
            expect(document.activeElement).toBe(nextButton);

            // Escape unmounts gallery and restores focus to trigger.
            pressKey("Escape");
            expect(screen.queryByRole("dialog")).toBeNull();
            expect(dialog).not.toBeInTheDocument();
            expect(document.activeElement).toBe(trigger);
        });
    });

    describe("PrintReceptionSignModal", () => {
        it("renders nothing when closed, takes focus on open, traps Tab, closes on Escape, and restores focus", async () => {
            render(<PrintModalHarness />);

            expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();

            const trigger = screen.getByRole("button", { name: "Open print sign" });
            trigger.focus();
            fireEvent.click(trigger);

            const printButton = screen.getByRole("button", { name: "Print" });
            const closeButton = screen.getByRole("button", { name: "Close modal" });
            expect(document.activeElement).toBe(printButton);

            // Reverse wrap from Print to Close modal.
            pressKey("Tab", { shiftKey: true });
            expect(document.activeElement).toBe(closeButton);

            // Forward wrap from Close modal to Print.
            pressKey("Tab");
            expect(document.activeElement).toBe(printButton);

            // Wait for mocked QR generation effect before closing so no act warning leaks.
            await waitFor(() => {
                expect(screen.getByAltText("Wedding Check-in QR Code")).toBeInTheDocument();
            });

            // Escape closes and restores focus to trigger.
            pressKey("Escape");
            expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
            expect(document.activeElement).toBe(trigger);
        });
    });
});
