export type NotionSyncPreview = {
    groupCreates: { ref: string; groupName: string; notionGroupKey: string }[];
    groupUpdates: { id: string; groupName: string; notionGroupKey: string; changes: string[] }[];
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
    pendingWritebacks: number;
};

export type NotionSyncApplied = {
    groupsCreated: number;
    groupsUpdated: number;
    groupsDeleted: number;
    guestsAdded: number;
    guestsUpdated: number;
    guestsRemoved: number;
    rsvpsRecorded: number;
    rsvpsCleared: number;
    invitesMarkedSent: number;
    writebacksRetried: number;
    writebacksFailed: number;
};
