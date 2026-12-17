import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../../../content/wedding";
import { demoDinnerEvent } from "../../../data/demo";
import type { SiteContentResult } from "../../../lib/siteContent";
import * as admin from "../../../lib/siteContentAdmin";
import type { EventDetails } from "../../../types/wedding";
import { AdminContentTab, adminNameStorageKey } from "./AdminContentTab";

vi.mock("../../../lib/siteContentAdmin", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../../lib/siteContentAdmin")>()),
    loadAdminContent: vi.fn(),
    saveSection: vi.fn(),
}));

const loadContent = vi.mocked(admin.loadAdminContent);
const saveSection = vi.mocked(admin.saveSection);

const ceremonyAt = "2026-12-17T08:00:00.000Z";
const initial: SiteContentResult = {
    content: { ...demoContent, ceremony: demoContent.ceremony as EventDetails, dinner: demoDinnerEvent },
    meta: {
        hero: { updatedAt: ceremonyAt, updatedBy: null },
        ceremony: { updatedAt: ceremonyAt, updatedBy: "Rachel" },
        dinner: { updatedAt: ceremonyAt, updatedBy: null },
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
    it("lists the sections with numerals, summaries and who edited last; later sections are not editable yet", async () => {
        render(<AdminContentTab />);
        const list = await screen.findByRole("navigation", { name: "Site content sections" });

        expect(within(list).getAllByRole("listitem")).toHaveLength(7);
        expect(within(list).getByRole("button", { name: /Ceremony/ })).toHaveTextContent("Edited by Rachel");
        expect(within(list).getByRole("button", { name: /Dinner/ })).toHaveTextContent("Dinner guests only");
        expect(within(list).queryByRole("button", { name: /FAQ/ })).not.toBeInTheDocument();
        expect(list).toHaveTextContent("Editing arrives soon");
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

        expect(await screen.findByRole("heading", { name: "Ceremony" })).toBeInTheDocument();
        expect(screen.getByRole("navigation", { name: "Site content sections" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Back to sections" })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /Dinner/ }));
        expect(await screen.findByRole("heading", { name: "Dinner" })).toBeInTheDocument();
        expect(screen.getByLabelText("RSVP note")).toHaveValue(demoDinnerEvent.rsvpNote);
    });
});
