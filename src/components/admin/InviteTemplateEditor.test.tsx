import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { getTemplatePlaceholders } from "../../lib/invitePlaceholders";
import { InviteTemplateEditor } from "./InviteTemplateEditor";

function Harness({ initial }: { initial: string }) {
    const [value, setValue] = useState(initial);
    return (
        <InviteTemplateEditor
            label="Template"
            value={value}
            onChange={setValue}
            placeholders={getTemplatePlaceholders("{lunchDetails}")}
            error={value.trim() ? null : "The message is empty."}
        />
    );
}

describe("InviteTemplateEditor", () => {
    it("inserts a placeholder at the cursor", () => {
        render(<Harness initial="Dear , welcome" />);
        const textarea = screen.getByLabelText("Template") as HTMLTextAreaElement;
        textarea.focus();
        textarea.setSelectionRange(5, 5);

        fireEvent.click(screen.getByRole("button", { name: "Invite name" }));

        expect(textarea.value).toBe("Dear {inviteName}, welcome");
    });

    it("announces an empty message", () => {
        render(<Harness initial="x" />);

        fireEvent.change(screen.getByLabelText("Template"), { target: { value: "  " } });

        expect(screen.getByRole("alert")).toHaveTextContent("The message is empty.");
        expect(screen.getByLabelText("Template")).toHaveAttribute("aria-invalid", "true");
    });

    it("offers every placeholder as a button", () => {
        render(<Harness initial="x" />);

        for (const name of ["Invite name", "RSVP deadline", "Invite link", "Password", "Event details"]) {
            expect(screen.getByRole("button", { name })).toBeInTheDocument();
        }
    });
});
