import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

/** Where a dragged invite would land: in `category`, before invite `beforeId` (null = at the end). */
export type DropMark = { category: string | null; beforeId: string | null };

/** How far (px) the pointer must travel before a press becomes a drag, so a plain click still clicks. */
const DRAG_THRESHOLD = 4;

/**
 * Pointer-based drag for a whole invite row, and up/down arrow keys on anything focused inside it (no drag library). Rows carry
 * `data-invite-row`, `data-category-key` and `data-next-id`; a section's body carries `data-drop-category`
 * so an empty section or the space below the last row can be dropped on (`data-drop-before` names the invite
 * that follows the section's last row when later rows sit on another page). A category on the rail carries
 * `data-rail-category` and takes the invite at the end of that category. The line showing the drop carries
 * `data-drop-line`.
 */
export function useInviteDrag({
    enabled,
    onDrop,
    onStep,
}: {
    enabled: boolean;
    onDrop: (id: string, mark: DropMark) => void;
    onStep: (id: string, direction: -1 | 1) => void;
}) {
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [mark, setMark] = useState<DropMark | null>(null);
    const markRef = useRef<DropMark | null>(null);
    const draggingRef = useRef<string | null>(null);
    const pointerRef = useRef({ x: 0, y: 0 });

    const updateMark = (next: DropMark | null) => {
        const current = markRef.current;
        if (next?.category === current?.category && next?.beforeId === current?.beforeId) return;
        markRef.current = next;
        setMark(next);
    };

    const findMark = (id: string, x: number, y: number): DropMark | null => {
        const target = document.elementFromPoint(x, y);
        // The line opens up under the pointer, so pointing at it means the place it already shows.
        if (target?.closest("[data-drop-line]")) return markRef.current;
        const rail = target?.closest<HTMLElement>("[data-rail-category]");
        if (rail) return { category: rail.dataset.railCategory || null, beforeId: null };
        const rowEl = target?.closest<HTMLElement>("[data-invite-row]");
        if (rowEl && rowEl.dataset.inviteRow !== id) {
            const category = rowEl.dataset.categoryKey || null;
            const rect = rowEl.getBoundingClientRect();
            const before = y < rect.top + rect.height / 2;
            return { category, beforeId: before ? (rowEl.dataset.inviteRow ?? null) : rowEl.dataset.nextId || null };
        }
        // Over the dragged invite itself: it stays where it is.
        if (rowEl) return null;
        const zone = target?.closest<HTMLElement>("[data-drop-category]");
        if (zone) return { category: zone.dataset.dropCategory || null, beforeId: zone.dataset.dropBefore || null };
        return null;
    };

    // A layout effect: with useEffect, a drop made as soon as a changed list shows would be placed by the old rows.
    const onDropRef = useRef(onDrop);
    useLayoutEffect(() => {
        onDropRef.current = onDrop;
    });

    const refreshMark = () => {
        const id = draggingRef.current;
        if (id) updateMark(findMark(id, pointerRef.current.x, pointerRef.current.y));
    };
    // The rows can change or scroll under a pointer held still, so the mark is worked out again after every render.
    useLayoutEffect(refreshMark);

    /** Follows the pointer on the window once pressed, so a fast drag that leaves the row is still tracked. */
    const startTracking = (id: string, startX: number, startY: number) => {
        const move = (event: globalThis.PointerEvent) => {
            if (draggingRef.current !== id) {
                if (Math.hypot(event.clientX - startX, event.clientY - startY) < DRAG_THRESHOLD) return;
                draggingRef.current = id;
                setDraggingId(id);
            }
            pointerRef.current = { x: event.clientX, y: event.clientY };
            refreshMark();
        };
        const stop = (drop: boolean) => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
            window.removeEventListener("pointercancel", cancel);
            window.removeEventListener("scroll", refreshMark, true);
            const dropMark = markRef.current;
            const wasDragging = draggingRef.current === id;
            draggingRef.current = null;
            setDraggingId(null);
            updateMark(null);
            if (wasDragging) {
                // The click that ends a drag must not also expand the row it started on.
                const swallow = (event: MouseEvent) => event.stopPropagation();
                window.addEventListener("click", swallow, true);
                window.setTimeout(() => window.removeEventListener("click", swallow, true), 0);
            }
            if (drop && wasDragging && dropMark) onDropRef.current(id, dropMark);
        };
        const up = () => stop(true);
        const cancel = () => stop(false);
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", cancel);
        window.addEventListener("scroll", refreshMark, true);
    };

    const handleProps = (id: string) => ({
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
            if (!enabled || (event.pointerType === "mouse" && event.button !== 0)) return;
            // Typing and ticking inside a row must not start a drag.
            if ((event.target as HTMLElement).closest?.("input, select, textarea")) return;
            startTracking(id, event.clientX, event.clientY);
        },
        onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
            if (!enabled) return;
            if ((event.target as HTMLElement).closest("input, select, textarea")) return;
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                event.preventDefault();
                onStep(id, event.key === "ArrowUp" ? -1 : 1);
            }
        },
    });

    return { draggingId, mark, handleProps };
}
