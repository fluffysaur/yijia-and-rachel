import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../content/wedding";
import type { AccessRole, AccessSession } from "../lib/access";
import { SignInError } from "../lib/signInError";
import type { InviteGroup } from "../types/rsvp";
import { InviteLinkPage } from "./InviteLinkPage";

const auth = vi.hoisted(() => ({
    role: null as AccessRole | null,
    signIn: vi.fn(),
}));

vi.mock("../components/auth/AuthContext", () => ({
    useAuth: () => ({ role: auth.role, signIn: auth.signIn }),
}));

const siteContent = vi.hoisted(() => ({
    state: { status: "loading", content: null, retry: vi.fn() } as {
        status: "loading" | "error" | "ready";
        content: { ceremony: unknown; dinner: unknown } | null;
        retry: () => void;
    },
}));

vi.mock("../components/content/ContentContext", () => ({
    useSiteContent: () => siteContent.state,
}));

const rsvp = vi.hoisted(() => ({ openRsvp: vi.fn(), getInviteWithRsvp: vi.fn() }));

vi.mock("../components/RsvpModalContext", () => ({
    useRsvpModal: () => ({ openRsvp: rsvp.openRsvp, closeRsvp: vi.fn() }),
}));

vi.mock("../lib/rsvpRepository", () => ({
    getInviteWithRsvp: rsvp.getInviteWithRsvp,
}));

const inviteGroup = {
    id: "g-1",
    groupName: "Daniel Tan",
    guests: [{ id: "a", name: "Daniel Tan", isPlusOne: false, customName: null }],
} as unknown as InviteGroup;

function Landed() {
    const location = useLocation();
    const state = location.state as { inviteLink?: string } | null;
    return <p data-testid="landed">{`${location.pathname}${location.hash}|${state?.inviteLink ?? ""}`}</p>;
}

function LiveLocation() {
    const location = useLocation();
    return <p data-testid="live">{`${location.pathname}${location.hash}`}</p>;
}

function renderAt(url: string) {
    return render(
        <MemoryRouter initialEntries={[url]}>
            <Routes>
                <Route path="/invite" element={<InviteLinkPage />} />
                <Route path="/" element={<Landed />} />
                <Route path="/admin" element={<Landed />} />
            </Routes>
            <LiveLocation />
        </MemoryRouter>,
    );
}

const guestSession: AccessSession = { role: "lunch", expiresAt: Date.now() + 1000, token: "t", inviteGroupId: "g-1" };

describe("InviteLinkPage", () => {
    beforeEach(() => {
        auth.role = null;
        siteContent.state = { status: "ready", content: { ceremony: demoContent.ceremony, dinner: null }, retry: vi.fn() };
        auth.signIn.mockReset();
        rsvp.openRsvp.mockReset();
        rsvp.getInviteWithRsvp.mockReset().mockResolvedValue({ inviteGroup, rsvp: null });
    });

    it("signs the guest in from the link and shows their sealed envelope", async () => {
        auth.signIn.mockResolvedValue(guestSession);
        renderAt("/invite#daniel-tan-maple");

        expect(screen.getByRole("status")).toHaveTextContent("Opening your invitation");
        expect(await screen.findByRole("button", { name: "Open your invitation" })).toBeVisible();
        expect(screen.getByText("Daniel Tan")).toBeInTheDocument();
        expect(auth.signIn).toHaveBeenCalledWith("daniel-tan-maple", { via: "link" });
        expect(rsvp.getInviteWithRsvp).toHaveBeenCalledWith("g-1");
    });

    it("keeps the opening screen until the wedding details have loaded", async () => {
        siteContent.state = { status: "loading", content: null, retry: vi.fn() };
        auth.signIn.mockResolvedValue(guestSession);
        renderAt("/invite#daniel-tan-maple");

        await waitFor(() => expect(rsvp.getInviteWithRsvp).toHaveBeenCalled());
        await act(async () => undefined);
        expect(screen.getByRole("status")).toHaveTextContent("Opening your invitation");
        expect(screen.queryByRole("button", { name: "Open your invitation" })).toBeNull();
    });

    it("offers Try again when the wedding details will not load", async () => {
        siteContent.state = { status: "error", content: null, retry: vi.fn() };
        auth.signIn.mockResolvedValue(guestSession);
        renderAt("/invite#daniel-tan-maple");

        expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't load your invitation details/);
        expect(screen.queryByRole("button", { name: "Enter your password instead" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(siteContent.state.retry).toHaveBeenCalledTimes(1);
        expect(auth.signIn).toHaveBeenCalledTimes(1);
    });

    it("opens the site when the envelope's details will not load", async () => {
        auth.signIn.mockResolvedValue(guestSession);
        rsvp.getInviteWithRsvp.mockRejectedValue(new Error("Unable to load your RSVP right now."));
        renderAt("/invite#daniel-tan-maple");
        expect(await screen.findByTestId("landed")).toHaveTextContent(/^\/\|$/);
    });

    it("goes to the home page with the RSVP open from the card", async () => {
        vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: true }));
        vi.stubGlobal("scrollTo", vi.fn());
        auth.signIn.mockResolvedValue(guestSession);
        renderAt("/invite#daniel-tan-maple");
        fireEvent.click(await screen.findByRole("button", { name: "Open your invitation" }));
        fireEvent.click(screen.getByRole("button", { name: "RSVP" }));

        expect(await screen.findByTestId("landed")).toHaveTextContent(/^\/\|$/);
        expect(rsvp.openRsvp).toHaveBeenCalled();
        vi.unstubAllGlobals();
    });

    it("decodes an encoded password", async () => {
        auth.signIn.mockResolvedValue(guestSession);
        renderAt("/invite#Zo%C3%AB%20Lim");
        await screen.findByRole("button", { name: "Open your invitation" });
        expect(auth.signIn).toHaveBeenCalledWith("Zoë Lim", { via: "link" });
    });

    it("sends a wrong or outdated link to the password page with a note", async () => {
        auth.signIn.mockRejectedValue(new SignInError("invalid", "Invalid password."));
        renderAt("/invite#old-password");
        expect(await screen.findByTestId("landed")).toHaveTextContent(/^\/\|invalid$/);
    });

    it("sends a link with no password to the password page with a note", () => {
        renderAt("/invite");
        expect(screen.getByTestId("landed")).toHaveTextContent(/^\/\|invalid$/);
        expect(auth.signIn).not.toHaveBeenCalled();
    });

    it("offers Try again when the site cannot be reached", async () => {
        auth.signIn.mockRejectedValueOnce(new SignInError("unavailable", "We couldn't reach the site."));
        renderAt("/invite#daniel-tan-maple");

        expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't reach the site.");
        auth.signIn.mockResolvedValueOnce(guestSession);
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));

        expect(await screen.findByRole("button", { name: "Open your invitation" })).toBeVisible();
        expect(auth.signIn).toHaveBeenCalledTimes(2);
    });

    it("offers the password page when the site cannot be reached", async () => {
        auth.signIn.mockRejectedValueOnce(new SignInError("unavailable", "We couldn't reach the site."));
        renderAt("/invite#daniel-tan-maple");

        fireEvent.click(await screen.findByRole("button", { name: "Enter your password instead" }));
        expect(await screen.findByTestId("landed")).toHaveTextContent(/^\/\|$/);
    });

    it("keeps an admin signed in as admin", async () => {
        auth.role = "admin";
        renderAt("/invite#daniel-tan-maple");
        await act(async () => undefined);
        expect(screen.getByTestId("landed")).toHaveTextContent(/^\/admin\|$/);
        expect(auth.signIn).not.toHaveBeenCalled();
    });

    it("replaces an older guest sign-in with the link's guest", async () => {
        auth.role = "full";
        auth.signIn.mockResolvedValue(guestSession);
        renderAt("/invite#daniel-tan-maple");
        await screen.findByRole("button", { name: "Open your invitation" });
        await waitFor(() => expect(auth.signIn).toHaveBeenCalledWith("daniel-tan-maple", { via: "link" }));
    });
});
