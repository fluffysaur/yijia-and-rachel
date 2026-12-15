import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { getTabbableElements } from "../lib/useDialogFocus";
import { Header } from "./Header";
import { RsvpModalProvider } from "./RsvpModal";
import { AuthProvider } from "./auth/AuthContext";

function renderHeader(initialEntry = "/") {
    return render(
        <MemoryRouter initialEntries={[initialEntry]}>
            <AuthProvider>
                <RsvpModalProvider>
                    <Header />
                </RsvpModalProvider>
            </AuthProvider>
        </MemoryRouter>,
    );
}

describe("Header mobile navigation menu", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it("has zero Tab stops when closed and exposes navigation links when opened", () => {
        renderHeader("/");

        const toggleButton = screen.getByRole("button", { name: "Open navigation" });
        expect(toggleButton).toHaveAttribute("aria-expanded", "false");

        const mobileMenu = document.getElementById("mobile-navigation");
        expect(mobileMenu).not.toBeNull();
        expect(mobileMenu).toHaveAttribute("inert");
        expect(mobileMenu).toHaveAttribute("aria-hidden", "true");
        expect(getTabbableElements(mobileMenu!)).toHaveLength(0);

        fireEvent.click(toggleButton);

        expect(toggleButton).toHaveAttribute("aria-expanded", "true");
        expect(mobileMenu).not.toHaveAttribute("inert");
        expect(mobileMenu).toHaveAttribute("aria-hidden", "false");
        expect(getTabbableElements(mobileMenu!).length).toBeGreaterThan(0);

        fireEvent.click(toggleButton);

        expect(toggleButton).toHaveAttribute("aria-expanded", "false");
        expect(mobileMenu).toHaveAttribute("inert");
        expect(mobileMenu).toHaveAttribute("aria-hidden", "true");
        expect(getTabbableElements(mobileMenu!)).toHaveLength(0);
    });
});
