import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultInviteMessageTemplates } from "../../../lib/inviteMessage";
import * as repository from "../../../lib/rsvpRepository";
import { AdminInviteMessageSettings } from "./AdminInviteMessageSettings";

vi.mock("../../content/ContentContext", async () => {
    const { demoDinnerEvent } = await import("../../../data/demo");
    const { demoContent } = await import("../../../content/wedding");
    return { useSiteContent: () => ({ content: { ceremony: demoContent.ceremony, dinner: demoDinnerEvent } }) };
});

vi.mock("../../../lib/rsvpRepository", () => ({
    getInviteMessageTemplates: vi.fn(),
    updateInviteMessageTemplates: vi.fn(),
}));

const getTemplates = vi.mocked(repository.getInviteMessageTemplates);
const updateTemplates = vi.mocked(repository.updateInviteMessageTemplates);

const saved = { lunchTemplate: "Lunch for {inviteName}", dinnerTemplate: "Dinner for {inviteName}" };

beforeEach(() => {
    vi.resetAllMocks();
    window.location.hash = "";
});

describe("AdminInviteMessageSettings", () => {
    it("opens on the finished message for an example guest", async () => {
        getTemplates.mockResolvedValue(saved);
        render(<AdminInviteMessageSettings />);

        expect(await screen.findByRole("group", { name: "Lunch-only message preview" })).toHaveTextContent(
            "Lunch for Alex, Sam & family",
        );
        fireEvent.click(screen.getByRole("tab", { name: "Lunch + dinner" }));
        expect(screen.getByRole("group", { name: "Lunch + dinner message preview" })).toHaveTextContent(
            "Dinner for Alex, Sam & family",
        );
    });

    it("blocks Save and Reset after a failed load and never calls update, then recovers on retry", async () => {
        getTemplates.mockRejectedValueOnce(new Error("Network down")).mockResolvedValue(saved);
        render(<AdminInviteMessageSettings />);

        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load your templates.");
        expect(screen.getByRole("button", { name: "Save templates" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Reset to default" })).toBeDisabled();
        expect(updateTemplates).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        await waitFor(() => expect(screen.getByRole("button", { name: "Save templates" })).toBeEnabled());
    });

    it("saves edits made through the editor", async () => {
        getTemplates.mockResolvedValue(saved);
        updateTemplates.mockImplementation(async (value) => value);
        render(<AdminInviteMessageSettings />);
        await screen.findByRole("group", { name: "Lunch-only message preview" });

        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        fireEvent.change(screen.getByLabelText("Lunch-only invite template"), { target: { value: "New {inviteName}" } });
        fireEvent.click(screen.getByRole("button", { name: "Save templates" }));

        await waitFor(() =>
            expect(updateTemplates).toHaveBeenCalledWith({ lunchTemplate: "New {inviteName}", dinnerTemplate: saved.dinnerTemplate }),
        );
        expect(await screen.findByText("Invite message templates saved.")).toBeInTheDocument();
    });

    it("blocks Save for an empty message and announces it", async () => {
        getTemplates.mockResolvedValue(saved);
        render(<AdminInviteMessageSettings />);
        await screen.findByRole("group", { name: "Lunch-only message preview" });

        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        fireEvent.change(screen.getByLabelText("Lunch-only invite template"), { target: { value: "" } });

        expect(screen.getByRole("button", { name: "Save templates" })).toBeDisabled();
        expect(screen.getAllByRole("alert").map((node) => node.textContent).join(" ")).toContain("message is empty");
    });

    it("keeps edits after a failed save and offers Save again", async () => {
        getTemplates.mockResolvedValue(saved);
        updateTemplates.mockRejectedValueOnce(new Error("offline"));
        render(<AdminInviteMessageSettings />);
        await screen.findByRole("group", { name: "Lunch-only message preview" });

        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        fireEvent.change(screen.getByLabelText("Lunch-only invite template"), { target: { value: "Changed" } });
        fireEvent.click(screen.getByRole("button", { name: "Save templates" }));

        expect(await screen.findByText(/Your changes are still here/)).toBeInTheDocument();
        expect(screen.getByLabelText("Lunch-only invite template")).toHaveValue("Changed");
        expect(screen.getByRole("button", { name: "Save again" })).toBeInTheDocument();
    });

    it("keeps unsaved edits when switching tabs, and Reset does not save the other tab's edits", async () => {
        getTemplates.mockResolvedValue(saved);
        updateTemplates.mockImplementation(async (value) => value);
        render(<AdminInviteMessageSettings />);
        await screen.findByRole("group", { name: "Lunch-only message preview" });

        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        fireEvent.change(screen.getByLabelText("Lunch-only invite template"), { target: { value: "Unsaved lunch" } });
        fireEvent.click(screen.getByRole("tab", { name: "Lunch + dinner" }));
        expect(screen.getByLabelText("Lunch + dinner invite template")).toHaveValue(saved.dinnerTemplate);
        fireEvent.click(screen.getByRole("tab", { name: "Lunch-only" }));
        expect(screen.getByLabelText("Lunch-only invite template")).toHaveValue("Unsaved lunch");

        fireEvent.click(screen.getByRole("tab", { name: "Lunch + dinner" }));
        fireEvent.click(screen.getByRole("button", { name: "Reset to default" }));
        fireEvent.click(screen.getByRole("button", { name: "Reset Lunch + dinner" }));

        await waitFor(() =>
            expect(updateTemplates).toHaveBeenCalledWith({
                lunchTemplate: saved.lunchTemplate,
                dinnerTemplate: defaultInviteMessageTemplates.dinnerTemplate,
            }),
        );
        fireEvent.click(screen.getByRole("tab", { name: "Lunch-only" }));
        expect(screen.getByLabelText("Lunch-only invite template")).toHaveValue("Unsaved lunch");
    });

    it("scrolls to the section for a deep link", async () => {
        window.location.hash = "#invite-message-settings";
        const scrollIntoView = vi.fn();
        Element.prototype.scrollIntoView = scrollIntoView;
        getTemplates.mockResolvedValue(saved);
        render(<AdminInviteMessageSettings />);

        await screen.findByRole("group", { name: "Lunch-only message preview" });
        await waitFor(() => expect(scrollIntoView.mock.calls.length).toBeGreaterThanOrEqual(2));
    });
});
