import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InviteMessagePreview } from "./InviteMessagePreview";

describe("InviteMessagePreview", () => {
    it("shows bold, italic and code segments and the optional media slot", () => {
        render(
            <InviteMessagePreview
                segments={[
                    { text: "Hello ", bold: false, italic: false, code: false },
                    { text: "Alex", bold: true, italic: false, code: false },
                    { text: " and ", bold: false, italic: false, code: false },
                    { text: "Sam", bold: false, italic: true, code: false },
                    { text: "pw-1", bold: false, italic: false, code: true },
                ]}
                media={<img alt="Invite" src="x.jpg" />}
            />,
        );

        expect(screen.getByText("Alex").tagName).toBe("STRONG");
        expect(screen.getByText("Sam").tagName).toBe("EM");
        expect(screen.getByText("pw-1").tagName).toBe("CODE");
        expect(screen.getByRole("img", { name: "Invite" })).toBeInTheDocument();
        expect(screen.getByRole("group", { name: "Invite message preview" })).toHaveTextContent("Hello Alex and Sampw-1");
    });
});
