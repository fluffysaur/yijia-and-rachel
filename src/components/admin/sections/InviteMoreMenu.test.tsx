import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { CloudDownload, CloudUpload, Download, RefreshCw } from "lucide-react";
import { InviteMoreMenu, type InviteMenuItem } from "./InviteMoreMenu";

const items: InviteMenuItem[] = [
    { label: "Update Notion", icon: CloudUpload, group: "Notion", chip: { text: "2 to send", tone: "linen" } },
    { label: "Review Notion edits", icon: CloudDownload, group: "Notion", chip: { text: "3", tone: "apricot" } },
    { label: "Refresh", icon: RefreshCw },
    { label: "Export CSV", icon: Download, onSelect: vi.fn() },
];

function open() {
    render(<InviteMoreMenu items={items} label="More" />, { wrapper: MemoryRouter });
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    return screen.getByRole("menu");
}

describe("InviteMoreMenu", () => {
    it("moves between items with the arrow keys, Home and End, skipping the heading and divider", () => {
        const menu = open();
        expect(screen.getByRole("group", { name: "Notion" })).toBeInTheDocument();
        expect(screen.getByRole("separator")).toBeInTheDocument();
        const [update, review, refresh, exportCsv] = screen.getAllByRole("menuitem");
        expect(update).toHaveFocus();

        fireEvent.keyDown(menu, { key: "ArrowDown" });
        expect(review).toHaveFocus();
        fireEvent.keyDown(menu, { key: "ArrowDown" });
        expect(refresh).toHaveFocus();
        fireEvent.keyDown(menu, { key: "End" });
        expect(exportCsv).toHaveFocus();
        fireEvent.keyDown(menu, { key: "ArrowDown" });
        expect(update).toHaveFocus();
        fireEvent.keyDown(menu, { key: "ArrowUp" });
        expect(exportCsv).toHaveFocus();
        fireEvent.keyDown(menu, { key: "Home" });
        expect(update).toHaveFocus();
    });

    it("shows trailing chips in their tone", () => {
        open();
        expect(screen.getByText("2 to send").className).toContain("bg-linen");
        expect(screen.getByText("3").className).toContain("bg-apricot");
    });
});
