export const ADMIN_PAGE_SIZE = 50;

export type PageItem = number | "ellipsis-start" | "ellipsis-end";

export function getPageCount(total: number, pageSize: number = ADMIN_PAGE_SIZE): number {
    if (total <= 0 || pageSize <= 0) return 1;
    return Math.ceil(total / pageSize);
}

/** Clamps a 1-based page number into the valid range for the given total. */
export function clampPage(page: number, total: number, pageSize: number = ADMIN_PAGE_SIZE): number {
    const count = getPageCount(total, pageSize);
    if (!Number.isFinite(page)) return 1;
    return Math.min(Math.max(Math.trunc(page), 1), count);
}

/** Returns the 1-based inclusive display range and 0-based slice bounds for a page. */
export function getPageRange(page: number, total: number, pageSize: number = ADMIN_PAGE_SIZE) {
    if (total <= 0) return { start: 0, end: 0, sliceStart: 0, sliceEnd: 0 };
    const current = clampPage(page, total, pageSize);
    const sliceStart = (current - 1) * pageSize;
    const sliceEnd = Math.min(sliceStart + pageSize, total);
    return { start: sliceStart + 1, end: sliceEnd, sliceStart, sliceEnd };
}

export function paginate<T>(items: readonly T[], page: number, pageSize: number = ADMIN_PAGE_SIZE): T[] {
    const { sliceStart, sliceEnd } = getPageRange(page, items.length, pageSize);
    return items.slice(sliceStart, sliceEnd);
}

/**
 * Compact page list: always first and last page, plus `siblings` pages either side of the
 * current one, with ellipses standing in for skipped runs (a single skipped page is shown).
 */
export function getPageWindow(current: number, pageCount: number, siblings = 1): PageItem[] {
    if (pageCount <= 1) return [1];
    const page = Math.min(Math.max(current, 1), pageCount);
    const maxFull = siblings * 2 + 5;
    if (pageCount <= maxFull) {
        return Array.from({ length: pageCount }, (_, index) => index + 1);
    }

    const left = Math.max(page - siblings, 2);
    const right = Math.min(page + siblings, pageCount - 1);
    const items: PageItem[] = [1];

    if (left > 2) {
        items.push(left === 3 ? 2 : "ellipsis-start");
    }
    for (let value = left; value <= right; value += 1) items.push(value);
    if (right < pageCount - 1) {
        items.push(right === pageCount - 2 ? pageCount - 1 : "ellipsis-end");
    }
    items.push(pageCount);
    return items;
}
