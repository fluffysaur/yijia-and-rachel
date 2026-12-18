import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { Mail } from "lucide-react";
import { MemoryRouter } from "react-router";
import { DropdownSurface } from "./DropdownSurface";
import { EventCard } from "./EventCard";
import { InviteMoreMenu } from "./admin/sections/InviteMoreMenu";
import { InviteCategoryPicker } from "./admin/sections/InviteCategoryRail";
import { sheetQuery } from "../lib/useIsSheet";
import { demoContent } from "../content/wedding";

function stubViewport(sheet: boolean) {
    window.matchMedia = ((query: string) => ({
        matches: sheet && query === sheetQuery,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
    Reflect.deleteProperty(window, "matchMedia");
    document.body.style.overflow = "";
});

function Harness() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)}>
                Open
            </button>
            <DropdownSurface
                open={open}
                onClose={() => setOpen(false)}
                title="Pick one"
                popoverClassName="popover-class"
            >
                <button type="button">First</button>
                <button type="button">Second</button>
            </DropdownSurface>
        </>
    );
}

describe("DropdownSurface on mobile", () => {
    it("renders a bottom sheet dialog in a portal with a title and close button", () => {
        stubViewport(true);
        const { container } = render(<Harness />);
        fireEvent.click(screen.getByRole("button", { name: "Open" }));

        const dialog = screen.getByRole("dialog", { name: "Pick one" });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(container.contains(dialog)).toBe(false);
        expect(dialog.className).toContain("max-h-[75dvh]");
        expect(dialog.className).toContain("rounded-none");
        expect(within(dialog).getByRole("heading", { name: "Pick one" })).toHaveClass("text-2xl");
        expect(within(dialog).getByRole("button", { name: "Close Pick one" })).toHaveClass("size-11");
    });

    it("locks page scroll while open and restores it after", () => {
        stubViewport(true);
        document.body.style.overflow = "auto";
        render(<Harness />);
        fireEvent.click(screen.getByRole("button", { name: "Open" }));
        expect(document.body.style.overflow).toBe("hidden");
        fireEvent.click(screen.getByRole("button", { name: "Close Pick one" }));
        expect(document.body.style.overflow).toBe("auto");
    });

    it("dismisses on the backdrop, the close button and Escape, then restores focus", () => {
        stubViewport(true);
        render(<Harness />);
        const trigger = screen.getByRole("button", { name: "Open" });

        trigger.focus();
        fireEvent.click(trigger);
        expect(screen.getByRole("button", { name: "Close Pick one" })).toHaveFocus();
        fireEvent.click(screen.getByTestId("dropdown-sheet-backdrop"));
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(trigger).toHaveFocus();

        fireEvent.click(trigger);
        fireEvent.click(screen.getByRole("button", { name: "Close Pick one" }));
        expect(screen.queryByRole("dialog")).toBeNull();

        trigger.focus();
        fireEvent.click(trigger);
        fireEvent.keyDown(document, { key: "Escape" });
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(trigger).toHaveFocus();
    });

    it("traps Tab inside the sheet", () => {
        stubViewport(true);
        render(<Harness />);
        fireEvent.click(screen.getByRole("button", { name: "Open" }));
        screen.getByRole("button", { name: "Second" }).focus();
        fireEvent.keyDown(document, { key: "Tab" });
        expect(screen.getByRole("button", { name: "Close Pick one" })).toHaveFocus();
    });

    it("respects reduced motion with motion-reduce classes", () => {
        stubViewport(true);
        render(<Harness />);
        fireEvent.click(screen.getByRole("button", { name: "Open" }));
        expect(screen.getByRole("dialog").className).toContain("motion-reduce:transition-none");
        expect(screen.getByTestId("dropdown-sheet-backdrop").className).toContain("motion-reduce:transition-none");
    });
});

describe("DropdownSurface from sm up", () => {
    it("renders the anchored popover inline, with no dialog and no scroll lock", () => {
        stubViewport(false);
        const { container } = render(<Harness />);
        fireEvent.click(screen.getByRole("button", { name: "Open" }));

        expect(screen.queryByRole("dialog")).toBeNull();
        expect(container.querySelector(".popover-class")).not.toBeNull();
        expect(document.body.style.overflow).toBe("");
    });
});

describe("adopters on mobile", () => {
    it("opens Add to calendar as a sheet and closes it after choosing a row", () => {
        stubViewport(true);
        render(<EventCard event={demoContent.ceremony} />);
        const trigger = screen.getByRole("button", { name: /add to calendar/i });
        fireEvent.click(trigger);

        const dialog = screen.getByRole("dialog", { name: "Add to calendar" });
        expect(within(dialog).getByRole("link", { name: "Google Calendar" })).toBeInTheDocument();
        fireEvent.blur(trigger, { relatedTarget: within(dialog).getByRole("link", { name: "Google Calendar" }) });
        expect(screen.getByRole("dialog")).toBeInTheDocument();

        fireEvent.click(within(dialog).getByRole("link", { name: "Google Calendar" }));
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("opens the more menu as a sheet and runs the chosen action", () => {
        stubViewport(true);
        const onSelect = vi.fn();
        render(
            <MemoryRouter>
                <InviteMoreMenu items={[{ label: "Send reminder", icon: Mail, onSelect }]} />
            </MemoryRouter>,
        );
        fireEvent.click(screen.getByRole("button", { name: "More actions" }));
        const dialog = screen.getByRole("dialog", { name: "More actions" });
        fireEvent.mouseDown(within(dialog).getByRole("menuitem", { name: "Send reminder" }));
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole("menuitem", { name: "Send reminder" }));
        expect(onSelect).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("opens the category picker as a sheet, selects, and closes", () => {
        stubViewport(true);
        const onSelect = vi.fn();
        render(
            <InviteCategoryPicker
                stats={[{ category: "Family", label: "Family", count: 2, replied: 1 }]}
                total={2}
                replied={1}
                selected={null}
                onSelect={onSelect}
            />,
        );
        fireEvent.click(screen.getByRole("button", { name: /^Category:/ }));
        const dialog = screen.getByRole("dialog", { name: "Category" });
        expect(screen.queryByTestId("invite-category-picker-backdrop")).toBeNull();
        expect(within(dialog).getByRole("radio", { name: /^All invites/ })).toHaveClass("bg-cream");
        fireEvent.click(within(dialog).getByRole("radio", { name: /^Family/ }));
        expect(onSelect).toHaveBeenCalledWith({ category: "Family" });
        expect(screen.queryByRole("dialog")).toBeNull();
    });
});
