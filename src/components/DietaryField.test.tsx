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

describe("DietaryField", () => {
    it("toggles chips and combines them with other text", () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole("button", { name: "Halal" }));
        fireEvent.click(screen.getByRole("button", { name: "Vegan" }));
        fireEvent.change(screen.getByPlaceholderText("Other (e.g. no shellfish)"), {
            target: { value: "no shellfish" },
        });

        expect(screen.getByRole("button", { name: "Halal" })).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByTestId("value")).toHaveTextContent("Vegan, Halal; no shellfish");

        fireEvent.click(screen.getByRole("button", { name: "Vegan" }));
        expect(screen.getByTestId("value")).toHaveTextContent("Halal; no shellfish");
    });

    it("restores chips and other text from a saved value", () => {
        render(<Harness initial="Kosher; no pork" />);
        expect(screen.getByRole("button", { name: "Kosher" })).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByRole("button", { name: "Vegan" })).toHaveAttribute("aria-pressed", "false");
        expect(screen.getByPlaceholderText("Other (e.g. no shellfish)")).toHaveValue("no pork");
    });
});
