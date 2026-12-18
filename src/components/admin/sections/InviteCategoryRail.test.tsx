import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { InviteCategoryPicker, InviteCategoryRail } from "./InviteCategoryRail";
import type { CategoryStat } from "../../../lib/inviteCategories";

const stats: CategoryStat[] = [
    { category: "Family", label: "Family", count: 4, replied: 2 },
    { category: "Parents' friends from Toa Payoh", label: "Parents' friends from Toa Payoh", count: 3, replied: 0 },
    { category: null, label: "No category", count: 1, replied: 0 },
];

const baseProps = { stats, total: 8, replied: 2, selected: null, onSelect: vi.fn() };

describe("InviteCategoryRail", () => {
    it("lists All invites, each category and No category last, with counts", () => {
        render(<InviteCategoryRail {...baseProps} />);
        const radios = within(screen.getByRole("radiogroup", { name: "Category" })).getAllByRole("radio");
        expect(radios.map((radio) => radio.textContent)).toEqual([
            "All invites8",
            "Family4",
            "Parents' friends from Toa Payoh3",
            "No category1",
        ]);
        expect(radios[0]).toHaveAttribute("aria-checked", "true");
        expect(radios[1]).toHaveAttribute("aria-checked", "false");
    });

    it("selects one category on click and marks the rail entries as drop targets", () => {
        const onSelect = vi.fn();
        render(<InviteCategoryRail {...baseProps} onSelect={onSelect} />);
        fireEvent.click(screen.getByRole("radio", { name: /^Family/ }));
        expect(onSelect).toHaveBeenCalledWith({ category: "Family" });
        expect(screen.getByRole("radio", { name: /^Family/ })).toHaveAttribute("data-rail-category", "Family");
        expect(screen.getByRole("radio", { name: /^No category/ })).toHaveAttribute("data-rail-category", "");
        expect(screen.getByRole("radio", { name: /^All invites/ })).not.toHaveAttribute("data-rail-category");
    });

    it("moves the selection with the arrow keys and keeps one tab stop", () => {
        const onSelect = vi.fn();
        render(<InviteCategoryRail {...baseProps} selected={{ category: "Family" }} onSelect={onSelect} />);
        const family = screen.getByRole("radio", { name: /^Family/ });
        expect(family).toHaveAttribute("tabindex", "0");
        expect(screen.getByRole("radio", { name: /^All invites/ })).toHaveAttribute("tabindex", "-1");
        fireEvent.keyDown(family, { key: "ArrowDown" });
        expect(onSelect).toHaveBeenLastCalledWith({ category: "Parents' friends from Toa Payoh" });
        fireEvent.keyDown(family, { key: "ArrowUp" });
        expect(onSelect).toHaveBeenLastCalledWith(null);
    });

    it("lights the category a dragged invite is over", () => {
        render(<InviteCategoryRail {...baseProps} dropTarget={{ category: "Family" }} />);
        expect(screen.getByRole("radio", { name: /^Family/ }).className).toContain("bg-cream");
        expect(screen.getByRole("radio", { name: /^Family/ }).className).toContain("border-ink");
    });

    it("adds a category by asking for its name and then its first invite", () => {
        const onAddCategory = vi.fn();
        render(<InviteCategoryRail {...baseProps} onAddCategory={onAddCategory} />);
        fireEvent.click(screen.getByRole("button", { name: "+ Add category" }));
        fireEvent.change(screen.getByLabelText("New category name"), { target: { value: "  Work,  friends " } });
        fireEvent.click(screen.getByRole("button", { name: "Next" }));
        expect(onAddCategory).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText("First invite in Work friends"), { target: { value: "Casey Demo" } });
        fireEvent.click(screen.getByRole("button", { name: "Add invite" }));
        expect(onAddCategory).toHaveBeenCalledWith("Work friends", "Casey Demo");
        expect(screen.getByRole("button", { name: "+ Add category" })).toBeInTheDocument();
    });

    it("turns Add category off with a hint while a search or filter is active", () => {
        render(<InviteCategoryRail {...baseProps} onAddCategory={vi.fn()} addDisabledReason="Clear search and filters first." />);
        expect(screen.getByRole("button", { name: "+ Add category" })).toBeDisabled();
        expect(screen.getByText("Clear search and filters first.")).toBeInTheDocument();
    });

    it("hides Add category when invites cannot be added", () => {
        render(<InviteCategoryRail {...baseProps} />);
        expect(screen.queryByRole("button", { name: "+ Add category" })).toBeNull();
    });
});

describe("InviteCategoryPicker", () => {
    it("shows All categories, opens the same list, closes on choose and on Escape", () => {
        const onSelect = vi.fn();
        render(<InviteCategoryPicker {...baseProps} onSelect={onSelect} />);
        const trigger = screen.getByRole("button", { name: "Category: All categories" });
        expect(trigger).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByRole("radiogroup")).toBeNull();

        fireEvent.click(trigger);
        expect(trigger).toHaveAttribute("aria-expanded", "true");
        expect(screen.getAllByRole("radio")).toHaveLength(4);
        fireEvent.click(screen.getByRole("radio", { name: /^Family/ }));
        expect(onSelect).toHaveBeenCalledWith({ category: "Family" });
        expect(screen.queryByRole("radiogroup")).toBeNull();
        expect(trigger).toHaveFocus();

        fireEvent.click(trigger);
        fireEvent.keyDown(screen.getByRole("radiogroup"), { key: "Escape" });
        expect(screen.queryByRole("radiogroup")).toBeNull();
        expect(trigger).toHaveFocus();
    });

    it("names the chosen category on the trigger", () => {
        render(<InviteCategoryPicker {...baseProps} selected={{ category: null }} />);
        expect(screen.getByRole("button", { name: "Category: No category" })).toBeInTheDocument();
    });

    it("opens as a floating overlay with a backdrop that closes on click", () => {
        render(<InviteCategoryPicker {...baseProps} />);
        const trigger = screen.getByRole("button", { name: "Category: All categories" });
        fireEvent.click(trigger);

        const panel = document.getElementById("invite-category-picker");
        expect(panel?.className).toContain("absolute");
        const backdrop = screen.getByTestId("invite-category-picker-backdrop");
        fireEvent.click(backdrop);

        expect(screen.queryByRole("radiogroup")).toBeNull();
        expect(trigger).toHaveFocus();
    });
});
