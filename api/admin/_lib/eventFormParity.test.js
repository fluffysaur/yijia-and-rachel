import { describe, expect, it } from "vitest";
import { demoDinnerEvent } from "../../../src/data/demo.ts";
import { draftFromEvent, isGoogleMapsLink, valueFromDraft } from "../../../src/lib/eventForm.ts";
import { isGoogleMapsLink as serverIsGoogleMapsLink, prepareEventForSave } from "./siteContent.js";

// The browser works out the map links and checks the same rules as the API, so what the editor shows is what gets saved.
describe("event form matches the server", () => {
    it("builds the same map links and values as the API", () => {
        const draft = { ...draftFromEvent(demoDinnerEvent), mapLink: "", venueName: "Hall & Garden", address: "1 Example St #02-01" };
        const mine = valueFromDraft(draft, "dinner");
        const server = prepareEventForSave("dinner", mine);
        expect(server.ok).toBe(true);
        expect(server.value).toEqual(mine);
    });

    it("agrees on which links are Google Maps links", () => {
        for (const url of [
            "https://maps.app.goo.gl/AbC123",
            "https://www.google.com/maps/place/Somewhere",
            "https://maps.google.com/?q=x",
            "https://goo.gl/maps/abc",
            "http://maps.app.goo.gl/x",
            "https://google.com.evil.test/maps",
            "https://example.com",
            "not a url",
        ]) {
            expect(serverIsGoogleMapsLink(url), url).toBe(isGoogleMapsLink(url));
        }
    });
});
