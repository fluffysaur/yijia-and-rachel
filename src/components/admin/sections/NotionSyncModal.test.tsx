import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NotionSyncModal } from "./NotionSyncModal";
import * as repository from "../../../lib/rsvpRepository";
import type { NotionSyncPreview } from "../../../types/notionSync";

const preview: NotionSyncPreview = {
    groupCreates: [],
    groupUpdates: [],
    groupDeletes: [],
    guestInserts: [],
    guestUpdates: [],
    guestDeletes: [],
    rsvpCreates: [],
    rsvpDeletes: [],
    invitedUpdates: [],
    warnings: [],
    stats: { notionRows: 1, notInvited: 0, missingName: 0 },
    flaggedCount: 0,
    pendingWritebacks: 0,
    conflicts: [
        {
            guestId: "guest-1",
            name: "Demo Guest",
            groupName: "Demo Family",
            fields: [{ field: "table", label: "Table", notion: "Table 3", website: "Table 5" }],
            notionEditedAt: "2026-11-20T09:00:00.000Z",
            websiteEditedAt: "2026-11-21T09:00:00.000Z",
            preferred: "website",
        },
    ],
};

const applied = {
    groupsCreated: 0,
    groupsUpdated: 0,
    groupsDeleted: 0,
    guestsAdded: 0,
    guestsUpdated: 1,
    guestsRemoved: 0,
    rsvpsRecorded: 0,
    rsvpsCleared: 0,
    invitesMarkedSent: 0,
    conflictsResolved: 1,
    writebacksRetried: 0,
    writebacksFailed: 0,
};

describe("NotionSyncModal conflicts", () => {
    afterEach(() => vi.restoreAllMocks());

    it("shows both values, pre-selects the newer edit, and sends the admin's choice", async () => {
        vi.spyOn(repository, "previewNotionSync").mockResolvedValue(preview);
        const apply = vi.spyOn(repository, "applyNotionSync").mockResolvedValue(applied);

        render(<NotionSyncModal open onClose={() => {}} onApplied={() => {}} />);

        expect(await screen.findByText("Demo Guest")).toBeInTheDocument();
        expect(screen.getByText("Table 3")).toBeInTheDocument();
        expect(screen.getByText("Table 5")).toBeInTheDocument();
        const keepWebsite = screen.getByRole("button", { name: /Keep website/ });
        const keepNotion = screen.getByRole("button", { name: /Keep Notion/ });
        expect(keepWebsite).toHaveAttribute("aria-pressed", "true");
        expect(keepNotion).toHaveAttribute("aria-pressed", "false");

        fireEvent.click(keepNotion);
        expect(keepNotion).toHaveAttribute("aria-pressed", "true");

        fireEvent.click(screen.getByRole("button", { name: "Apply sync" }));
        await waitFor(() => expect(apply).toHaveBeenCalledWith(0, { "guest-1": "notion" }, {}));
        expect(await screen.findByText(/1 conflicts resolved/)).toBeInTheDocument();
    });
});

describe("NotionSyncModal uncategorised invites", () => {
    afterEach(() => vi.restoreAllMocks());

    const open = async (uncategorisedCount: number) => {
        vi.spyOn(repository, "previewNotionSync").mockResolvedValue({ ...preview, uncategorisedCount });
        render(<NotionSyncModal open onClose={() => {}} onApplied={() => {}} />);
        await screen.findByText("Demo Guest");
    };

    it("says how many invites have no category, pluralised", async () => {
        await open(2);
        expect(screen.getByText("2 invites have no category yet. You can set it on the website after syncing.")).toBeInTheDocument();
    });

    it("uses the singular for one invite", async () => {
        await open(1);
        expect(screen.getByText("1 invite has no category yet. You can set it on the website after syncing.")).toBeInTheDocument();
    });

    it("stays hidden when every invite has a category", async () => {
        await open(0);
        expect(screen.queryByText(/no category yet/)).not.toBeInTheDocument();
    });
});

describe("NotionSyncModal after the cutover", () => {
    afterEach(() => vi.restoreAllMocks());

    it("reviews Notion edits to website-owned fields with the website value selected", async () => {
        vi.spyOn(repository, "previewNotionSync").mockResolvedValue({
            ...preview,
            cutover: true,
            conflicts: [
                {
                    ...preview.conflicts[0],
                    fields: [
                        { field: "category", label: "Category", notion: "Friends", website: "Family" },
                        { field: "churchInvited", label: "Church invite", notion: "Not invited", website: "Invited" },
                    ],
                },
            ],
        });

        render(<NotionSyncModal open onClose={() => {}} onApplied={() => {}} />);

        expect(await screen.findByText("Changed in Notion")).toBeInTheDocument();
        expect(screen.getByText(/Only Notion-owned columns are pulled in/)).toBeInTheDocument();
        expect(screen.queryByText(/managed in Notion/)).not.toBeInTheDocument();
        expect(screen.getByText("Friends")).toBeInTheDocument();
        expect(screen.getByText("Church invite")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Keep website/ })).toHaveAttribute("aria-pressed", "true");
    });
});

describe("NotionSyncModal slot conflicts and removals (issue #114)", () => {
    afterEach(() => vi.restoreAllMocks());

    const reason = "A +1 slot on the website has a name or an RSVP. Remove it on the website first, or keep the website.";
    const issue114: NotionSyncPreview = {
        ...preview,
        cutover: true,
        conflicts: [
            {
                guestId: "guest-2",
                name: "Demo Blocked",
                groupName: "Demo Blocked",
                fields: [{ field: "plusOnes", label: "+1s", notion: "None", website: "Church 1", blocked: reason }],
                notionEditedAt: "2026-11-20T09:00:00.000Z",
                websiteEditedAt: "2026-11-21T09:00:00.000Z",
                preferred: "website",
                blocked: reason,
            },
        ],
        notionRemovals: [
            { groupId: "gone-1", groupName: "Demo Gone", pageId: "page-1", guestCount: 2, hasRsvp: false },
            { groupId: "gone-2", groupName: "Demo Answered", pageId: "page-2", guestCount: 1, hasRsvp: true },
        ],
    };

    it("explains a blocked slot removal and disables Keep Notion", async () => {
        vi.spyOn(repository, "previewNotionSync").mockResolvedValue(issue114);
        render(<NotionSyncModal open onClose={() => {}} onApplied={() => {}} />);
        expect(await screen.findByText(reason)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Keep Notion/ })).toBeDisabled();
        expect(screen.getByRole("button", { name: /Keep website/ })).toHaveAttribute("aria-pressed", "true");
    });

    it("lists removed invites, removes nothing by default and sends the admin's choices", async () => {
        vi.spyOn(repository, "previewNotionSync").mockResolvedValue(issue114);
        const apply = vi.spyOn(repository, "applyNotionSync").mockResolvedValue(applied);
        render(<NotionSyncModal open onClose={() => {}} onApplied={() => {}} />);

        expect(await screen.findByRole("heading", { name: /Removed in Notion/ })).toBeInTheDocument();
        const gone = screen.getByRole("group", { name: "What to do with Demo Gone" });
        expect(gone.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);

        fireEvent.click(within(gone).getByRole("button", { name: "Restore in Notion" }));
        fireEvent.click(
            screen.getByRole("group", { name: "What to do with Demo Answered" }).querySelector("button") as HTMLElement,
        );
        // Removing an invite that has an RSVP needs the usual confirmation.
        const apply$ = screen.getByRole("button", { name: "Apply sync" });
        expect(apply$).toBeDisabled();
        fireEvent.click(screen.getByRole("checkbox"));
        fireEvent.click(apply$);
        await waitFor(() =>
            expect(apply).toHaveBeenCalledWith(1, { "guest-2": "website" }, { "gone-1": "restore", "gone-2": "remove" }),
        );
    });
});

