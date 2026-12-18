import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REMOVE_UNDO_MS, useDelayedInviteRemoval } from "./useDelayedInviteRemoval";

const deleteMock = vi.fn();
vi.mock("../../lib/rsvpRepository", () => ({
    deleteAdminInvite: (...args: unknown[]) => deleteMock(...args),
}));

function setup() {
    const onRemoved = vi.fn();
    const onFailed = vi.fn();
    const hook = renderHook(() => useDelayedInviteRemoval({ onRemoved, onFailed }));
    return { ...hook, onRemoved, onFailed };
}

describe("useDelayedInviteRemoval", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        deleteMock.mockReset();
        deleteMock.mockResolvedValue(undefined);
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("hides the invite at once and sends the delete only when the window ends", async () => {
        const { result, onRemoved } = setup();
        act(() => result.current.schedule({ id: "i1", name: "Alpha" }));
        expect(result.current.hiddenIds.has("i1")).toBe(true);
        expect(result.current.pending).toEqual({ id: "i1", name: "Alpha" });
        await act(async () => {
            await vi.advanceTimersByTimeAsync(REMOVE_UNDO_MS - 1);
        });
        expect(deleteMock).not.toHaveBeenCalled();
        await act(async () => {
            await vi.advanceTimersByTimeAsync(1);
        });
        expect(deleteMock).toHaveBeenCalledWith("i1", { keepalive: false });
        expect(onRemoved).toHaveBeenCalled();
        expect(result.current.hiddenIds.size).toBe(0);
        expect(result.current.pending).toBeNull();
    });

    it("undo brings the row back and never sends the delete", async () => {
        const { result } = setup();
        act(() => result.current.schedule({ id: "i1", name: "Alpha" }));
        act(() => result.current.undo());
        expect(result.current.hiddenIds.size).toBe(0);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(REMOVE_UNDO_MS * 2);
        });
        expect(deleteMock).not.toHaveBeenCalled();
    });

    it("sends the delete right away, with keepalive, when the page is hidden", async () => {
        const { result } = setup();
        act(() => result.current.schedule({ id: "i1", name: "Alpha" }));
        await act(async () => {
            window.dispatchEvent(new Event("pagehide"));
        });
        expect(deleteMock).toHaveBeenCalledWith("i1", { keepalive: true });
    });

    it("sends the first delete when a second removal starts", async () => {
        const { result } = setup();
        act(() => result.current.schedule({ id: "i1", name: "Alpha" }));
        await act(async () => {
            result.current.schedule({ id: "i2", name: "Bravo" });
        });
        expect(deleteMock).toHaveBeenCalledWith("i1", { keepalive: false });
        expect(result.current.pending).toEqual({ id: "i2", name: "Bravo" });
    });

    it("brings the row back and reports the error when the delete fails", async () => {
        deleteMock.mockRejectedValueOnce(new Error("Nope."));
        const { result, onFailed } = setup();
        act(() => result.current.schedule({ id: "i1", name: "Alpha" }));
        await act(async () => {
            await vi.advanceTimersByTimeAsync(REMOVE_UNDO_MS);
        });
        expect(onFailed).toHaveBeenCalledWith("Nope.");
        expect(result.current.hiddenIds.size).toBe(0);
    });
});
