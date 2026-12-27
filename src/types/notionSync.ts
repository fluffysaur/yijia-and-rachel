export type NotionConflictSide = "notion" | "website";

/** Shared fields (table, +1 name, kids' names, RSVP, dietary) and, after the cutover, the website-owned ones. */
export type NotionConflictField =
    | "table"
    | "plusOneName"
    | "kidsNames"
    | "rsvp"
    | "dietary"
    | "name"
    | "churchInvited"
    | "dinnerInvited"
    | "category"
    | "plusOnes"
    | "kids";

/** A guest edited on both Notion and the website since the last sync (issue #28). */
export type NotionSyncConflict = {
    guestId: string;
    name: string;
    groupName: string;
    fields: { field: NotionConflictField; label: string; notion: string; website: string; blocked?: string }[];
    notionEditedAt: string | null;
    websiteEditedAt: string | null;
    /** The side with the newer edit, pre-selected in the review. */
    preferred: NotionConflictSide;
    /** Why Notion's side can't be taken (a +1 or kid slot to remove has a name or an RSVP); only the website can be kept. */
    blocked?: string | null;
};

export type NotionRemovalChoice = "remove" | "restore";

/** An invite whose Notion page was deleted or archived since the cutover (issue #114). */
export type NotionSyncRemoval = {
    groupId: string;
    groupName: string;
    pageId: string;
    guestCount: number;
    hasRsvp: boolean;
};

export type NotionSyncPreview = {
    groupCreates: { ref: string; groupName: string; notionGroupKey: string; category?: string | null; sortOrder?: number }[];
    groupUpdates: {
        id: string;
        groupName: string;
        notionGroupKey: string;
        category?: string | null;
        sortOrder?: number;
        changes: string[];
    }[];
    groupDeletes: { id: string; groupName: string; guestCount: number; flagged: boolean }[];
    guestInserts: { groupRef: string; groupName: string; name: string; slotType: string }[];
    guestUpdates: {
        id: string;
        groupName: string;
        movedFrom: string | null;
        fields: { name: string };
        changes: string[];
        flagged: boolean;
    }[];
    guestDeletes: { id: string; groupId: string; name: string; groupName: string; flagged: boolean }[];
    rsvpCreates: { groupRef: string; groupName: string; responderName: string }[];
    rsvpDeletes: { groupId: string; groupName: string }[];
    invitedUpdates: { groupRef: string; groupName: string }[];
    warnings: string[];
    stats: { notionRows: number; notInvited: number; missingName: number };
    flaggedCount: number;
    conflicts: NotionSyncConflict[];
    pendingWritebacks: number;
    /** Invites whose Notion page is gone: the admin removes them on the website or restores the page. */
    notionRemovals?: NotionSyncRemoval[];
    /** Hosts whose Notion order differs from the website's and is overwritten by the sync. */
    sortWritebacks?: string[];
    /** True once the cutover sync has run; false means this sync seeds category and order from Notion. */
    cutover?: boolean;
    /** Invites that will have no category after this sync. */
    uncategorisedCount?: number;
};

export type NotionSyncApplied = {
    /** This sync seeded category and order from Notion and completed the cutover. */
    categorySeeded?: boolean;
    groupsCreated: number;
    groupsUpdated: number;
    groupsDeleted: number;
    guestsAdded: number;
    guestsUpdated: number;
    guestsRemoved: number;
    rsvpsRecorded: number;
    rsvpsCleared: number;
    invitesMarkedSent: number;
    conflictsResolved: number;
    writebacksRetried: number;
    writebacksFailed: number;
    pagesRestored?: number;
    restoresFailed?: number;
};
