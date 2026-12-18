import type { AdminInviteRow } from "../components/admin/types";
import type { AdminSummary } from "../types/rsvp";
import { groupByCategory } from "./inviteList";
import { getInviteStatus } from "./inviteStatus";

/** The category the invites list is narrowed to; null shows every invite, `{ category: null }` is "No category". */
export type CategoryFilter = { category: string | null } | null;

export type CategoryStat = { category: string | null; label: string; count: number; replied: number };

/** One entry per category in display order (alphabetical, "No category" last) with its size and replied count. */
export function categoryStats(rows: AdminInviteRow[]): CategoryStat[] {
    return groupByCategory(rows).map((section) => ({
        category: section.category,
        label: section.label,
        count: section.rows.length,
        replied: section.rows.filter((row) => row.rsvp).length,
    }));
}

export function matchesCategory(row: Pick<AdminInviteRow, "category">, filter: CategoryFilter): boolean {
    return filter === null || (row.category ?? null) === filter.category;
}

export function categoryExists(stats: CategoryStat[], filter: CategoryFilter): boolean {
    return filter === null || stats.some((stat) => stat.category === filter.category);
}

export function isSameCategoryFilter(a: CategoryFilter, b: CategoryFilter): boolean {
    return a === null || b === null ? a === b : a.category === b.category;
}

export function categoryFilterLabel(stats: CategoryStat[], filter: CategoryFilter): string | null {
    if (filter === null) return null;
    return stats.find((stat) => stat.category === filter.category)?.label ?? null;
}

export type SummaryLine = { replied: number; total: number; church: number; dinner: number; notInvited: number; nameFixes: number };

/** The numbers on the one-line summary above the invites. */
export function summaryLine(summary: AdminSummary, rows: AdminInviteRow[]): SummaryLine {
    return {
        replied: summary.repliedGroups,
        total: summary.totalInviteGroups,
        church: summary.church.attending,
        dinner: summary.dinner.attending,
        nameFixes: summary.nameFixes ?? 0,
        notInvited: rows.filter((row) => getInviteStatus(row) === "notInvited").length,
    };
}

/** "Moved Alice & Bob to Family" for the notice after a category change. */
export function movedMessage(inviteName: string, categoryLabel: string): string {
    return `Moved ${inviteName} to ${categoryLabel}`;
}
