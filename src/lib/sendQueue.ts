import type { AdminInviteRow } from "../components/admin/types";
import { getInviteStatus } from "./inviteStatus";
import { matchesCategory, type CategoryFilter } from "./inviteCategories";
import { orderInvites } from "./inviteList";

/**
 * Where the send walk-through stands. `queue` holds every invite not yet sent, front first; a skipped invite moves to
 * the back and is also recorded in `skipped`. The walk is done once nothing in the queue is still waiting for a first look.
 */
export type SendQueueState = {
    queue: string[];
    sent: string[];
    skipped: string[];
    total: number;
};

export type SendQueueAction =
    | { type: "sent" }
    | { type: "skip" }
    | { type: "undo"; id: string }
    | { type: "reviewSkipped" };

/** Invites still to send in list order, limited to the chosen category. */
export function buildSendQueue(rows: AdminInviteRow[], category: CategoryFilter): string[] {
    return orderInvites(rows)
        .filter((row) => getInviteStatus(row) === "notInvited" && matchesCategory(row, category))
        .map((row) => row.id);
}

export function createSendQueue(ids: string[]): SendQueueState {
    return { queue: ids, sent: [], skipped: [], total: ids.length };
}

/** Ids at the front of the queue that nobody has skipped yet. */
export function waitingIds(state: SendQueueState): string[] {
    return state.queue.filter((id) => !state.skipped.includes(id));
}

/** The invite on show, or null when every remaining invite has been skipped (or none are left). */
export function currentId(state: SendQueueState): string | null {
    const first = state.queue[0];
    return first !== undefined && !state.skipped.includes(first) ? first : null;
}

/** The invite after the current one, for the "Next" line. */
export function nextId(state: SendQueueState): string | null {
    if (currentId(state) === null) return null;
    const next = state.queue[1];
    return next !== undefined && !state.skipped.includes(next) ? next : null;
}

export function isDone(state: SendQueueState): boolean {
    return currentId(state) === null;
}

/** "3 of 18": how many have been dealt with (sent or skipped), plus the one on show. */
export function progress(state: SendQueueState): { position: number; total: number } {
    const handled = state.total - waitingIds(state).length;
    return { position: Math.min(handled + 1, state.total), total: state.total };
}

export function sendQueueReducer(state: SendQueueState, action: SendQueueAction): SendQueueState {
    switch (action.type) {
        case "sent": {
            const id = currentId(state);
            if (id === null) return state;
            return { ...state, queue: state.queue.slice(1), sent: [...state.sent, id] };
        }
        case "skip": {
            const id = currentId(state);
            if (id === null) return state;
            return { ...state, queue: [...state.queue.slice(1), id], skipped: [...state.skipped, id] };
        }
        case "undo": {
            if (!state.sent.includes(action.id)) return state;
            return {
                ...state,
                queue: [action.id, ...state.queue],
                sent: state.sent.filter((id) => id !== action.id),
            };
        }
        case "reviewSkipped":
            return { ...state, skipped: [] };
    }
}
