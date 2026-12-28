import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { NotFoundPage } from "./NotFoundPage";

// The header needs the app's providers; this page's own content does not.
vi.mock("../components/Layout", () => ({ Layout: ({ children }: { children: ReactNode }) => <>{children}</> }));

describe("NotFoundPage", () => {
    it("shows the chapel card with one heading and a way home", () => {
        const { container } = render(
            <MemoryRouter>
                <NotFoundPage />
            </MemoryRouter>,
        );

        expect(screen.getByRole("heading", { level: 1, name: "Not this door" })).toHaveClass("font-script");
        expect(screen.getByText("404")).toBeInTheDocument();
        expect(screen.getByText("This page does not exist. Return to the wedding site.")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Go home" })).toHaveAttribute("href", "/");
        const art = container.querySelector("img");
        expect(art?.getAttribute("src")).toContain("art-chapel");
        expect(art).toHaveAttribute("alt", "");
    });
});
