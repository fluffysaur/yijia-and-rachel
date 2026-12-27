import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../../../content/wedding";
import { demoDinnerEvent } from "../../../data/demo";
import type { SiteContentResult } from "../../../lib/siteContent";
import * as admin from "../../../lib/siteContentAdmin";
import type { EventDetails } from "../../../types/wedding";
import { LeaveGuardProvider, useRequestLeave } from "../LeaveGuard";
import { AdminContentTab, adminNameStorageKey } from "./AdminContentTab";

vi.mock("../../../lib/siteContentAdmin", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../../lib/siteContentAdmin")>()),
    loadAdminContent: vi.fn(),
    saveSection: vi.fn(),
    loadSectionVersions: vi.fn(),
}));

const loadContent = vi.mocked(admin.loadAdminContent);
const loadVersions = vi.mocked(admin.loadSectionVersions);
const saveSection = vi.mocked(admin.saveSection);

const ceremonyAt = "2026-12-17T08:00:00.000Z";
const initial: SiteContentResult = {
    content: { ...demoContent, ceremony: demoContent.ceremony as EventDetails, dinner: demoDinnerEvent },
    meta: {
        hero: { updatedAt: ceremonyAt, updatedBy: null },
        ceremony: { updatedAt: ceremonyAt, updatedBy: "Rachel" },
        dinner: { updatedAt: ceremonyAt, updatedBy: null },
        story: { updatedAt: ceremonyAt, updatedBy: null },
        faq: { updatedAt: ceremonyAt, updatedBy: null },
        qa: { updatedAt: ceremonyAt, updatedBy: null },
        contact: { updatedAt: ceremonyAt, updatedBy: null },
    },
};

function setWide(wide: boolean) {
    vi.stubGlobal(
        "matchMedia",
        vi.fn((query: string) => ({
            matches: wide && query.includes("768"),
            media: query,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
        })),
    );
}

async function openCeremony() {
    render(<AdminContentTab />);
    fireEvent.click(await screen.findByRole("button", { name: /Ceremony/ }));
    return screen.findByRole("heading", { name: "Ceremony" });
}

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    setWide(false);
    loadContent.mockResolvedValue(initial);
});

afterEach(() => vi.unstubAllGlobals());

describe("AdminContentTab", () => {
    it("lists the sections with numerals, summaries and who edited last; every section opens", async () => {
        render(<AdminContentTab />);
        const list = await screen.findByRole("navigation", { name: "Site content sections" });

        expect(within(list).getAllByRole("listitem")).toHaveLength(7);
        expect(within(list).getByRole("button", { name: /Ceremony/ })).toHaveTextContent("Edited by Rachel");
        expect(within(list).getByRole("button", { name: /Dinner/ })).toHaveTextContent("Dinner guests only");
        expect(within(list).getByRole("button", { name: /FAQ/ })).toBeInTheDocument();
        expect(list).not.toHaveTextContent("Editing arrives soon");
    });

    it("shows an error with a retry, then recovers", async () => {
        loadContent.mockRejectedValueOnce(new Error("down"));
        render(<AdminContentTab />);

        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the site content");
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByRole("navigation", { name: "Site content sections" })).toBeInTheDocument();
    });

    it("edits, reviews and saves, then shows the saved confirmation with the new baseline", async () => {
        saveSection.mockResolvedValue({
            value: { ...demoContent.ceremony, title: "Garden Ceremony" },
            updatedAt: "2026-12-17T09:00:00.000Z",
            updatedBy: "Yi Jia",
        });
        await openCeremony();

        expect(screen.getByRole("button", { name: "Review changes" })).toBeDisabled();
        fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Garden Ceremony" } });
        fireEvent.change(screen.getByLabelText("Ends"), { target: { value: "15:30" } });
        expect(screen.getByText("2 changes")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Review changes" }));

        const dialog = await screen.findByRole("dialog", { name: "Review Ceremony changes" });
        expect(within(dialog).getByText("Garden Ceremony")).toBeInTheDocument();
        expect(within(dialog).getByText("3:30 PM")).toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: "Save and publish" })).toBeDisabled();

        fireEvent.change(within(dialog).getByLabelText("Your name"), { target: { value: "Yi Jia" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save and publish" }));

        await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Ceremony saved. Guests can see it now."));
        expect(saveSection).toHaveBeenCalledWith({
            key: "ceremony",
            value: expect.objectContaining({ title: "Garden Ceremony", endTime: "3:30 PM", startTime: "11:00 AM" }),
            updatedAt: ceremonyAt,
            savedBy: "Yi Jia",
        });
        expect(localStorage.getItem(adminNameStorageKey)).toBe("Yi Jia");
        expect(screen.getByRole("button", { name: "Review changes" })).toBeDisabled();
    });

    it("keeps the edits and offers a retry when the save fails", async () => {
        saveSection.mockRejectedValueOnce(new Error("Unable to save the site content."));
        localStorage.setItem(adminNameStorageKey, "Yi Jia");
        await openCeremony();
        fireEvent.change(screen.getByLabelText("Attire"), { target: { value: "Garden formal" } });
        fireEvent.click(screen.getByRole("button", { name: "Review changes" }));

        const dialog = await screen.findByRole("dialog", { name: "Review Ceremony changes" });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save and publish" }));

        expect(await within(dialog).findByRole("alert")).toHaveTextContent("Unable to save the site content. Your edits are kept");
        expect(screen.getByLabelText("Attire")).toHaveValue("Garden formal");
        expect(within(dialog).getByRole("button", { name: "Save and publish" })).toBeEnabled();
    });

    it("shows a stale save with who saved, keeps the user's edits listed, and loads the latest on request", async () => {
        saveSection.mockRejectedValueOnce(
            new admin.SaveConflictError("Rachel saved Ceremony 2 min ago. Reload to see their version, then reapply your change.", {
                value: { ...demoContent.ceremony, title: "Rachel's title" },
                updatedAt: "2026-12-17T09:05:00.000Z",
                updatedBy: "Rachel",
            }),
        );
        localStorage.setItem(adminNameStorageKey, "Yi Jia");
        await openCeremony();
        fireEvent.change(screen.getByLabelText("Title"), { target: { value: "My title" } });
        fireEvent.click(screen.getByRole("button", { name: "Review changes" }));
        const dialog = await screen.findByRole("dialog", { name: "Review Ceremony changes" });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save and publish" }));

        const banner = await screen.findByText(/Rachel saved Ceremony 2 min ago/);
        const alert = banner.closest("[role=alert]") as HTMLElement;
        expect(alert).toHaveTextContent("Title: My title");

        fireEvent.click(within(alert).getByRole("button", { name: "Load latest" }));
        await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Rachel's title"));
        expect(alert).toHaveTextContent("Title: My title");
    });

    it("blocks the review with an inline error when the end is not after the start", async () => {
        await openCeremony();
        fireEvent.change(screen.getByLabelText("Ends"), { target: { value: "10:00" } });
        fireEvent.click(screen.getByRole("button", { name: "Review changes" }));

        expect(await screen.findByText("The end must be after the start.")).toBeInTheDocument();
        expect(screen.queryByRole("dialog", { name: "Review Ceremony changes" })).not.toBeInTheDocument();
        expect(saveSection).not.toHaveBeenCalled();
    });

    it("rejects a non-Google map link", async () => {
        await openCeremony();
        fireEvent.change(screen.getByLabelText(/Exact Google Maps link/), { target: { value: "https://example.com/venue" } });
        fireEvent.click(screen.getByRole("button", { name: "Review changes" }));

        expect(await screen.findByText(/Paste a link from Google Maps/)).toBeInTheDocument();
    });

    it("warns with Keep or Clear when the venue changes under an exact link", async () => {
        await openCeremony();
        fireEvent.change(screen.getByLabelText("Venue"), { target: { value: "Another Hall" } });

        expect(screen.getByText("The venue changed, but the exact map link did not.")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Keep link" }));
        expect(screen.queryByText("The venue changed, but the exact map link did not.")).not.toBeInTheDocument();
        expect(screen.getByLabelText(/Exact Google Maps link/)).toHaveValue(demoContent.ceremony.mapUrl);

        fireEvent.change(screen.getByLabelText("Venue"), { target: { value: "Third Hall" } });
        fireEvent.click(screen.getByRole("button", { name: "Clear link" }));
        expect(screen.getByLabelText(/Exact Google Maps link/)).toHaveValue("");
    });

    it("asks before leaving with unsaved changes", async () => {
        await openCeremony();
        fireEvent.change(screen.getByLabelText("Attire"), { target: { value: "Changed" } });
        fireEvent.click(screen.getByRole("button", { name: "Back to sections" }));

        const prompt = await screen.findByRole("dialog", { name: "Unsaved changes" });
        fireEvent.click(within(prompt).getByRole("button", { name: "Keep editing" }));
        expect(screen.getByLabelText("Attire")).toHaveValue("Changed");

        fireEvent.click(screen.getByRole("button", { name: "Back to sections" }));
        fireEvent.click(within(await screen.findByRole("dialog", { name: "Unsaved changes" })).getByRole("button", { name: "Discard changes" }));
        expect(await screen.findByRole("navigation", { name: "Site content sections" })).toBeInTheDocument();
    });

    it("on a wide screen shows the list beside the open editor", async () => {
        setWide(true);
        render(<AdminContentTab />);

        expect(await screen.findByRole("heading", { name: "Hero" })).toBeInTheDocument();
        expect(screen.getByRole("navigation", { name: "Site content sections" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Back to sections" })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /Dinner/ }));
        expect(await screen.findByRole("heading", { name: "Dinner" })).toBeInTheDocument();
        expect(screen.getByLabelText("RSVP note")).toHaveValue(demoDinnerEvent.rsvpNote);
    });

    async function openSection(name: RegExp) {
        render(<AdminContentTab />);
        fireEvent.click(await screen.findByRole("button", { name }));
    }

    it("edits the story as one box: blank lines make paragraphs and the review lists each changed paragraph", async () => {
        saveSection.mockResolvedValue({
            value: { title: "Our Story", paragraphs: ["One", "Two"] },
            updatedAt: "2026-12-17T09:00:00.000Z",
            updatedBy: "Yi Jia",
        });
        localStorage.setItem(adminNameStorageKey, "Yi Jia");
        await openSection(/Our story/);

        const box = await screen.findByLabelText("Story");
        expect(screen.queryByText(/blank line/i)).not.toBeInTheDocument();
        fireEvent.change(box, { target: { value: "One\n\n\n\n  \nTwo\n\n" } });
        fireEvent.click(screen.getByRole("button", { name: "Review changes" }));

        const dialog = await screen.findByRole("dialog", { name: "Review Our story changes" });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save and publish" }));
        await waitFor(() => expect(saveSection).toHaveBeenCalled());
        expect(saveSection.mock.calls[0][0]).toEqual(
            expect.objectContaining({ key: "story", value: { title: "Our Story", paragraphs: ["One", "Two"] } }),
        );
    });

    it("edits the hero and blocks an empty headline", async () => {
        await openSection(/Hero/);
        fireEvent.change(await screen.findByLabelText("Headline"), { target: { value: "" } });
        fireEvent.click(screen.getByRole("button", { name: "Review changes" }));
        expect(await screen.findByText("Add a headline.")).toBeInTheDocument();
        expect(saveSection).not.toHaveBeenCalled();
    });

    it("edits FAQ items in place, reorders, deletes and adds, all unsaved until review", async () => {
        await openSection(/FAQ/);
        const first = demoContent.faq[0].question;
        const second = demoContent.faq[1].question;

        fireEvent.click(await screen.findByRole("button", { name: first }));
        fireEvent.change(screen.getByLabelText("Question"), { target: { value: "Edited question" } });
        fireEvent.click(screen.getByRole("button", { name: `Move ${second} up` }));
        fireEvent.click(screen.getByRole("button", { name: "Add question" }));
        expect(screen.getByText("New question")).toBeInTheDocument();
        expect(saveSection).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Review changes" }));
        // The new item has no text yet, so the review is blocked.
        expect(await screen.findByText(/Add a question and an answer/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Delete New question" }));
        expect(screen.queryByText("New question")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Review changes" }));
        const dialog = await screen.findByRole("dialog", { name: "Review FAQ changes" });
        expect(within(dialog).getByText("Edited question")).toBeInTheDocument();
        expect(within(dialog).getByText("Order")).toBeInTheDocument();
    });

    it("shows the empty state for a section with no entries", async () => {
        loadContent.mockResolvedValue({ ...initial, content: { ...initial.content, qa: [] } });
        await openSection(/Q&A/);
        expect(await screen.findByText(/Guests won't see this section until you add one/)).toBeInTheDocument();
    });

    it("lists versions down to the original and loads one as unsaved edits that go through review", async () => {
        loadVersions.mockResolvedValue({
            versions: [
                { id: "2", value: { title: "Contact now", body: demoContent.contact.body }, savedBy: "Rachel", savedAt: "2026-12-17T09:00:00.000Z" },
                { id: "1", value: { title: "Contact mid", body: demoContent.contact.body }, savedBy: "Yi Jia", savedAt: "2026-12-17T08:30:00.000Z" },
            ],
            original: { title: "Contact first", body: demoContent.contact.body },
        });
        await openSection(/Contact/);
        fireEvent.click(await screen.findByRole("button", { name: /Versions/ }));

        const panel = await screen.findByRole("dialog", { name: "Contact versions" });
        expect(await within(panel).findByText("Original text")).toBeInTheDocument();
        expect(within(panel).getByText("Contact mid")).toBeInTheDocument();
        expect(within(panel).queryByRole("button", { name: /Load Current version/ })).not.toBeInTheDocument();

        fireEvent.click(within(panel).getByRole("button", { name: "Load Original text" }));
        await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Contact first"));
        expect(saveSection).not.toHaveBeenCalled();
        expect(screen.getByText("1 change")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Review changes" }));
        expect(await screen.findByRole("dialog", { name: "Review Contact changes" })).toBeInTheDocument();
    });

    it("says so when a section has never been edited, and retries a failed versions load", async () => {
        loadVersions.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce({ versions: [], original: null });
        await openSection(/Hero/);
        fireEvent.click(await screen.findByRole("button", { name: /Versions/ }));
        const panel = await screen.findByRole("dialog", { name: "Hero versions" });
        fireEvent.click(await within(panel).findByRole("button", { name: "Try again" }));
        expect(await within(panel).findByText(/Nobody has edited Hero yet/)).toBeInTheDocument();
    });
});

describe("AdminContentTab leaving with unsaved edits", () => {
    const leave = vi.fn();

    function LeaveButton() {
        const requestLeave = useRequestLeave();
        return (
            <button type="button" onClick={() => requestLeave(leave)}>
                View site
            </button>
        );
    }

    async function openEditor() {
        render(
            <LeaveGuardProvider>
                <LeaveButton />
                <AdminContentTab />
            </LeaveGuardProvider>,
        );
        fireEvent.click(await screen.findByRole("button", { name: /Ceremony/ }));
        await screen.findByRole("heading", { name: "Ceremony" });
    }

    it("leaves straight away when nothing changed", async () => {
        await openEditor();
        fireEvent.click(screen.getByRole("button", { name: "View site" }));
        expect(leave).toHaveBeenCalledTimes(1);
    });

    it("asks first, keeps the edits on Keep editing, and leaves on Discard changes", async () => {
        await openEditor();
        fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Garden Ceremony" } });

        fireEvent.click(screen.getByRole("button", { name: "View site" }));
        expect(leave).not.toHaveBeenCalled();
        fireEvent.click(within(screen.getByRole("dialog", { name: "Unsaved changes" })).getByRole("button", { name: "Keep editing" }));
        expect(screen.queryByRole("dialog", { name: "Unsaved changes" })).not.toBeInTheDocument();
        expect(screen.getByLabelText("Title")).toHaveValue("Garden Ceremony");
        expect(leave).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "View site" }));
        fireEvent.click(within(screen.getByRole("dialog", { name: "Unsaved changes" })).getByRole("button", { name: "Discard changes" }));
        expect(leave).toHaveBeenCalledTimes(1);
    });
});
