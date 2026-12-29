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
    session: null as AccessSession | null,
    signIn: vi.fn(),
}));

vi.mock("../components/auth/AuthContext", () => ({
    useAuth: () => ({ role: auth.role, session: auth.session, signIn: auth.signIn }),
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

// The seal wakes once the letter has landed, about a second after the invitation is ready.
const findSeal = () => screen.findByRole("button", { name: "Open your invitation" }, { timeout: 3000 });

const guestSession: AccessSession = { role: "lunch", expiresAt: Date.now() + 1000, token: "t", inviteGroupId: "g-1" };

describe("InviteLinkPage", () => {
    beforeEach(() => {
        auth.role = null;
        auth.session = null;
        siteContent.state = { status: "ready", content: { ceremony: demoContent.ceremony, dinner: null }, retry: vi.fn() };
        auth.signIn.mockReset();
        rsvp.openRsvp.mockReset();
        rsvp.getInviteWithRsvp.mockReset().mockResolvedValue({ inviteGroup, rsvp: null });
    });

    it("signs the guest in from the link and shows their sealed envelope", async () => {
        auth.signIn.mockResolvedValue(guestSession);
        renderAt("/invite#daniel-tan-maple");

        expect(screen.getByRole("status")).toHaveTextContent("Your invitation is on its way");
        expect(await findSeal()).toBeVisible();
        expect(screen.getByText("Daniel Tan")).toBeInTheDocument();
        expect(auth.signIn).toHaveBeenCalledWith("daniel-tan-maple", { via: "link" });
        expect(rsvp.getInviteWithRsvp).toHaveBeenCalledWith("g-1");
    });

    it("shows a general link's guest an envelope with no name, without looking for an invite", async () => {
        auth.signIn.mockResolvedValue({ ...guestSession, inviteGroupId: null, generalInviteId: "link-1" });
        renderAt("/invite#harbourfriends00");

        expect(await findSeal()).toBeVisible();
        expect(screen.queryByText("To")).not.toBeInTheDocument();
        expect(rsvp.getInviteWithRsvp).not.toHaveBeenCalled();
    });

    it("keeps the opening screen until the wedding details have loaded", async () => {
        siteContent.state = { status: "loading", content: null, retry: vi.fn() };
        auth.signIn.mockResolvedValue(guestSession);
        renderAt("/invite#daniel-tan-maple");

        await waitFor(() => expect(rsvp.getInviteWithRsvp).toHaveBeenCalled());
        await act(async () => undefined);
        expect(screen.getByRole("status")).toHaveTextContent("Your invitation is on its way");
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
        fireEvent.click(await findSeal());
        fireEvent.click(screen.getByRole("button", { name: "RSVP" }));

        expect(await screen.findByTestId("landed")).toHaveTextContent(/^\/\|$/);
        expect(rsvp.openRsvp).toHaveBeenCalled();
        vi.unstubAllGlobals();
    });

    it("decodes an encoded password", async () => {
        auth.signIn.mockResolvedValue(guestSession);
        renderAt("/invite#Zo%C3%AB%20Lim");
        await findSeal();
        expect(auth.signIn).toHaveBeenCalledWith("Zoë Lim", { via: "link" });
    });

    it("sends a wrong or outdated link to the password page with a note", async () => {
        auth.signIn.mockRejectedValue(new SignInError("invalid", "Invalid password."));
        renderAt("/invite#old-password");
        expect(await screen.findByTestId("landed")).toHaveTextContent(/^\/\|invalid$/);
    });

    it("asks for the password on a bare /invite, without calling the link broken", () => {
        renderAt("/invite");
        expect(screen.getByText("Enter the password from your invitation to open it.")).toBeVisible();
        expect(screen.getByPlaceholderText("Password")).toBeInTheDocument();
        expect(screen.queryByRole("alert")).toBeNull();
        expect(screen.getByTestId("live")).toHaveTextContent(/^\/invite$/);
        expect(auth.signIn).not.toHaveBeenCalled();
    });

    it("shows a signed-in guest their envelope on a bare /invite", async () => {
        auth.role = "lunch";
        auth.session = guestSession;
        renderAt("/invite");

        expect(await findSeal()).toBeVisible();
        expect(rsvp.getInviteWithRsvp).toHaveBeenCalledWith("g-1");
        expect(auth.signIn).not.toHaveBeenCalled();
    });

    it("opens the site when a signed-in guest's envelope will not load on a bare /invite", async () => {
        auth.role = "lunch";
        auth.session = guestSession;
        rsvp.getInviteWithRsvp.mockRejectedValue(new Error("Unable to load your RSVP right now."));
        renderAt("/invite");
        expect(await screen.findByTestId("landed")).toHaveTextContent(/^\/\|$/);
    });

    it("sends a link whose hash is not a password to the password page with a note", () => {
        renderAt("/invite#%20%20");
        expect(screen.getByTestId("landed")).toHaveTextContent(/^\/\|invalid$/);
        expect(auth.signIn).not.toHaveBeenCalled();
    });

    it("keeps an admin on a bare /invite signed in as admin", async () => {
        auth.role = "admin";
        renderAt("/invite");
        await act(async () => undefined);
        expect(screen.getByTestId("landed")).toHaveTextContent(/^\/admin\|$/);
    });

    it("offers Try again when the site cannot be reached", async () => {
        auth.signIn.mockRejectedValueOnce(new SignInError("unavailable", "We couldn't reach the site."));
        renderAt("/invite#daniel-tan-maple");

        expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't reach the site.");
        auth.signIn.mockResolvedValueOnce(guestSession);
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));

        expect(await findSeal()).toBeVisible();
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
        await findSeal();
        await waitFor(() => expect(auth.signIn).toHaveBeenCalledWith("daniel-tan-maple", { via: "link" }));
    });
});
