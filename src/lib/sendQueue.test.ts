import { describe, expect, it } from "vitest";
import type { AdminInviteRow } from "../components/admin/types";
import {
    buildSendQueue,
    createSendQueue,
    currentId,
    isDone,
    nextId,
    progress,
    sendQueueReducer,
    waitingIds,
} from "./sendQueue";

const row = (id: string, extra: Partial<AdminInviteRow> = {}): AdminInviteRow => ({
    id,
    groupName: id,
    guests: [],
    rsvp: null,
    category: "Family",
    sortOrder: 0,
    ...extra,
});

describe("buildSendQueue", () => {
    const rows = [
        row("b", { sortOrder: 2 }),
        row("a", { sortOrder: 1 }),
        row("done", { invitedAt: "2027-01-01T00:00:00.000Z" }),
        row("friend", { category: "Friends" }),
    ];

    it("keeps only invites not yet invited, in list order", () => {
        expect(buildSendQueue(rows, null)).toEqual(["a", "b", "friend"]);
    });

    it("limits the queue to the chosen category", () => {
        expect(buildSendQueue(rows, { category: "Friends" })).toEqual(["friend"]);
    });
});

describe("sendQueueReducer", () => {
    const start = createSendQueue(["a", "b", "c"]);

    it("sent removes the front invite and records it", () => {
        const next = sendQueueReducer(start, { type: "sent" });
        expect(next.queue).toEqual(["b", "c"]);
        expect(next.sent).toEqual(["a"]);
        expect(currentId(next)).toBe("b");
        expect(nextId(next)).toBe("c");
    });

    it("skip moves the front invite to the end", () => {
        const next = sendQueueReducer(start, { type: "skip" });
        expect(next.queue).toEqual(["b", "c", "a"]);
        expect(next.skipped).toEqual(["a"]);
        expect(waitingIds(next)).toEqual(["b", "c"]);
    });

    it("has no Next line on the last waiting invite", () => {
        let state = sendQueueReducer(start, { type: "skip" });
        state = sendQueueReducer(state, { type: "sent" });
        expect(currentId(state)).toBe("c");
        expect(nextId(state)).toBeNull();
    });

    it("is done once every remaining invite was skipped", () => {
        let state = sendQueueReducer(start, { type: "sent" });
        state = sendQueueReducer(state, { type: "skip" });
        state = sendQueueReducer(state, { type: "skip" });
        expect(isDone(state)).toBe(true);
        expect(state.sent).toEqual(["a"]);
        expect(state.skipped).toEqual(["b", "c"]);
        expect(sendQueueReducer(state, { type: "sent" })).toBe(state);
    });

    it("is done at once for an empty queue", () => {
        expect(isDone(createSendQueue([]))).toBe(true);
    });

    it("undo brings a sent invite back to the front", () => {
        let state = sendQueueReducer(start, { type: "sent" });
        state = sendQueueReducer(state, { type: "undo", id: "a" });
        expect(state.queue).toEqual(["a", "b", "c"]);
        expect(state.sent).toEqual([]);
        expect(sendQueueReducer(state, { type: "undo", id: "a" })).toBe(state);
    });

    it("undo revives the walk after it was done", () => {
        let state = createSendQueue(["a"]);
        state = sendQueueReducer(state, { type: "sent" });
        expect(isDone(state)).toBe(true);
        state = sendQueueReducer(state, { type: "undo", id: "a" });
        expect(currentId(state)).toBe("a");
    });

    it("reviewSkipped puts skipped invites back in play", () => {
        let state = sendQueueReducer(createSendQueue(["a", "b"]), { type: "skip" });
        state = sendQueueReducer(state, { type: "skip" });
        expect(isDone(state)).toBe(true);
        state = sendQueueReducer(state, { type: "reviewSkipped" });
        expect(currentId(state)).toBe("a");
        expect(state.skipped).toEqual([]);
    });

    it("counts progress as handled plus the one on show", () => {
        let state = createSendQueue(["a", "b", "c"]);
        expect(progress(state)).toEqual({ position: 1, total: 3 });
        state = sendQueueReducer(state, { type: "skip" });
        state = sendQueueReducer(state, { type: "sent" });
        expect(progress(state)).toEqual({ position: 3, total: 3 });
        state = sendQueueReducer(state, { type: "sent" });
        expect(progress(state)).toEqual({ position: 3, total: 3 });
    });
});
