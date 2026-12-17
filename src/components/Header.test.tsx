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

describe("Header brand link", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it("renders the Y&R monogram beside the couple's names on public pages", () => {
        renderHeader("/");

        const brandLink = screen.getByRole("link", { name: "Yi Jia & Rachel" });
        expect(brandLink).toHaveAttribute("href", "/");

        const monogram = brandLink.querySelector("svg[data-monogram]");
        expect(monogram).not.toBeNull();
        expect(monogram).toHaveAttribute("aria-hidden", "true");
    });

    it("renders the Y&R monogram beside the admin title on /admin", () => {
        renderHeader("/admin");

        const brandLink = screen.getByRole("link", { name: "Yi Jia & Rachel Admin" });
        expect(brandLink).toHaveAttribute("href", "/admin");

        const monogram = brandLink.querySelector("svg[data-monogram]");
        expect(monogram).not.toBeNull();
    });

    it("hides the couple's names on phones so the menu button always fits", () => {
        renderHeader("/");

        const brandLink = screen.getByRole("link", { name: "Yi Jia & Rachel" });
        const name = brandLink.querySelector("[data-brand-name]");
        expect(name).toHaveClass("hidden", "truncate", "sm:block");
    });

    it("keeps a short Admin label on phones on /admin", () => {
        renderHeader("/admin");

        const brandLink = screen.getByRole("link", { name: "Yi Jia & Rachel Admin" });
        const name = brandLink.querySelector("[data-brand-name]");
        expect(name).toHaveClass("hidden", "sm:block");
        const mobileLabel = Array.from(brandLink.querySelectorAll("span")).find((span) => span.textContent === "Admin");
        expect(mobileLabel).toHaveClass("sm:hidden");
    });

    it("hides the header RSVP button on phones without conflicting inline-flex", () => {
        renderHeader("/");

        const headerRsvpButton = screen
            .getAllByRole("button", { name: "RSVP" })
            .find((button) => !button.closest("#mobile-navigation"));
        expect(headerRsvpButton).toBeDefined();
        expect(headerRsvpButton).toHaveClass("hidden", "sm:inline-flex");
        expect(headerRsvpButton).not.toHaveClass("inline-flex");
    });
});
