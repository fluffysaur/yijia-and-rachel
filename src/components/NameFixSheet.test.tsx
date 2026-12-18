import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NameFixButton, NameFixSheet } from "./NameFixSheet";
import { sheetQuery } from "../lib/useIsSheet";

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

function open(props: Partial<React.ComponentProps<typeof NameFixSheet>> = {}) {
    const onSend = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<NameFixSheet open currentName="Daniel Tan" pendingName={null} onSend={onSend} onClose={onClose} {...props} />);
    return { onSend, onClose };
}

describe("NameFixSheet", () => {
    it("shows the current name large, a prefilled focused field and the reassurance", () => {
        stubViewport(true);
        open();
        const dialog = screen.getByRole("dialog", { name: "Fix a name" });
        expect(dialog).toBeInTheDocument();
        expect(screen.getByText("On our list as")).toBeInTheDocument();
        const heading = screen.getByText("Daniel Tan");
        expect(heading.className).toContain("font-display");
        const field = screen.getByLabelText("How should it read?");
        expect(field).toHaveValue("Daniel Tan");
        expect(field).toHaveFocus();
        expect(screen.getByText("We'll update it on our side. Your RSVP isn't affected.")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
    });

    it("asks for a name when the field is empty and does not send", () => {
        stubViewport(true);
        const { onSend } = open();
        fireEvent.change(screen.getByLabelText("How should it read?"), { target: { value: "   " } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(screen.getByRole("alert")).toHaveTextContent("Type the name as it should read.");
        expect(onSend).not.toHaveBeenCalled();
    });

    it("says so when the name is unchanged", () => {
        stubViewport(true);
        const { onSend } = open();
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(screen.getByRole("alert")).toHaveTextContent("That's how we have it already.");
        fireEvent.change(screen.getByLabelText("How should it read?"), { target: { value: " daniel  TAN" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(screen.getByRole("alert")).toHaveTextContent("That's how we have it already.");
        expect(onSend).not.toHaveBeenCalled();
    });

    it("sends the cleaned name", async () => {
        stubViewport(true);
        const { onSend } = open();
        fireEvent.change(screen.getByLabelText("How should it read?"), { target: { value: "  Daniel   Wei Tan " } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        await waitFor(() => expect(onSend).toHaveBeenCalledWith("Daniel Wei Tan"));
    });

    it("shows a retry when sending fails and succeeds on the second try", async () => {
        stubViewport(true);
        const onSend = vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(undefined);
        open({ onSend });
        fireEvent.change(screen.getByLabelText("How should it read?"), { target: { value: "Daniel Wei Tan" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't send that. Please try again.");
        expect(screen.getByLabelText("How should it read?")).toHaveValue("Daniel Wei Tan");
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        await waitFor(() => expect(onSend).toHaveBeenCalledTimes(2));
    });

    it("starts from the earlier suggestion when reopened", () => {
        stubViewport(true);
        open({ pendingName: "Daniel Wei Tan" });
        expect(screen.getByLabelText("How should it read?")).toHaveValue("Daniel Wei Tan");
    });

    it("cancels without sending", () => {
        stubViewport(true);
        const { onSend, onClose } = open();
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(onClose).toHaveBeenCalled();
        expect(onSend).not.toHaveBeenCalled();
    });
});

describe("NameFixButton", () => {
    it("opens the sheet from a labelled 44px pencil, then closes once sent", async () => {
        stubViewport(true);
        const onSend = vi.fn().mockResolvedValue(undefined);
        render(<NameFixButton guestName="Daniel Tan" pendingName={null} onSend={onSend} />);
        const pencil = screen.getByRole("button", { name: "Fix how Daniel Tan is written" });
        expect(pencil.className).toContain("size-11");
        expect(screen.queryByRole("dialog")).toBeNull();
        fireEvent.click(pencil);
        fireEvent.change(screen.getByLabelText("How should it read?"), { target: { value: "Daniel Wei Tan" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(onSend).toHaveBeenCalledWith("Daniel Wei Tan");
    });
});
