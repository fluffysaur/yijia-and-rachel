import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AdminInlineStatus } from "./AdminInlineStatus";

describe("AdminInlineStatus", () => {
    it("announces success politely as a status", () => {
        render(<AdminInlineStatus variant="success">Saved.</AdminInlineStatus>);
        expect(screen.getByRole("status")).toHaveTextContent("Saved.");
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("announces errors as an alert", () => {
        render(<AdminInlineStatus variant="error">Unable to save.</AdminInlineStatus>);
        expect(screen.getByRole("alert")).toHaveTextContent("Unable to save.");
    });
});
