import { useEffect, useMemo, useState } from "react";
import { ADMIN_PAGE_SIZE, clampPage, getPageCount, getPageRange } from "./pagination";

/**
 * Client-side pagination over an already-filtered list. The page resets to 1 whenever any
 * value in `resetKeys` changes, and is clamped when the list shrinks.
 */
export function usePagination<T>(items: readonly T[], resetKeys: readonly unknown[], pageSize = ADMIN_PAGE_SIZE) {
    const [requestedPage, setPage] = useState(1);
    const resetSignature = JSON.stringify(resetKeys);

    useEffect(() => {
        setPage(1);
    }, [resetSignature]);

    const total = items.length;
    const page = clampPage(requestedPage, total, pageSize);
    const pageCount = getPageCount(total, pageSize);
    const range = getPageRange(page, total, pageSize);
    const pageItems = useMemo(
        () => items.slice(range.sliceStart, range.sliceEnd),
        [items, range.sliceStart, range.sliceEnd],
    );

    return { page, pageCount, total, start: range.start, end: range.end, pageItems, setPage };
}
