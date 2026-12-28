import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../content/wedding";
import type { SiteContent } from "../types/wedding";
import { getTabbableElements } from "../lib/useDialogFocus";
import { Header } from "./Header";
import { RsvpModalProvider } from "./RsvpModal";
import { AuthProvider } from "./auth/AuthContext";

type ContentState = {
    status: "loading" | "error" | "ready";
    content: SiteContent | null;
};
const contentState = vi.hoisted(() => ({
    value: null as unknown as ContentState,
}));
vi.mock("./content/ContentContext", () => ({
    useSiteContent: () => contentState.value,
}));

const readyWith = (patch: Partial<SiteContent>): ContentState => ({
    status: "ready",
    content: { ...(demoContent as unknown as SiteContent), ...patch },
});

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

describe("Header admin tabs", () => {
    beforeEach(() => {
        contentState.value = readyWith({});
    });

    it("shows how many requests are waiting on the Links tab", () => {
        const { rerender } = render(
            <MemoryRouter initialEntries={["/admin?tab=links"]}>
                <AuthProvider>
                    <RsvpModalProvider>
                        <Header linksWaiting={2} />
                    </RsvpModalProvider>
                </AuthProvider>
            </MemoryRouter>,
        );
        // Once in the desktop row, once in the phone menu.
        expect(screen.getAllByRole("button", { name: /^Links\s*2\s*waiting for you$/, hidden: true })).toHaveLength(2);

        rerender(
            <MemoryRouter initialEntries={["/admin?tab=links"]}>
                <AuthProvider>
                    <RsvpModalProvider>
                        <Header />
                    </RsvpModalProvider>
                </AuthProvider>
            </MemoryRouter>,
        );
        expect(screen.getAllByRole("button", { name: "Links", hidden: true })).toHaveLength(2);
    });
});

describe("Header mobile navigation menu", () => {
    beforeEach(() => {
        localStorage.clear();
        contentState.value = readyWith({});
    });

    it("has zero Tab stops when closed and exposes navigation links when opened", () => {
        renderHeader("/");

        const toggleButton = screen.getByRole("button", {
            name: "Open navigation",
        });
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
        contentState.value = readyWith({});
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

        const brandLink = screen.getByRole("link", {
            name: "Yi Jia & Rachel Admin",
        });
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

        const brandLink = screen.getByRole("link", {
            name: "Yi Jia & Rachel Admin",
        });
        const name = brandLink.querySelector("[data-brand-name]");
        expect(name).toHaveClass("hidden", "sm:block");
        const mobileLabel = Array.from(brandLink.querySelectorAll("span")).find(
            (span) => span.textContent === "Admin",
        );
        expect(mobileLabel).toHaveClass("sm:hidden");
    });
});

describe("Header FAQ and Q&A links", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    const linkNames = () =>
        screen.getAllByRole("link").map((link) => link.textContent);

    it("shows both links when FAQ and Q&A have items, in the desktop and mobile navs", () => {
        contentState.value = readyWith({});
        renderHeader("/");
        expect(
            screen.getAllByRole("link", { name: "FAQ", hidden: true }),
        ).toHaveLength(2);
        expect(
            screen.getAllByRole("link", { name: "Q&A", hidden: true }),
        ).toHaveLength(2);
    });

    it("hides the FAQ link when FAQ is empty but keeps Q&A", () => {
        contentState.value = readyWith({ faq: [] });
        renderHeader("/");
        expect(
            screen.queryAllByRole("link", { name: "FAQ", hidden: true }),
        ).toHaveLength(0);
        expect(
            screen.getAllByRole("link", { name: "Q&A", hidden: true }),
        ).toHaveLength(2);
    });

    it("hides the Q&A link when Q&A is empty but keeps FAQ", () => {
        contentState.value = readyWith({ qa: [] });
        renderHeader("/");
        expect(
            screen.queryAllByRole("link", { name: "Q&A", hidden: true }),
        ).toHaveLength(0);
        expect(
            screen.getAllByRole("link", { name: "FAQ", hidden: true }),
        ).toHaveLength(2);
    });

    it.each(["loading", "error"] as const)(
        "shows neither link while content is %s",
        (status) => {
            contentState.value = { status, content: null };
            renderHeader("/");
            expect(linkNames()).not.toContain("FAQ");
            expect(linkNames()).not.toContain("Q&A");
            expect(
                screen.getAllByRole("link", { name: "Story", hidden: true })
                    .length,
            ).toBeGreaterThan(0);
        },
    );
});
