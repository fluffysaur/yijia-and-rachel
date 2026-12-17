import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { InviteMoveNotice } from "./InviteMoveNotice";
import { AdminSummaryLine } from "./AdminSummaryLine";

describe("InviteMoveNotice", () => {
    it("offers Undo after a move", () => {
        const onUndo = vi.fn();
        render(<InviteMoveNotice notice={{ kind: "moved", message: "Moved Alice to Family", onUndo }} onDismiss={vi.fn()} />);
        expect(screen.getByRole("status")).toHaveTextContent("Moved Alice to Family");
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        expect(onUndo).toHaveBeenCalledTimes(1);
    });

    it("announces a failed move with Try again, and can be dismissed", () => {
        const onRetry = vi.fn();
        const onDismiss = vi.fn();
        render(<InviteMoveNotice notice={{ kind: "failed", message: "Could not move Alice.", onRetry }} onDismiss={onDismiss} />);
        expect(screen.getByRole("alert")).toHaveTextContent("Could not move Alice.");
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(onRetry).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });
});

describe("AdminSummaryLine", () => {
    it("reads as one line and toggles the full cards", () => {
        const onToggle = vi.fn();
        render(
            <AdminSummaryLine
                line={{ replied: 11, total: 18, church: 20, dinner: 17, notInvited: 4 }}
                open={false}
                onToggle={onToggle}
                controlsId="summary"
            />,
        );
        const line = screen.getByRole("button", { name: /11 of 18 invites replied/ });
        expect(line).toHaveTextContent("20 coming to church");
        expect(line).toHaveTextContent("17 coming to dinner");
        expect(line).toHaveTextContent("4 not invited yet");
        expect(line).toHaveAttribute("aria-expanded", "false");
        fireEvent.click(line);
        expect(onToggle).toHaveBeenCalledTimes(1);
    });
});
