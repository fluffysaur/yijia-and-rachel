import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultInviteMessageTemplates } from "../../../lib/inviteMessage";
import * as repository from "../../../lib/rsvpRepository";
import type { AdminInviteRow } from "../types";
import { SendInvitesMode } from "./SendInvitesMode";

vi.mock("../../content/ContentContext", async () => {
    const { demoDinnerEvent } = await import("../../../data/demo");
    const { demoContent } = await import("../../../content/wedding");
    return { useSiteContent: () => ({ content: { ceremony: demoContent.ceremony, dinner: demoDinnerEvent } }) };
});

vi.mock("../../../lib/rsvpRepository", () => ({
    getInviteMessageTemplates: vi.fn(),
    getRsvpSettings: vi.fn(),
}));

const row = (id: string, name: string, password: string | null, sortOrder: number): AdminInviteRow => ({
    id,
    groupName: name,
    invitePassword: password,
    category: "Friends",
    sortOrder,
    rsvp: null,
    guests: [
        {
            id: `${id}-guest`,
            sortOrder: 0,
            name,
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
            tableName: null,
        },
    ],
});

const rows = [row("a", "Ada Demo", null, 0), row("b", "Bo Sample", "bo-sample-maple", 1)];

function show(onEditInvite = vi.fn()) {
    render(
        <MemoryRouter>
            <SendInvitesMode
                rows={rows}
                category={null}
                onClose={vi.fn()}
                onMarkInvited={vi.fn().mockResolvedValue(undefined)}
                onClearInvited={vi.fn().mockResolvedValue(undefined)}
                onEditMessage={vi.fn()}
                onEditInvite={onEditInvite}
            />
        </MemoryRouter>,
    );
    return onEditInvite;
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(repository.getInviteMessageTemplates).mockResolvedValue(defaultInviteMessageTemplates);
    vi.mocked(repository.getRsvpSettings).mockResolvedValue({ rsvpDeadline: "2027-04-30T16:30:00.000Z" });
});

describe("SendInvitesMode", () => {
    it("shows No password yet, disables the app buttons and Sent, and leaves Skip", async () => {
        const onEditInvite = show();

        expect(await screen.findByText("No password yet")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Sent" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "WhatsApp" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Skip" })).toBeEnabled();
        fireEvent.click(screen.getByRole("button", { name: "Edit invite" }));
        expect(onEditInvite).toHaveBeenCalledWith(rows[0]);

        fireEvent.click(screen.getByRole("button", { name: "Skip" }));
        expect(await screen.findByRole("link", { name: "WhatsApp" })).toHaveAttribute(
            "href",
            expect.stringContaining("https://wa.me/?text="),
        );
        expect(screen.getByRole("button", { name: "Sent" })).toBeEnabled();
    });

    it("blocks the walk with a banner and a fix link when the RSVP deadline is missing", async () => {
        vi.mocked(repository.getRsvpSettings).mockResolvedValue({ rsvpDeadline: null });
        show();

        const banner = await screen.findByRole("alert");
        expect(within(banner).getByText("Set the RSVP deadline in Settings before sending.")).toBeInTheDocument();
        expect(within(banner).getByRole("link", { name: "Set deadline" })).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByRole("button", { name: "Sent" })).not.toBeInTheDocument());
    });
});
