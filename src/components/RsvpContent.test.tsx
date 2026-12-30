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

/** From the answer screen, through the check step, to the send button. */
function send(label: "Submit RSVP" | "Save RSVP") {
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: label }));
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
            expect(screen.getByRole("radiogroup", { name: /^Response for/ })).toBeInTheDocument();
        });

        const responseGroup = screen.getByRole("radiogroup", {
            name: "Response for Alexandrina Montgomery-Featherstone",
        });
        fireEvent.click(within(responseGroup).getByRole("radio", { name: "Can't make it" }));
        send("Submit RSVP");

        await waitFor(() => {
            expect(screen.getByRole("status")).toHaveTextContent(
                "Thank you for letting us know you're unable to attend.",
            );
        });

        const statusBanner = screen.getByRole("status");
        expect(statusBanner).toHaveAttribute("aria-live", "polite");
        expect(statusBanner.className).not.toContain("text-plum");
        expect(statusBanner.className).not.toContain("bg-bloom-blush");
        expect(statusBanner.className).toContain("bg-olive/5");

        expect(screen.getByText("Declined")).toBeInTheDocument();
        expect(screen.queryByText(/0 attending/i)).toBeNull();
        expect(
            screen.getByText("You can update your RSVP anytime before RSVPs close."),
        ).toBeInTheDocument();
        expect(screen.queryByText(/until the RSVP deadline is set/i)).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Edit RSVP" }));
        expect(screen.queryByRole("status")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /^Change answers for/ }));

        // Update to attending and verify attending success copy
        const editGroup = screen.getByRole("radiogroup", {
            name: "Response for Alexandrina Montgomery-Featherstone",
        });
        fireEvent.click(within(editGroup).getByRole("radio", { name: "Joining" }));
        send("Save RSVP");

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
            expect(screen.getByRole("radiogroup", { name: /^Response for/ })).toBeInTheDocument();
        });

        const responseGroup = screen.getByRole("radiogroup", { name: "Response for Julian Vance" });
        fireEvent.click(within(responseGroup).getByRole("radio", { name: "Joining" }));
        send("Submit RSVP");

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
            expect(screen.getByRole("radiogroup", { name: /^Response for/ })).toBeInTheDocument();
        });

        const responseGroup = screen.getByRole("radiogroup", { name: "Response for Julian Vance" });
        fireEvent.click(within(responseGroup).getByRole("radio", { name: "Joining" }));
        send("Submit RSVP");

        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent("Unable to reach RSVP service.");
        expect(alert.className).toContain("text-plum");
    });

    async function signInAsPat(password: string) {
        await seedDemoInvite({
            groupName: "Pat Demo",
            invitePassword: password,
            guests: [{ name: "Pat Demo", churchInvited: true, dinnerInvited: true }],
        });
        const session = createDemoSessionForPassword(password);
        if (!session) throw new Error("Expected demo session");
        saveAccessSession(session);
        renderRsvpContent();
        await screen.findByRole("radiogroup", { name: "Response for Pat Demo" });
    }

    const answerAndTypeRemarks = () => {
        fireEvent.click(screen.getByRole("radio", { name: "Joining" }));
        fireEvent.click(screen.getByRole("button", { name: "Next" }));
        fireEvent.change(screen.getByLabelText("Remarks"), { target: { value: "See you soon" } });
    };

    it("keeps typed answers when the deadline passes on this device", async () => {
        // Timers can fire slightly before the clock reaches the time they were set for.
        const setTimer = window.setTimeout.bind(window);
        vi.spyOn(window, "setTimeout").mockImplementation(((run: () => void, delay = 0) =>
            setTimer(run, delay > 20 ? delay - 20 : delay)) as typeof window.setTimeout);
        await updateRsvpSettings({ rsvpDeadline: new Date(Date.now() + 1500).toISOString() });
        await signInAsPat("pat-deadline-fixture");
        answerAndTypeRemarks();

        expect(await screen.findByText(/These answers have not been sent/, {}, { timeout: 4000 })).toBeInTheDocument();
        expect(screen.getByLabelText("Remarks")).toHaveValue("See you soon");
        expect(screen.queryByRole("button", { name: "Submit RSVP" })).toBeNull();
    });

    it("waits in steps a browser timer can hold for a deadline months away", async () => {
        const setTimer = vi.spyOn(window, "setTimeout");
        await updateRsvpSettings({ rsvpDeadline: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString() });
        await signInAsPat("pat-far-fixture");

        const longest = 2 ** 31 - 1;
        await waitFor(() => expect(setTimer.mock.calls.map(([, delay]) => delay)).toContain(longest));
        expect(Math.max(...setTimer.mock.calls.map(([, delay]) => delay ?? 0))).toBe(longest);
        expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    });

    it("keeps typed answers when the server refuses a late reply", async () => {
        await signInAsPat("pat-refused-fixture");
        vi.spyOn(rsvpRepository, "submitGuestRsvp").mockRejectedValueOnce(
            new Error("The RSVP deadline has passed. Please contact us for changes."),
        );
        answerAndTypeRemarks();
        fireEvent.click(screen.getByRole("button", { name: "Submit RSVP" }));

        expect(await screen.findByText(/These answers have not been sent/)).toBeInTheDocument();
        expect(screen.getByLabelText("Remarks")).toHaveValue("See you soon");
        expect(screen.queryByRole("button", { name: "Submit RSVP" })).toBeNull();
    });
});
