import { describe, expect, it } from "vitest";
import { ADMIN_PAGE_SIZE, clampPage, getPageCount, getPageRange, getPageWindow, paginate } from "./pagination";

describe("pagination helpers", () => {
    it("uses 50 rows per page", () => {
        expect(ADMIN_PAGE_SIZE).toBe(50);
    });

    it("computes page counts", () => {
        expect(getPageCount(0)).toBe(1);
        expect(getPageCount(50)).toBe(1);
        expect(getPageCount(51)).toBe(2);
        expect(getPageCount(812)).toBe(17);
    });

    it("clamps pages into range", () => {
        expect(clampPage(0, 100)).toBe(1);
        expect(clampPage(-3, 100)).toBe(1);
        expect(clampPage(9, 100)).toBe(2);
        expect(clampPage(3, 0)).toBe(1);
        expect(clampPage(Number.NaN, 100)).toBe(1);
    });

    it("computes display ranges", () => {
        expect(getPageRange(1, 812)).toMatchObject({ start: 1, end: 50, sliceStart: 0, sliceEnd: 50 });
        expect(getPageRange(17, 812)).toMatchObject({ start: 801, end: 812 });
        expect(getPageRange(1, 0)).toMatchObject({ start: 0, end: 0 });
        expect(getPageRange(99, 60)).toMatchObject({ start: 51, end: 60 });
    });

    it("slices items", () => {
        const items = Array.from({ length: 120 }, (_, i) => i);
        expect(paginate(items, 1)).toHaveLength(50);
        expect(paginate(items, 3)).toEqual(items.slice(100));
    });

    it("builds a page window with ellipses", () => {
        expect(getPageWindow(1, 1)).toEqual([1]);
        expect(getPageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
        expect(getPageWindow(1, 17)).toEqual([1, 2, "ellipsis-end", 17]);
        expect(getPageWindow(5, 17)).toEqual([1, "ellipsis-start", 4, 5, 6, "ellipsis-end", 17]);
        expect(getPageWindow(17, 17)).toEqual([1, "ellipsis-start", 16, 17]);
        expect(getPageWindow(4, 17)).toEqual([1, 2, 3, 4, 5, "ellipsis-end", 17]);
    });
});
