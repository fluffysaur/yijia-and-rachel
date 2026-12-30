import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../../../content/wedding";
import { demoDinnerEvent } from "../../../data/demo";
import { prefersReducedMotion } from "../../../lib/reducedMotion";
import { inviteSettleMs } from "../../invite/InviteOpening";
import type { AdminInviteRow } from "../types";
import { InviteCardPreviewModal, previewLoaderMs } from "./InviteCardPreviewModal";

const siteContentState = vi.hoisted(() => ({
    status: "ready" as "loading" | "error" | "ready",
    content: null as { ceremony: unknown; dinner: unknown } | null,
    meta: {},
    retry: vi.fn(),
}));

vi.mock("../../content/ContentContext", () => ({
    useSiteContent: () => siteContentState,
}));

vi.mock("../../../lib/reducedMotion", () => ({
    prefersReducedMotion: vi.fn(() => false),
}));

const makeRow = (id: string, groupName: string, churchInvited: boolean, dinnerInvited: boolean): AdminInviteRow => ({
    id,
    groupName,
    invitePassword: "rose-garden-demo",
    invitedAt: null,
    rsvp: null,
    guests: [
        {
            id: `${id}-g1`,
            sortOrder: 0,
            name: groupName,
            isPlusOne: false,
            customName: null,
            churchInvited,
            dinnerInvited,
            churchAttending: false,
            dinnerAttending: false,
            dinnerMeal: "Standard (Chinese Banquet)",
            dietaryPreference: "",
            remarks: "",
            churchCheckedIn: false,
            dinnerCheckedIn: false,
        },
    ],
});

const rows: AdminInviteRow[] = [
    makeRow("invite-1", "Daniel Tan", true, true),
    makeRow("invite-2", "Priya Nair", true, false),
    makeRow("invite-3", "No Events Guest", false, false),
];

beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.mocked(prefersReducedMotion).mockReturnValue(false);
    siteContentState.status = "ready";
    siteContentState.content = { ceremony: demoContent.ceremony, dinner: demoDinnerEvent };
    siteContentState.retry = vi.fn();
});

afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
});

function renderPreview(overrides: Partial<React.ComponentProps<typeof InviteCardPreviewModal>> = {}) {
    const props = {
        open: true,
        rows,
        activeRowId: rows[0].id,
        onSelectRowId: vi.fn(),
        onEditInvite: vi.fn(),
        onClose: vi.fn(),
        ...overrides,
    };
    const result = render(<InviteCardPreviewModal {...props} />);
    return { props, ...result };
}

describe("InviteCardPreviewModal", () => {
    it("shows the loader on open, then settles to the sealed envelope and displays the count", () => {
        renderPreview();
        expect(screen.getByRole("dialog", { name: "Daniel Tan" })).toBeInTheDocument();
        expect(screen.getByText("1/3")).toBeInTheDocument();
        expect(screen.getByText("Your invitation is on its way…")).toBeInTheDocument();

        act(() => {
            vi.advanceTimersByTime(previewLoaderMs);
        });

        expect(screen.getByText("Daniel Tan", { selector: ".invite-card-cover p" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Previous invite" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Next invite" })).toBeEnabled();
    });

    it("starts muted by default and toggling sound does not write localStorage", () => {
        renderPreview();
        const soundButton = screen.getByRole("button", { name: "Turn sound on" });
        expect(soundButton).toHaveAttribute("aria-pressed", "true");

        fireEvent.click(soundButton);
        expect(screen.getByRole("button", { name: "Turn sound off" })).toHaveAttribute("aria-pressed", "false");
        expect(localStorage.length).toBe(0);
    });

    it("steps Next and Previous and resets straight to the sealed envelope", () => {
        const { props, rerender } = renderPreview();
        act(() => {
            vi.advanceTimersByTime(previewLoaderMs);
        });

        fireEvent.click(screen.getByRole("button", { name: "Next invite" }));
        expect(props.onSelectRowId).toHaveBeenCalledWith("invite-2");

        rerender(<InviteCardPreviewModal {...props} activeRowId="invite-2" />);
        expect(screen.getByText("2/3")).toBeInTheDocument();
        expect(screen.getByText("Priya Nair", { selector: ".invite-card-cover p" })).toBeInTheDocument();
        expect(screen.queryByText("Your invitation is on its way…")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Previous invite" }));
        expect(props.onSelectRowId).toHaveBeenLastCalledWith("invite-1");
    });

    it("replays the MonogramRing loader when Replay is clicked", () => {
        renderPreview();
        act(() => {
            vi.advanceTimersByTime(previewLoaderMs);
        });
        act(() => {
            vi.advanceTimersByTime(inviteSettleMs);
        });
        expect(screen.queryByText("Your invitation is on its way…")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Replay invite opening" }));
        expect(screen.getByText("Your invitation is on its way…")).toBeInTheDocument();

        act(() => {
            vi.advanceTimersByTime(previewLoaderMs);
        });
        act(() => {
            vi.advanceTimersByTime(inviteSettleMs);
        });
        expect(screen.getByRole("button", { name: "Open your invitation" })).toBeEnabled();
    });

    it("closes on Close button click and Escape", () => {
        const { props } = renderPreview();
        fireEvent.click(screen.getByRole("button", { name: "Close preview" }));
        expect(props.onClose).toHaveBeenCalledTimes(1);

        fireEvent.keyDown(document, { key: "Escape" });
        expect(props.onClose).toHaveBeenCalledTimes(2);
    });

    it("keeps RSVP and View site buttons inert with a preview notice on click", () => {
        vi.mocked(prefersReducedMotion).mockReturnValue(true);
        renderPreview();

        fireEvent.click(screen.getByRole("button", { name: "Open your invitation" }));
        const rsvpBtn = screen.getByRole("button", { name: "RSVP" });
        const viewSiteBtn = screen.getByRole("button", { name: "View site" });
        expect(rsvpBtn).toHaveAttribute("aria-disabled", "true");
        expect(viewSiteBtn).toHaveAttribute("aria-disabled", "true");

        fireEvent.click(rsvpBtn);
        expect(screen.getByText("Preview mode — buttons don't navigate.")).toBeInTheDocument();
    });

    it("renders the empty state with Edit invite action when no events are assigned", () => {
        const { props } = renderPreview({ activeRowId: "invite-3" });
        expect(screen.getByText("No events assigned")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Edit invite" }));
        expect(props.onEditInvite).toHaveBeenCalledWith(rows[2]);
    });

    it("renders the error state with Try again when site content fails to load", () => {
        siteContentState.status = "error";
        siteContentState.content = null;
        renderPreview();

        expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load event details for this preview.");
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(siteContentState.retry).toHaveBeenCalledTimes(1);
    });
});
