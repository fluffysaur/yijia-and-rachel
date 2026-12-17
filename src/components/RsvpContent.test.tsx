import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveAccessSession } from "../lib/access";
import * as rsvpRepository from "../lib/rsvpRepository";
import { createDemoSessionForPassword, updateRsvpSettings } from "../lib/rsvpRepository";
import { seedDemoInvite } from "../lib/testing/seedDemoInvite";
import { AuthProvider } from "./auth/AuthContext";
import { ContentProvider } from "./content/ContentContext";
import { RsvpContent } from "./RsvpContent";

function renderRsvpContent() {
    return render(
        <MemoryRouter>
            <AuthProvider>
                <ContentProvider>
                    <RsvpContent />
                </ContentProvider>
            </AuthProvider>
        </MemoryRouter>,
    );
}

describe("RsvpContent", () => {
    beforeEach(async () => {
        localStorage.clear();
        await updateRsvpSettings({ rsvpDeadline: null });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("shows non-error feedback for declined RSVPs, replaces 0 attending, rewords deadline copy, and clears feedback on edit", async () => {
        await seedDemoInvite({
            groupName: "Alexandrina Montgomery-Featherstone",
            invitePassword: "alex-decline-pass",
            guests: [
                {
                    name: "Alexandrina Montgomery-Featherstone",
                    churchInvited: true,
                    dinnerInvited: true,
                },
            ],
        });
        const session = createDemoSessionForPassword("alex-decline-pass");
        if (!session) throw new Error("Expected demo session");
        saveAccessSession(session);

        renderRsvpContent();

        await waitFor(() => {
            expect(screen.getByLabelText("Responder name")).toBeInTheDocument();
        });

        fireEvent.change(screen.getByLabelText("Responder name"), {
            target: { value: "Alexandrina Montgomery-Featherstone" },
        });
        const responseGroup = screen.getByRole("group", {
            name: "Response for Alexandrina Montgomery-Featherstone",
        });
        fireEvent.click(within(responseGroup).getByRole("button", { name: "Decline" }));
        fireEvent.click(screen.getByRole("button", { name: "Submit RSVP" }));

        await waitFor(() => {
            expect(screen.getByRole("status")).toHaveTextContent(
                "Thank you for letting us know you're unable to attend.",
            );
        });

        const statusBanner = screen.getByRole("status");
        expect(statusBanner).toHaveAttribute("aria-live", "polite");
        expect(statusBanner.className).not.toContain("text-rose");
        expect(statusBanner.className).not.toContain("bg-rose/10");
        expect(statusBanner.className).toContain("bg-sage/10");

        expect(screen.getByText("Declined")).toBeInTheDocument();
        expect(screen.queryByText(/0 attending/i)).toBeNull();
        expect(
            screen.getByText("You can update your RSVP anytime before RSVPs close."),
        ).toBeInTheDocument();
        expect(screen.queryByText(/until the RSVP deadline is set/i)).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Edit RSVP" }));
        expect(screen.queryByRole("status")).toBeNull();

        // Update to attending and verify attending success copy
        const editGroup = screen.getByRole("group", {
            name: "Response for Alexandrina Montgomery-Featherstone",
        });
        fireEvent.click(within(editGroup).getByRole("button", { name: "Accept" }));
        fireEvent.click(screen.getByRole("button", { name: "Save RSVP" }));

        await waitFor(() => {
            expect(screen.getByRole("status")).toHaveTextContent("RSVP updated.");
        });
        expect(screen.getByText("RSVPed")).toBeInTheDocument();
    });

    it("shows attending success message on first submit when at least one guest accepts", async () => {
        await seedDemoInvite({
            groupName: "Julian Vance",
            invitePassword: "julian-accept-pass",
            guests: [
                {
                    name: "Julian Vance",
                    churchInvited: true,
                    dinnerInvited: false,
                },
            ],
        });
        const session = createDemoSessionForPassword("julian-accept-pass");
        if (!session) throw new Error("Expected demo session");
        saveAccessSession(session);

        renderRsvpContent();

        await waitFor(() => {
            expect(screen.getByLabelText("Responder name")).toBeInTheDocument();
        });

        fireEvent.change(screen.getByLabelText("Responder name"), {
            target: { value: "Julian Vance" },
        });
        const responseGroup = screen.getByRole("group", { name: "Response for Julian Vance" });
        fireEvent.click(within(responseGroup).getByRole("button", { name: "Accept" }));
        fireEvent.click(screen.getByRole("button", { name: "Submit RSVP" }));

        await waitFor(() => {
            expect(screen.getByRole("status")).toHaveTextContent(
                "RSVP received. We look forward to celebrating with you!",
            );
        });
    });

    it("announces RSVP submission errors with role=alert and accessible contrast", async () => {
        await seedDemoInvite({
            groupName: "Julian Vance",
            invitePassword: "julian-error-pass",
            guests: [
                {
                    name: "Julian Vance",
                    churchInvited: true,
                    dinnerInvited: false,
                },
            ],
        });
        const session = createDemoSessionForPassword("julian-error-pass");
        if (!session) throw new Error("Expected demo session");
        saveAccessSession(session);
        vi.spyOn(rsvpRepository, "submitGuestRsvp").mockRejectedValueOnce(
            new Error("Unable to reach RSVP service."),
        );

        renderRsvpContent();

        await waitFor(() => {
            expect(screen.getByLabelText("Responder name")).toBeInTheDocument();
        });

        fireEvent.change(screen.getByLabelText("Responder name"), {
            target: { value: "Julian Vance" },
        });
        const responseGroup = screen.getByRole("group", { name: "Response for Julian Vance" });
        fireEvent.click(within(responseGroup).getByRole("button", { name: "Accept" }));
        fireEvent.click(screen.getByRole("button", { name: "Submit RSVP" }));

        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent("Unable to reach RSVP service.");
        expect(alert.className).toContain("text-rose-text");
    });
});
