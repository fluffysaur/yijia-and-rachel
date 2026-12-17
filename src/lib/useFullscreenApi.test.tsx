import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { useRef } from "react";
import { useFullscreenApi } from "./useFullscreenApi";

function Probe({ active, onExit }: { active: boolean; onExit: () => void }) {
    const ref = useRef<HTMLDivElement | null>(null);
    useFullscreenApi(ref, active, onExit);
    return <div ref={ref} data-testid="target" />;
}

let fullscreenElement: Element | null = null;

describe("useFullscreenApi", () => {
    const requestFullscreen = vi.fn();
    const exitFullscreen = vi.fn();

    beforeEach(() => {
        fullscreenElement = null;
        requestFullscreen.mockReset().mockImplementation(() => {
            fullscreenElement = document.body;
            return Promise.resolve();
        });
        exitFullscreen.mockReset().mockImplementation(() => {
            fullscreenElement = null;
            return Promise.resolve();
        });
        Object.defineProperty(Element.prototype, "requestFullscreen", {
            configurable: true,
            writable: true,
            value: requestFullscreen,
        });
        Object.defineProperty(document, "exitFullscreen", {
            configurable: true,
            writable: true,
            value: exitFullscreen,
        });
        Object.defineProperty(document, "fullscreenElement", {
            configurable: true,
            get: () => fullscreenElement,
        });
    });

    afterEach(() => {
        Reflect.deleteProperty(Element.prototype, "requestFullscreen");
        Reflect.deleteProperty(document, "exitFullscreen");
        Reflect.deleteProperty(document, "fullscreenElement");
    });

    it("requests fullscreen on the target when active and exits on cleanup", () => {
        const view = render(<Probe active onExit={vi.fn()} />);
        expect(requestFullscreen).toHaveBeenCalledTimes(1);
        expect(requestFullscreen.mock.contexts[0]).toBe(view.getByTestId("target"));

        view.rerender(<Probe active={false} onExit={vi.fn()} />);
        expect(exitFullscreen).toHaveBeenCalledTimes(1);
    });

    it("does nothing while inactive", () => {
        render(<Probe active={false} onExit={vi.fn()} />);
        expect(requestFullscreen).not.toHaveBeenCalled();
        expect(exitFullscreen).not.toHaveBeenCalled();
    });

    it("reports a native exit through fullscreenchange", () => {
        const onExit = vi.fn();
        render(<Probe active onExit={onExit} />);

        document.dispatchEvent(new Event("fullscreenchange"));
        expect(onExit).not.toHaveBeenCalled();

        fullscreenElement = null;
        document.dispatchEvent(new Event("fullscreenchange"));
        expect(onExit).toHaveBeenCalledTimes(1);
    });

    it("does not call exitFullscreen on cleanup when the browser already left fullscreen", () => {
        const view = render(<Probe active onExit={vi.fn()} />);
        fullscreenElement = null;
        view.unmount();
        expect(exitFullscreen).not.toHaveBeenCalled();
    });

    it("keeps the CSS fallback when the request is rejected", async () => {
        requestFullscreen.mockImplementation(() => Promise.reject(new Error("denied")));
        const onExit = vi.fn();
        render(<Probe active onExit={onExit} />);
        await Promise.resolve();
        expect(onExit).not.toHaveBeenCalled();
    });

    it("keeps the CSS fallback when the API is unsupported", () => {
        Reflect.deleteProperty(Element.prototype, "requestFullscreen");
        const onExit = vi.fn();
        const view = render(<Probe active onExit={onExit} />);
        view.unmount();
        expect(onExit).not.toHaveBeenCalled();
        expect(exitFullscreen).not.toHaveBeenCalled();
    });
});
