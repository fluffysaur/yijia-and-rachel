import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DietaryField } from "./DietaryField";

function Harness({ initial = "" }: { initial?: string }) {
    const [value, setValue] = useState(initial);
    return (
        <>
            <DietaryField guestId="g1" value={value} onChange={setValue} />
            <output data-testid="value">{value}</output>
        </>
    );
}

// getByRole walks the accessibility tree for every chip, which is slow in jsdom under load.
const chip = (name: string) => screen.getByText(name, { selector: "button" });

describe("DietaryField", () => {
    it("toggles chips and combines them with other text", () => {
        render(<Harness />);
        fireEvent.click(chip("Halal"));
        fireEvent.click(chip("Vegan"));
        fireEvent.change(screen.getByPlaceholderText("Other (e.g. no shellfish)"), {
            target: { value: "no shellfish" },
        });

        expect(chip("Halal")).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByTestId("value")).toHaveTextContent("Vegan, Halal; no shellfish");

        fireEvent.click(chip("Vegan"));
        expect(screen.getByTestId("value")).toHaveTextContent("Halal; no shellfish");
    });

    it("restores chips and other text from a saved value", () => {
        render(<Harness initial="Kosher; no pork" />);
        expect(chip("Kosher")).toHaveAttribute("aria-pressed", "true");
        expect(chip("Vegan")).toHaveAttribute("aria-pressed", "false");
        expect(screen.getByPlaceholderText("Other (e.g. no shellfish)")).toHaveValue("no pork");
    });
});
