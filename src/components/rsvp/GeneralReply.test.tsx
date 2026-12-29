import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveAccessSession } from "../../lib/access";
import { writeDemoGeneralInvites } from "../../lib/demoGeneralInvites";
import * as generalInvites from "../../lib/generalInvites";
import {
    createDemoSessionForPassword,
    readDemoInviteGroups,
    updateRsvpSettings,
} from "../../lib/rsvpRepository";
import type { GeneralInvite } from "../../types/generalInvite";
import { AuthProvider } from "../auth/AuthContext";
import { ContentProvider } from "../content/ContentContext";
import { RsvpContent } from "../RsvpContent";

const code = "harbourfriends00";

function seedLink(changes: Partial<GeneralInvite> = {}) {
    writeDemoGeneralInvites([
        {
            id: "link-1",
            code,
            name: "Harbour friends",
            category: null,
            includesDinner: true,
            extraAdults: 1,
            churchChildren: "welcome",
            dinnerChildren: "ask",
            churchSeatLimit: null,
            dinnerSeatLimit: null,
            message: "",
            closedAt: null,
            createdAt: "2026-12-01T00:00:00.000Z",
            updatedAt: "2026-12-01T00:00:00.000Z",
            ...changes,
        },
    ]);
}

function open() {
    const session = createDemoSessionForPassword(code);
    if (!session) throw new Error("Expected demo session");
    saveAccessSession(session);
    return renderRsvp();
}

/** The RSVP for whoever is signed in. */
function renderRsvp() {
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

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const heading = (name: string) => screen.getByRole("heading", { level: 2, name });
const replies = () => readDemoInviteGroups().filter((invite) => invite.generalInviteId === "link-1");

/** From the first question to the check step, alone. */
async function replyAlone() {
    fireEvent.click(await screen.findByRole("button", { name: "Yes, I’m coming" }));
    type("Your full name", "Harbour Teo");
    click("Next");
    click("Next");
    click("Next");
}

describe("reply to a general link", () => {
    beforeEach(async () => {
        localStorage.clear();
        await updateRsvpSettings({ rsvpDeadline: null });
        seedLink();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("marks missing details beside their fields and holds the step", async () => {
        open();
        fireEvent.click(await screen.findByRole("button", { name: "Yes, I’m coming" }));
        click("Add child");
        click("Next");

        expect(heading("Who’s coming?")).toBeInTheDocument();
        expect(screen.getAllByText("Please add a name.")).toHaveLength(2);
        expect(screen.getByText("Please choose an age.")).toBeInTheDocument();
        expect(screen.getByLabelText("Your full name")).toHaveAttribute("aria-invalid", "true");
    });

    it("keeps to the link's limit on extra adults", async () => {
        open();
        fireEvent.click(await screen.findByRole("button", { name: "Yes, I’m coming" }));
        click("Add guest");

        expect(screen.queryByRole("button", { name: "Add guest" })).not.toBeInTheDocument();
        expect(screen.getByText("Coming with more adults? Please contact us.")).toBeInTheDocument();
        click("Remove Your guest");
        expect(screen.getByRole("button", { name: "Add guest" })).toBeInTheDocument();
    });

    it("keeps every answer after a failed send, and saves one invite on the retry", async () => {
        const submit = vi.spyOn(generalInvites, "submitGeneralReply").mockRejectedValueOnce(new TypeError("Load failed"));
        open();
        await replyAlone();
        type("A note for us (optional)", "Running late");
        click("Send reply");

        expect(await screen.findByRole("alert")).toHaveTextContent("Your answers are still here");
        expect(screen.getByLabelText("A note for us (optional)")).toHaveValue("Running late");
        click("Send reply");
        click("Sending");

        await screen.findByRole("heading", { name: "Thank you" });
        expect(submit).toHaveBeenCalledTimes(2);
        expect(submit.mock.calls[1][0]).toBe(submit.mock.calls[0][0]);
        expect(replies()).toHaveLength(1);
        expect(screen.getByText(/\/invite#/)).toBeInTheDocument();
    });

    it("shows the server's answer when seats ran out after the form loaded", async () => {
        seedLink({ dinnerSeatLimit: 5 });
        open();
        await replyAlone();
        expect(screen.getByText("Lunch, dinner")).toBeInTheDocument();

        seedLink({ dinnerSeatLimit: 0 });
        click("Send reply");

        await screen.findByRole("heading", { name: "Thank you" });
        expect(screen.getByText("Requested")).toBeInTheDocument();
        expect(screen.getByText(/check our seats for dinner/)).toBeInTheDocument();
    });

    it("says nothing about dinner on a church only link", async () => {
        seedLink({ includesDinner: false });
        const { container } = open();
        fireEvent.click(await screen.findByRole("button", { name: "Yes, I’m coming" }));
        click("Add child");
        type("Your full name", "Harbour Teo");
        type("Child’s name", "Pebble Teo");
        type("Age", "4");
        click("Next");
        expect(container).not.toHaveTextContent(/dinner/i);
        click("Next");
        expect(container).not.toHaveTextContent(/dinner/i);
        click("Next");
        click("Send reply");
        await screen.findByRole("heading", { name: "Thank you" });
        expect(container).not.toHaveTextContent(/dinner/i);
    });

    it("keeps typed answers on screen when the link closes mid-reply", async () => {
        open();
        await replyAlone();
        seedLink({ closedAt: "2026-12-02T00:00:00.000Z" });
        click("Send reply");

        expect(await screen.findByRole("alert")).toHaveTextContent("This invite link is closed");
        expect(screen.getByText("Harbour Teo")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Send reply" })).not.toBeInTheDocument();
    });

    it("shows the personal link again after a reload, a closed link and a passed deadline", async () => {
        const first = open();
        await replyAlone();
        click("Send reply");
        await screen.findByRole("heading", { name: "Thank you" });
        const link = screen.getByText(/\/invite#/).textContent;
        first.unmount();

        const expectLink = async () => {
            expect(await screen.findByRole("heading", { name: "Keep your personal link" })).toBeInTheDocument();
            expect(screen.queryByRole("heading", { name: "Thank you" })).not.toBeInTheDocument();
            expect(screen.getByText(/\/invite#/)).toHaveTextContent(link!);
            expect(screen.getByRole("button", { name: "Copy link" })).toBeInTheDocument();
            expect(screen.getByRole("link", { name: "Send to my WhatsApp" })).toBeInTheDocument();
        };
        // Signed in as the reply's own invite now, as after a reload.
        const second = renderRsvp();
        await expectLink();
        expect(screen.getByText("Use it to see or change your reply.")).toBeInTheDocument();
        second.unmount();

        seedLink({ closedAt: "2026-12-02T00:00:00.000Z" });
        await updateRsvpSettings({ rsvpDeadline: "2026-01-01T00:00:00Z" });
        renderRsvp();
        await expectLink();
        expect(await screen.findByText(/The RSVP deadline has passed/)).toBeInTheDocument();
        expect(screen.getByText("Use it to see your reply.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Edit RSVP" })).not.toBeInTheDocument();
    });

    it("changes a reply: a requested person stays requested until removed", async () => {
        open();
        fireEvent.click(await screen.findByRole("button", { name: "Yes, I’m coming" }));
        click("Add child");
        type("Your full name", "Harbour Teo");
        type("Child’s name", "Pebble Teo");
        type("Age", "6");
        click("Next");
        fireEvent.click(screen.getByRole("checkbox", { name: "Pebble Teo, dinner" }));
        click("Next");
        click("Next");
        click("Send reply");
        await screen.findByRole("heading", { name: "Thank you" });

        click("Change my reply");
        click("Yes, I’m coming");
        expect(screen.getByLabelText("Your full name")).toHaveAttribute("readonly");
        click("Next");
        expect(within(screen.getByRole("group", { name: "Pebble Teo" })).getByText("Dinner on request")).toBeInTheDocument();
        click("Back");
        click("Remove Pebble Teo");
        click("Next");
        click("Next");
        click("Next");
        click("Send reply");

        await screen.findByRole("heading", { name: "Thank you" });
        await waitFor(() => expect(replies()[0].guests).toHaveLength(1));
    });
});
