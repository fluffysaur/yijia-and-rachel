import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MonogramRing } from "./MonogramRing";

describe("MonogramRing", () => {
    it("is decoration, hidden from screen readers", () => {
        const { container } = render(<MonogramRing />);
        expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    });

    it("leaves the monogram out of the small ring, where it would be too fine to read", () => {
        const ring = (size: "sm" | "md" | "lg") =>
            render(<MonogramRing size={size} />).container.querySelector(".monogram-ring-initials");
        expect(ring("lg")).not.toBeNull();
        expect(ring("md")).not.toBeNull();
        expect(ring("sm")).toBeNull();
    });
});
