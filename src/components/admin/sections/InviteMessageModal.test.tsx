import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../../../content/wedding";
import { demoDinnerEvent } from "../../../data/demo";
import { defaultInviteMessageTemplates } from "../../../lib/inviteMessage";
import type { AdminInviteRow } from "../types";
import { InviteMessageModal } from "./InviteMessageModal";

const siteContent = vi.hoisted(() => ({ content: null as { ceremony: unknown; dinner: unknown } | null }));
vi.mock("../../content/ContentContext", () => ({ useSiteContent: () => siteContent }));

const deadline = "2027-04-30T16:30:00Z";

const row: AdminInviteRow = {
    id: "invite-1",
    groupName: "Alex",
    invitePassword: "rose-gold-1234",
    invitedAt: null,
    rsvp: null,
    guests: [
        {
            id: "g1",
            sortOrder: 0,
            name: "Alex",
            isPlusOne: false,
            customName: null,
            churchInvited: true,
            dinnerInvited: false,
            churchAttending: false,
            dinnerAttending: false,
            dinnerMeal: "Standard (Chinese Banquet)",
            dietaryPreference: "",
            remarks: "",
            churchCheckedIn: false,
            dinnerCheckedIn: false,
        },
    ],
};

let writeText: ReturnType<typeof vi.fn>;
let openSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
    siteContent.content = { ceremony: demoContent.ceremony, dinner: demoDinnerEvent };
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    openSpy = vi.fn();
    vi.stubGlobal("open", openSpy);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

function renderModal(overrides: Partial<React.ComponentProps<typeof InviteMessageModal>> = {}) {
    const props = {
        open: true,
        row,
        templates: defaultInviteMessageTemplates,
        rsvpDeadline: deadline,
        onClose: vi.fn(),
        onMarkInvited: vi.fn().mockResolvedValue(undefined),
        onClearInvited: vi.fn().mockResolvedValue(undefined),
        onRetryLoad: vi.fn(),
        ...overrides,
    };
    render(
        <MemoryRouter>
            <InviteMessageModal {...props} />
        </MemoryRouter>,
    );
    return props;
}

describe("InviteMessageModal", () => {
    it("takes the event details from the site content and blocks Send without them", () => {
        const dinnerRow = { ...row, guests: [{ ...row.guests[0], dinnerInvited: true }] };
        renderModal({ row: dinnerRow });
        expect(screen.getByRole("group", { name: "Invite message preview" })).toHaveTextContent(demoDinnerEvent.venueName);
        cleanup();

        siteContent.content = { ceremony: demoContent.ceremony, dinner: null };
        renderModal({ row: dinnerRow });
        expect(screen.getByText(/dinner details have not loaded/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /^Send/ })).toBeDisabled();
        cleanup();

        siteContent.content = null;
        renderModal();
        expect(screen.getByText(/wedding details have not loaded/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /^Send/ })).toBeDisabled();
    });

    it("shows the finished message with Send, Edit and the templates link", () => {
        renderModal();

        const preview = screen.getByRole("group", { name: "Invite message preview" });
        expect(preview).toHaveTextContent("Dear Alex,");
        expect(preview).toHaveTextContent("1 May 2027");
        expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
        expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Edit templates" })).toHaveAttribute(
            "href",
            "/admin?tab=settings#invite-message-settings",
        );
    });

    it("copies inside the tap, never marks invited by itself, and marks only after confirming", async () => {
        const props = renderModal();

        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        fireEvent.click(screen.getByRole("button", { name: "Send WhatsApp" }));
        // Synchronous check: the copy started in the same tick as the tap.
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(writeText.mock.calls[0][0]).toContain("Dear Alex,");

        expect(await screen.findByText("Did you send it?")).toBeInTheDocument();
        expect(props.onMarkInvited).not.toHaveBeenCalled();
        // The password must never end up in a link.
        expect(openSpy).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Yes, mark invited" }));
        await waitFor(() => expect(props.onMarkInvited).toHaveBeenCalledWith(row));
        expect(await screen.findByText("Marked as invited.")).toBeInTheDocument();
    });

    it("sends Telegram formatting to the clipboard", async () => {
        renderModal({ templates: { ...defaultInviteMessageTemplates, lunchTemplate: "Hi *{inviteName}*" } });

        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        fireEvent.click(screen.getByRole("button", { name: "Send Telegram" }));

        expect(writeText).toHaveBeenCalledWith("Hi **Alex**");
        await screen.findByText("Did you send it?");
    });

    it("leaves the guest unmarked on Try again", async () => {
        const props = renderModal();
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        fireEvent.click(screen.getByRole("button", { name: "Send WhatsApp" }));
        await screen.findByText("Did you send it?");

        fireEvent.click(screen.getByRole("button", { name: "Try again" }));

        expect(screen.getByRole("button", { name: "Send Telegram" })).toBeInTheDocument();
        expect(props.onMarkInvited).not.toHaveBeenCalled();
    });

    it("offers Show text when copying fails and does not move on", async () => {
        writeText.mockRejectedValue(new Error("denied"));
        renderModal({ templates: { ...defaultInviteMessageTemplates, lunchTemplate: "Hi *{inviteName}*" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        fireEvent.click(screen.getByRole("button", { name: "Send Telegram" }));

        expect(await screen.findByText(/Couldn't copy the message/)).toBeInTheDocument();
        expect(screen.queryByText("Did you send it?")).not.toBeInTheDocument();
        expect(openSpy).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Show text" }));
        expect((screen.getByLabelText("Message text to copy") as HTMLTextAreaElement).value).toBe("Hi **Alex**");
        expect(screen.getByRole("button", { name: "Send again" })).toBeEnabled();
    });

    it("keeps the message and offers Save again / Send again when saving fails", async () => {
        const onMarkInvited = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
        renderModal({ onMarkInvited });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        fireEvent.click(screen.getByRole("button", { name: "Send WhatsApp" }));
        await screen.findByText("Did you send it?");
        fireEvent.click(screen.getByRole("button", { name: "Yes, mark invited" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't mark this group as invited");
        expect(screen.getByRole("group", { name: "Invite message preview" })).toHaveTextContent("Dear Alex,");
        expect(screen.getByRole("button", { name: "Send again" })).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Save again" }));
        await waitFor(() => expect(onMarkInvited).toHaveBeenCalledTimes(2));
        expect(await screen.findByText("Marked as invited.")).toBeInTheDocument();
    });

    it("keeps the original invited date when re-sending to an invited guest", async () => {
        const invited = { ...row, invitedAt: "2026-12-01T03:00:00.000Z" };
        const props = renderModal({ row: invited });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        fireEvent.click(screen.getByRole("button", { name: "Send WhatsApp" }));
        await screen.findByText("Did you send it?");

        fireEvent.click(screen.getByRole("button", { name: "Yes, mark invited" }));

        expect(await screen.findByText(/first invited date is kept/)).toBeInTheDocument();
        expect(props.onMarkInvited).not.toHaveBeenCalled();
    });

    it("clears invited from a small action with an accessible name", async () => {
        const invited = { ...row, invitedAt: "2026-12-01T03:00:00.000Z" };
        const props = renderModal({ row: invited });

        fireEvent.click(screen.getByRole("button", { name: "Clear invited" }));

        await waitFor(() => expect(props.onClearInvited).toHaveBeenCalledWith(invited));
    });

    it("blocks Send beside its fix when the deadline or password is missing", () => {
        const onClose = vi.fn();
        renderModal({ rsvpDeadline: null, row: { ...row, invitePassword: "" }, onClose });

        expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
        expect(screen.getByText("Set the RSVP deadline in Settings before sending.")).toBeInTheDocument();
        expect(screen.getByText(/no password yet/)).toBeInTheDocument();
        const link = screen.getByRole("link", { name: "Set deadline" });
        expect(link).toHaveAttribute("href", "/admin?tab=settings#rsvp-settings");
        fireEvent.click(link);
        expect(onClose).toHaveBeenCalled();
    });

    it("shows a load error with a retry instead of loading forever", () => {
        const props = renderModal({ templates: null, rsvpDeadline: null, loadError: "Network down" });

        expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load the message.");
        expect(screen.getByRole("alert")).toHaveTextContent("Network down");
        expect(screen.queryByText("Loading invite message...")).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(props.onRetryLoad).toHaveBeenCalled();
    });

    it("shows loading while templates load", () => {
        renderModal({ templates: null, rsvpDeadline: null });

        expect(screen.getByRole("status")).toHaveTextContent("Loading invite message...");
    });

    it("edits the wording for this guest only, keeping placeholders", async () => {
        const props = renderModal();
        fireEvent.click(screen.getByRole("button", { name: "Edit" }));

        const textarea = screen.getByLabelText("Message for this guest");
        fireEvent.change(textarea, { target: { value: "Hey {inviteName}, see you soon" } });
        fireEvent.click(screen.getByRole("button", { name: "Preview" }));

        expect(screen.getByRole("group", { name: "Invite message preview" })).toHaveTextContent("Hey Alex, see you soon");
        expect(screen.getByText(/Edited for this guest only/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        fireEvent.click(screen.getByRole("button", { name: "Send WhatsApp" }));
        await act(async () => {});
        expect(writeText).toHaveBeenCalledWith("Hey Alex, see you soon");
        expect(props.onMarkInvited).not.toHaveBeenCalled();
    });

    it("blocks an empty edited message", () => {
        renderModal();
        fireEvent.click(screen.getByRole("button", { name: "Edit" }));

        fireEvent.change(screen.getByLabelText("Message for this guest"), { target: { value: " " } });

        expect(screen.getByRole("button", { name: "Preview" })).toBeDisabled();
        expect(screen.getByRole("alert")).toHaveTextContent("The message is empty.");
    });

    it("opens the invite card preview from the modal link and closes the modal", () => {
        const onPreviewInvite = vi.fn();
        const props = renderModal({ onPreviewInvite });

        fireEvent.click(screen.getByRole("button", { name: "Preview card" }));
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(onPreviewInvite).toHaveBeenCalledWith(row);
    });
});
