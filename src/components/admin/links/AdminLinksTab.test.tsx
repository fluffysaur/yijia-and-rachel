import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useCallback, useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveAccessSession } from "../../../lib/access";
import * as api from "../../../lib/generalInvites";
import type { LinkRow } from "../../../lib/linksTab";
import { createDemoSessionForPassword, listAdminInvites } from "../../../lib/rsvpRepository";
import type { GeneralInviteInput, GeneralReplyPerson } from "../../../types/generalInvite";
import { AdminLinksTab } from "./AdminLinksTab";
import { useGeneralLinks } from "./useGeneralLinks";

const onRemove = vi.fn();
const writeText = vi.fn(() => Promise.resolve());

function Harness() {
    const [rows, setRows] = useState<LinkRow[]>([]);
    const [loading, setLoading] = useState(true);
    const refresh = useCallback(async () => {
        setRows(await listAdminInvites());
        setLoading(false);
    }, []);
    useEffect(() => {
        void refresh();
    }, [refresh]);
    const links = useGeneralLinks(rows, refresh);
    return <AdminLinksTab links={links} rows={rows} loading={loading} rowsLoaded={!loading} removalPending={false} onRemoveInvite={onRemove} />;
}

const adult = (name: string): GeneralReplyPerson => ({ kind: "adult", name, churchAttending: true, dinnerAttending: true });
const makeLink = (input: Partial<GeneralInviteInput> = {}) =>
    api.createGeneralInvite({ name: "Demo circle", category: "Friends", includesDinner: true, ...input });

async function reply(code: string, name: string, mobile?: string) {
    const session = createDemoSessionForPassword(code);
    saveAccessSession(session!);
    const saved = await api.submitGeneralReply(crypto.randomUUID(), { coming: true, mobile, people: [adult(name)] });
    saveAccessSession({ role: "admin", expiresAt: Date.now() + 60_000, token: "admin:test" });
    return saved;
}

const waitingBox = () => screen.getByRole("region", { name: "Waiting for you" });

beforeEach(() => {
    localStorage.clear();
    onRemove.mockClear();
    writeText.mockClear();
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("AdminLinksTab", () => {
    it("shows loading, then the empty state, and creates a link", async () => {
        render(<Harness />);
        expect(screen.getByRole("status", { name: "Loading links" })).toBeInTheDocument();
        expect(await screen.findByText("No general links yet")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "New link" }));
        const sheet = screen.getByRole("dialog", { name: "New link" });
        fireEvent.click(within(sheet).getByRole("button", { name: "Create link" }));
        expect(within(sheet).getByRole("alert")).toHaveTextContent("A link needs a name.");

        expect(within(sheet).queryByLabelText("Dinner seats")).not.toBeInTheDocument();
        fireEvent.change(within(sheet).getByLabelText("Name (only you see this)"), { target: { value: "Demo circle" } });
        fireEvent.change(within(sheet).getByLabelText("Invited to"), { target: { value: "dinner" } });
        fireEvent.change(within(sheet).getByLabelText("Dinner seats"), { target: { value: "lots" } });
        fireEvent.click(within(sheet).getByRole("button", { name: "Create link" }));
        expect(within(sheet).getByRole("alert")).toHaveTextContent("whole number");
        fireEvent.change(within(sheet).getByLabelText("Dinner seats"), { target: { value: "40" } });
        fireEvent.click(within(sheet).getByRole("button", { name: "Create link" }));

        expect(await screen.findByText("0 of 40 seats")).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(screen.getByText("Link created")).toBeInTheDocument();
        expect(screen.getByText("Nothing is waiting for you.")).toBeInTheDocument();
        expect((await api.getGeneralInvitesOverview()).links[0].category).toBe("Demo circle");
    });

    it("approves past a limit, offers WhatsApp and undoes", async () => {
        const link = await makeLink({ dinnerSeatLimit: 0 });
        await reply(link.code, "Farah Idris", "8000 0000");
        render(<Harness />);
        await screen.findByText("Dinner seat for Farah Idris");
        expect(within(waitingBox()).getByText("Dinner is full. Approving goes 1 over")).toBeInTheDocument();

        const decide = vi.spyOn(api, "decideGeneralRequests");
        const approve = screen.getByRole("button", { name: "Approve Farah Idris" });
        fireEvent.click(approve);
        fireEvent.click(approve);
        expect(await screen.findByText("Approved")).toBeInTheDocument();
        await screen.findByText("Nothing is waiting for you.");
        expect(decide).toHaveBeenCalledTimes(1);
        expect(screen.getByText("1 of 0 seats")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Message Farah Idris on WhatsApp" })).toHaveAttribute(
            "href",
            expect.stringMatching(/^https:\/\/wa\.me\/6580000000\?text=Hi%20Farah/),
        );

        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        expect(await screen.findByText("Dinner seat for Farah Idris")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    });

    it("shows a decision that no longer applies and reloads", async () => {
        const link = await makeLink({ dinnerSeatLimit: 0 });
        const { inviteGroup } = await reply(link.code, "Farah Idris");
        render(<Harness />);
        await screen.findByText("Dinner seat for Farah Idris");
        await api.decideGeneralRequests(inviteGroup.id, [
            { guestId: inviteGroup.guests[0].id, event: "dinner", decision: "approve" },
        ]);
        vi.spyOn(api, "decideGeneralRequests").mockRejectedValueOnce(new Error("This request has changed."));
        fireEvent.click(screen.getByRole("button", { name: "Decline Farah Idris" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("This request has changed.");
        expect(await screen.findByText("Nothing is waiting for you.")).toBeInTheDocument();
    });

    it("copies the message and the summary, and closes and reopens", async () => {
        const link = await makeLink({ message: "Join us: {link}" });
        await reply(link.code, "Farah Idris");
        render(<Harness />);
        fireEvent.click(await screen.findByRole("button", { name: "Copy message for Demo circle" }));
        expect(writeText).toHaveBeenCalledWith(`Join us: ${window.location.origin}/invite#${link.code}`);
        expect(await screen.findByText("Message copied, ready to forward")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Summary to share for Demo circle" }));
        fireEvent.click(screen.getByRole("button", { name: "Copy summary" }));
        expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining("Coming\nFarah Idris"));
        expect(await screen.findByText("Summary copied")).toBeInTheDocument();

        for (const [action, status] of [["Close link", "Closed"], ["Reopen link", "Open"]]) {
            fireEvent.click(screen.getByRole("button", { name: "Edit Demo circle" }));
            fireEvent.click(screen.getByRole("button", { name: action }));
            expect(await screen.findByText(status)).toBeInTheDocument();
            await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        }
    });

    it("keeps both after the Undo window, or not at all when undone", async () => {
        const link = await makeLink();
        await reply(link.code, "Farah Idris");
        await reply(link.code, "Idris Farah");
        const dismiss = vi.spyOn(api, "dismissGeneralDuplicate");
        render(<Harness />);

        const keepBoth = async () => {
            fireEvent.click(await screen.findByRole("button", { name: /^Compare/ }));
            fireEvent.click(screen.getByRole("button", { name: "Different people" }));
        };
        await keepBoth();
        expect(screen.getByText("Nothing is waiting for you.")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        expect(screen.getByRole("button", { name: /^Compare/ })).toBeInTheDocument();

        vi.useFakeTimers({ shouldAdvanceTime: true });
        await keepBoth();
        expect(dismiss).not.toHaveBeenCalled();
        await act(() => vi.advanceTimersByTimeAsync(6000));
        vi.useRealTimers();
        expect(dismiss).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
        expect(screen.getByText("Nothing is waiting for you.")).toBeInTheDocument();
    });

    it("removes one of a pair through the page", async () => {
        const link = await makeLink();
        await reply(link.code, "Farah Idris");
        await reply(link.code, "Farah Idris");
        render(<Harness />);
        fireEvent.click(await screen.findByRole("button", { name: /^Compare/ }));
        fireEvent.click(screen.getAllByRole("button", { name: /^Remove this one/ })[0]);
        expect(onRemove).toHaveBeenCalledWith(expect.objectContaining({ groupName: "Farah Idris" }), "the general reply");
    });

    it("shows the server's message when the database has not been updated", async () => {
        vi.spyOn(api, "getGeneralInvitesOverview").mockRejectedValueOnce(
            new Error("General links need a database update first."),
        );
        render(<Harness />);
        expect(await screen.findByRole("alert")).toHaveTextContent("General links need a database update first.");
        expect(screen.queryByText(/Check your connection/)).not.toBeInTheDocument();
    });

    it("says when the links can't be loaded and tries again", async () => {
        const load = vi.spyOn(api, "getGeneralInvitesOverview").mockRejectedValueOnce(new TypeError("Failed to fetch"));
        render(<Harness />);
        expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t load the general links.");
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByText("No general links yet")).toBeInTheDocument();
        expect(load).toHaveBeenCalledTimes(2);
    });
});
