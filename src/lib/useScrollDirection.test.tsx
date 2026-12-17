import { describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { useScrollHidden } from "./useScrollDirection";

function Probe({ enabled = true }: { enabled?: boolean }) {
    const ref = useRef<HTMLDivElement | null>(null);
    const hidden = useScrollHidden(ref, enabled);
    return (
        <div ref={ref} data-testid="scroller" data-hidden={hidden}>
            content
        </div>
    );
}

function scrollTo(element: HTMLElement, top: number) {
    act(() => {
        element.scrollTop = top;
        element.dispatchEvent(new Event("scroll"));
    });
}

describe("useScrollHidden", () => {
    it("hides on scroll down and returns after scrolling up about 24px", () => {
        render(<Probe />);
        const scroller = screen.getByTestId("scroller");
        expect(scroller.dataset.hidden).toBe("false");

        scrollTo(scroller, 80);
        expect(scroller.dataset.hidden).toBe("true");

        scrollTo(scroller, 70);
        expect(scroller.dataset.hidden).toBe("true");

        scrollTo(scroller, 50);
        expect(scroller.dataset.hidden).toBe("false");
    });

    it("resets the upward travel when scrolling down again", () => {
        render(<Probe />);
        const scroller = screen.getByTestId("scroller");
        scrollTo(scroller, 100);
        scrollTo(scroller, 90);
        scrollTo(scroller, 110);
        scrollTo(scroller, 100);
        expect(scroller.dataset.hidden).toBe("true");
    });

    it("returns at the top of the list", () => {
        render(<Probe />);
        const scroller = screen.getByTestId("scroller");
        scrollTo(scroller, 40);
        scrollTo(scroller, 0);
        expect(scroller.dataset.hidden).toBe("false");
    });

    it("never hides while disabled", () => {
        render(<Probe enabled={false} />);
        const scroller = screen.getByTestId("scroller");
        scrollTo(scroller, 200);
        expect(scroller.dataset.hidden).toBe("false");
    });
});
