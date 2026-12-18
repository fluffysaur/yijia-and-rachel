import { describe, expect, it } from "vitest";
import { buildShareUrl } from "./inviteSend";

describe("buildShareUrl", () => {
    it("fills the WhatsApp share page with the encoded message", () => {
        expect(buildShareUrl("whatsapp", "Hi & bye\nline", "https://example.com/invite#abc")).toBe(
            "https://wa.me/?text=Hi%20%26%20bye%0Aline",
        );
    });

    it("gives Telegram the link and the message as separate fields", () => {
        expect(buildShareUrl("telegram", "Hi there", "https://example.com/invite#abc")).toBe(
            "https://t.me/share/url?url=https%3A%2F%2Fexample.com%2Finvite%23abc&text=Hi%20there",
        );
    });
});
