import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccessRole, AccessSession } from "../../lib/access";
import { EntryGate } from "./EntryGate";

const auth = vi.hoisted(() => ({
    role: null as AccessRole | null,
    signIn: vi.fn(),
}));

vi.mock("./AuthContext", () => ({
    useAuth: () => ({ role: auth.role, signIn: auth.signIn }),
}));

function Where() {
    const location = useLocation();
    return <p data-testid="where">{`${location.pathname}${location.search}${location.hash}`}</p>;
}

function LiveLocation() {
    const location = useLocation();
    return <p data-testid="live">{`${location.pathname}${location.search}${location.hash}`}</p>;
}

function renderAt(url: string, state?: unknown) {
    return render(
        <MemoryRouter initialEntries={[{ pathname: new URL(url, "http://x").pathname, search: new URL(url, "http://x").search, hash: new URL(url, "http://x").hash, state }]}>
            <Routes>
                <Route
                    path="/admin"
                    element={
                        <EntryGate requireAdmin>
                            <Where />
                        </EntryGate>
                    }
                />
                <Route
                    path="/"
                    element={
                        <EntryGate>
                            <Where />
                        </EntryGate>
                    }
                />
            </Routes>
            <LiveLocation />
        </MemoryRouter>,
    );
}

describe("EntryGate", () => {
    beforeEach(() => {
        auth.role = null;
        auth.signIn.mockReset();
    });

    it("keeps the query and hash for an admin who is already signed in", () => {
        auth.role = "admin";
        renderAt("/admin?tab=settings#invite-message-settings");
        expect(screen.getByTestId("where").textContent).toBe("/admin?tab=settings#invite-message-settings");
    });

    it("keeps the query and hash through sign-in on /admin", async () => {
        auth.signIn.mockImplementation(async (): Promise<AccessSession> => {
            auth.role = "admin";
            return { role: "admin", expiresAt: Date.now() + 1000, token: "t", inviteGroupId: null };
        });
        renderAt("/admin?tab=settings#invite-message-settings");
        fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: "demo-pass" } });
        fireEvent.click(screen.getByRole("button", { name: "Enter" }));
        await waitFor(() => expect(auth.signIn).toHaveBeenCalled());
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        expect(screen.getByTestId("live").textContent).toBe("/admin?tab=settings#invite-message-settings");
    });

    it("sends a guest on /admin to /", () => {
        auth.role = "full";
        renderAt("/admin");
        expect(screen.getByTestId("where").textContent).toBe("/");
    });

    it("sends an admin on / to /admin", () => {
        auth.role = "admin";
        renderAt("/");
        expect(screen.getByTestId("where").textContent).toBe("/admin");
    });

    it("announces sign-in errors to screen readers with accessible contrast", async () => {
        auth.signIn.mockRejectedValueOnce(new Error("Invalid invite password."));
        renderAt("/");

        fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: "wrong-pass" } });
        fireEvent.click(screen.getByRole("button", { name: "Enter" }));

        // Flush the rejected sign-in inside act instead of polling with findByRole,
        // whose default 1s window is too tight when the whole suite runs in parallel.
        await waitFor(() => expect(auth.signIn).toHaveBeenCalledTimes(1));
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        const alert = screen.getByRole("alert");
        expect(alert).toHaveTextContent("Invalid invite password.");
        expect(alert.className).toContain("text-rose-text");
    });

    it("explains when a personal invite link did not work", () => {
        renderAt("/", { inviteLink: "invalid" });
        expect(screen.getByRole("alert")).toHaveTextContent("That invite link didn't work.");
        expect(screen.getByPlaceholderText("Password")).toBeVisible();
    });
});
