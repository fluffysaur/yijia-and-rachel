import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

/** Where a dragged invite would land: in `category`, before invite `beforeId` (null = at the end). */
export type DropMark = { category: string | null; beforeId: string | null };

/**
 * Pointer-based drag for invite rows and up/down arrow keys on the handle (no drag library). Rows carry
 * `data-invite-row`, `data-category-key` and `data-next-id`; a section's body carries `data-drop-category`
 * so an empty section or the space below the last row can be dropped on (`data-drop-before` names the invite
 * that follows the section's last row when later rows sit on another page). A category on the rail carries
 * `data-rail-category` and takes the invite at the end of that category.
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

    const updateMark = (next: DropMark | null) => {
        markRef.current = next;
        setMark(next);
    };

    const findMark = (id: string, x: number, y: number): DropMark | null => {
        const target = document.elementFromPoint(x, y);
        const rail = target?.closest<HTMLElement>("[data-rail-category]");
        if (rail) return { category: rail.dataset.railCategory || null, beforeId: null };
        const rowEl = target?.closest<HTMLElement>("[data-invite-row]");
        if (rowEl && rowEl.dataset.inviteRow !== id) {
            const category = rowEl.dataset.categoryKey || null;
            const rect = rowEl.getBoundingClientRect();
            const before = y < rect.top + rect.height / 2;
            return { category, beforeId: before ? (rowEl.dataset.inviteRow ?? null) : rowEl.dataset.nextId || null };
        }
        if (rowEl) return markRef.current;
        const zone = target?.closest<HTMLElement>("[data-drop-category]");
        if (zone) return { category: zone.dataset.dropCategory || null, beforeId: zone.dataset.dropBefore || null };
        return null;
    };

    const handleProps = (id: string) => ({
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
            if (!enabled || (event.pointerType === "mouse" && event.button !== 0)) return;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            setDraggingId(id);
        },
        onPointerMove: (event: PointerEvent<HTMLElement>) => {
            if (draggingId !== id) return;
            updateMark(findMark(id, event.clientX, event.clientY));
        },
        onPointerUp: () => {
            if (draggingId !== id) return;
            const drop = markRef.current;
            setDraggingId(null);
            updateMark(null);
            if (drop) onDrop(id, drop);
        },
        onPointerCancel: () => {
            setDraggingId(null);
            updateMark(null);
        },
        onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
            if (!enabled) return;
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                event.preventDefault();
                onStep(id, event.key === "ArrowUp" ? -1 : 1);
            }
        },
    });

    return { draggingId, mark, handleProps };
}
