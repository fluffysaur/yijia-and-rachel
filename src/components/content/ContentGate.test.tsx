import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContentGate } from "./ContentGate";

const content = vi.hoisted(() => ({ state: { status: "loading", retry: vi.fn() } as { status: string; retry: () => void } }));
vi.mock("./ContentContext", () => ({ useSiteContent: () => content.state }));

afterEach(cleanup);

describe("ContentGate", () => {
    it("shows a neutral busy screen while loading, without the page", () => {
        content.state = { status: "loading", retry: vi.fn() };
        render(<ContentGate><p>Page</p></ContentGate>);
        expect(screen.getByRole("main")).toHaveAttribute("aria-busy", "true");
        expect(screen.queryByText("Page")).toBeNull();
    });

    it("shows a small winged letter beside the status line while loading", () => {
        content.state = { status: "loading", retry: vi.fn() };
        render(<ContentGate><p>Page</p></ContentGate>);
        expect(screen.getByRole("status")).toHaveTextContent("Loading…");
        expect(document.querySelector(".winged-letter")).toHaveAttribute("aria-hidden", "true");
        expect(screen.getByRole("main").closest("[aria-hidden='true']")).toBeNull();
    });

    it("shows an alert and a Try again button on failure", () => {
        const retry = vi.fn();
        content.state = { status: "error", retry };
        render(<ContentGate><p>Page</p></ContentGate>);
        expect(screen.getByRole("alert")).toHaveTextContent("couldn't load the wedding details");
        expect(screen.queryByText("Page")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(retry).toHaveBeenCalledTimes(1);
    });

    it("shows the page once ready", () => {
        content.state = { status: "ready", retry: vi.fn() };
        render(<ContentGate><p>Page</p></ContentGate>);
        expect(screen.getByText("Page")).toBeInTheDocument();
    });
});
