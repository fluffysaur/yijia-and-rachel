import { dinnerMealOptions, getInviteName, type InviteGroup } from "../types/rsvp";

/** Label for invites that have no category yet; it sorts last and is never offered as a category to pick. */
export const noCategoryLabel = "No category";

/** An admin-entered category, cleaned like the server does (no commas, single spaces); null means none. */
export function cleanCategoryInput(value: string | null | undefined): string | null {
    const name = String(value ?? "")
        .replace(/,/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 100);
    return name || null;
}

export type CategorySection<T extends InviteGroup> = {
    category: string | null;
    label: string;
    rows: T[];
};

function compareCategories(a: string | null, b: string | null) {
    if (a === b) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return a.localeCompare(b);
}

/** Categories alphabetical, "No category" last; invites in their manual order. */
export function orderInvites<T extends InviteGroup>(rows: T[]): T[] {
    return [...rows].sort(
        (a, b) =>
            compareCategories(a.category ?? null, b.category ?? null) ||
            (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
            getInviteName(a).localeCompare(getInviteName(b)),
    );
}

/** Sections in display order. `emptyCategories` keep a section visible while it has no invites. */
export function groupByCategory<T extends InviteGroup>(
    rows: T[],
    emptyCategories: string[] = [],
): CategorySection<T>[] {
    const sections = new Map<string | null, T[]>();
    for (const row of orderInvites(rows)) {
        const key = row.category ?? null;
        sections.set(key, [...(sections.get(key) ?? []), row]);
    }
    for (const category of emptyCategories) {
        if (!sections.has(category)) sections.set(category, []);
    }
    return [...sections.entries()]
        .sort(([a], [b]) => compareCategories(a, b))
        .map(([category, sectionRows]) => ({ category, label: category ?? noCategoryLabel, rows: sectionRows }));
}

/** Existing category names for autocomplete. */
export function listCategories(rows: InviteGroup[], extra: string[] = []): string[] {
    const names = new Set<string>(extra);
    for (const row of rows) if (row.category) names.add(row.category);
    return [...names].sort((a, b) => a.localeCompare(b));
}

/**
 * Where `id` lands when dropped before `beforeId` (or last) in `category`: a 0-based position among
 * that category's other invites, the same meaning as the server's `position`. Before itself means where it is now.
 */
export function positionFor(rows: InviteGroup[], id: string, category: string | null, beforeId: string | null): number {
    const others = orderInvites(rows).filter((row) => row.id !== id && (row.category ?? null) === category);
    if (beforeId === null) return others.length;
    if (beforeId === id) return currentPosition(rows, id);
    const index = others.findIndex((row) => row.id === beforeId);
    return index === -1 ? others.length : index;
}

/** Where `id` sits now: its 0-based position among its own category's invites, the value that puts it back there. */
export function currentPosition(rows: InviteGroup[], id: string): number {
    const moving = rows.find((row) => row.id === id);
    if (!moving) return 0;
    const category = moving.category ?? null;
    return orderInvites(rows)
        .filter((row) => (row.category ?? null) === category)
        .findIndex((row) => row.id === id);
}

/** The rows after moving `id` to `position` of `category`; renumbers only that category, like the server. */
export function applyMove<T extends InviteGroup>(rows: T[], id: string, category: string | null, position: number): T[] {
    const moving = rows.find((row) => row.id === id);
    if (!moving) return rows;
    const others = orderInvites(rows).filter((row) => row.id !== id && (row.category ?? null) === category);
    const at = Math.min(Math.max(position, 0), others.length);
    const ordered = [...others.slice(0, at), moving, ...others.slice(at)];
    const numbers = new Map(ordered.map((row, index) => [row.id, index]));
    return rows.map((row) =>
        numbers.has(row.id) ? { ...row, category, sortOrder: numbers.get(row.id) as number } : row,
    );
}

/**
 * The invite one step up or down (crossing into the neighbouring category at the ends), for keyboard reordering.
 * With `withinCategory` a step past the end of the invite's own category does nothing, so a category filter never
 * moves an invite out of the list being shown.
 */
export function stepTarget(
    rows: InviteGroup[],
    id: string,
    direction: -1 | 1,
    withinCategory = false,
): { category: string | null; position: number } | null {
    const ordered = orderInvites(rows);
    const index = ordered.findIndex((row) => row.id === id);
    if (index === -1) return null;
    const neighbour = ordered[index + direction];
    if (!neighbour) return null;
    const category = ordered[index].category ?? null;
    if ((neighbour.category ?? null) === category) {
        const same = ordered.filter((row) => row.id !== id && (row.category ?? null) === category);
        return { category, position: same.findIndex((row) => row.id === neighbour.id) + (direction === 1 ? 1 : 0) };
    }
    if (withinCategory) return null;
    // At the edge of a category: join the neighbouring one at its near end.
    const nextCategory = neighbour.category ?? null;
    return { category: nextCategory, position: direction === 1 ? 0 : ordered.filter((row) => (row.category ?? null) === nextCategory).length };
}

function pluralize(count: number, one: string, many: string) {
    return `${count} ${count === 1 ? one : many}`;
}

/** "4 guests, 2 children": every person on the invite, then how many of them are children. */
export function inviteSummary(invite: Pick<InviteGroup, "guests">): string {
    const children = invite.guests.filter((guest) => guest.slotType === "child").length;
    const parts = [pluralize(invite.guests.length, "guest", "guests")];
    if (children > 0) parts.push(pluralize(children, "child", "children"));
    return parts.join(", ");
}

/** True when the people on an invite are not all invited to the same events. */
export function isMixedInvite(invite: Pick<InviteGroup, "guests">): boolean {
    const kinds = new Set(invite.guests.map((guest) => `${guest.churchInvited}:${guest.dinnerInvited}`));
    return kinds.size > 1;
}

/** True when a +1 or child slot holds a reply: attending an event, a name, a non-default meal or dietary data. */
export function slotHasReply(guest: {
    churchAttending: boolean;
    dinnerAttending: boolean;
    customName?: string | null;
    dinnerMeal: string;
    dietaryPreference: string;
}): boolean {
    return Boolean(
        guest.churchAttending ||
            guest.dinnerAttending ||
            guest.customName?.trim() ||
            guest.dietaryPreference.trim() ||
            guest.dinnerMeal !== dinnerMealOptions[0],
    );
}

/** Short table label for a narrow column: "Table 2" becomes "T2", other names keep their first three characters. */
export function shortTableName(name: string | null | undefined) {
    if (!name) return null;
    const match = /^table\s*(\S+)$/i.exec(name.trim());
    return match ? `T${match[1]}` : name.trim().slice(0, 3);
}
