import { describe, expect, it } from "vitest";
import { fallbackSiteUrl, resolveSiteUrl } from "./siteUrl";

describe("resolveSiteUrl", () => {
    it("falls back when unset or blank", () => {
        expect(resolveSiteUrl(undefined)).toBe(fallbackSiteUrl);
        expect(resolveSiteUrl("  ")).toBe(fallbackSiteUrl);
    });

    it("adds https to a bare host and drops trailing slashes", () => {
        expect(resolveSiteUrl("wedding.example.test")).toBe("https://wedding.example.test");
        expect(resolveSiteUrl("https://wedding.example.test//")).toBe("https://wedding.example.test");
    });
});
