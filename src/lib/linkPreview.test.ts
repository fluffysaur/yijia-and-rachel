import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(resolve(process.cwd(), file), "utf8");

function meta(html: string, key: string) {
    const match = html.match(new RegExp(`<meta\\s+(?:property|name)="${key}"\\s+content="([^"]*)"`));
    return match?.[1] ?? null;
}

const decode = (value: string | null) => value?.replaceAll("&#39;", "'").replaceAll("&amp;", "&") ?? null;

describe("invite link preview", () => {
    const index = read("index.html");
    const invite = read("invite.html");

    it("gives /invite the closed-envelope preview", () => {
        expect(decode(meta(invite, "og:title"))).toBe("You're invited to Yi Jia & Rachel's wedding");
        expect(decode(meta(invite, "twitter:title"))).toBe("You're invited to Yi Jia & Rachel's wedding");
        expect(meta(invite, "og:description")).toBe("19 June 2027. Tap to open your invitation.");
        expect(meta(invite, "og:image")).toBe("__SITE_URL__/og-invite.jpg");
        expect(meta(invite, "twitter:image")).toBe("__SITE_URL__/og-invite.jpg");
    });

    it("uses no middle dots in either preview", () => {
        const head = (html: string) => html.slice(0, html.indexOf("<body>"));
        expect(head(invite)).not.toContain("·");
        expect(head(index)).not.toContain("·");
    });

    it("sets no og:url, so tapping the preview keeps the #password", () => {
        // Telegram opens og:url when the preview card is tapped, and that URL has no hash.
        expect(meta(invite, "og:url")).toBeNull();
    });

    it("keeps the hero photo for the plain site address", () => {
        expect(decode(meta(index, "og:title"))).toBe("Yi Jia & Rachel");
        expect(meta(index, "og:image")).toBe("__SITE_URL__/og-image.jpg");
    });

    it("loads the same app as the home page", () => {
        const body = (html: string) => html.slice(html.indexOf("<body>"));
        expect(body(invite)).toBe(body(index));
        expect(invite).toContain("<title>Yi Jia & Rachel</title>");
    });

    it("is served at /invite before the catch-all rewrite", () => {
        const { rewrites } = JSON.parse(read("vercel.json")) as { rewrites: { source: string; destination: string }[] };
        expect(rewrites[0]).toEqual({ source: "/invite", destination: "/invite.html" });
        expect(rewrites.at(-1)?.destination).toBe("/");
    });
});
