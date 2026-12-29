import { afterEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../content/wedding";
import { demoDinnerEvent } from "../data/demo";
import { buildDemoContent, fetchSiteContent, parseSiteContent, SiteContentError } from "./siteContent";

const { id: _ceremonyId, ...ceremonyValue } = demoContent.ceremony;
const { id: _dinnerId, ...dinnerValue } = demoDinnerEvent;
void _ceremonyId;
void _dinnerId;

const stamp = (value: unknown, updatedBy: string | null = null) => ({ value, updatedAt: "2026-12-17T08:30:00+00:00", updatedBy });

function payload(withDinner = true) {
    return {
        sections: {
            hero: stamp(demoContent.hero, "Rachel"),
            story: stamp(demoContent.story),
            ceremony: stamp(ceremonyValue),
            ...(withDinner ? { dinner: stamp(dinnerValue) } : {}),
            faq: stamp({ items: demoContent.faq }),
            qa: stamp({ items: demoContent.qa }),
            contact: stamp(demoContent.contact),
        },
    };
}

describe("parseSiteContent", () => {
    it("builds the content, adding the event ids", () => {
        const { content } = parseSiteContent(payload());
        expect(content).toEqual({ ...demoContent, dinner: demoDinnerEvent });
        expect(content.ceremony.id).toBe("ceremony");
        expect(content.dinner?.id).toBe("dinner");
    });

    it("leaves dinner null when the server did not send it", () => {
        expect(parseSiteContent(payload(false)).content.dinner).toBeNull();
    });

    it("loads saved contact content with or without a title", () => {
        const legacy = parseSiteContent(payload());
        expect(legacy.content.contact).toEqual(demoContent.contact);
        const withoutTitle = payload();
        withoutTitle.sections.contact = stamp({ body: "Reach out anytime." });
        expect(parseSiteContent(withoutTitle).content.contact).toEqual({ title: "", body: "Reach out anytime." });
    });

    it("keeps who saved each section and when", () => {
        const { meta } = parseSiteContent(payload());
        expect(meta.hero).toEqual({ updatedAt: "2026-12-17T08:30:00+00:00", updatedBy: "Rachel" });
        expect(meta.story?.updatedBy).toBeNull();
    });

    it.each([
        ["no payload", null],
        ["no sections", {}],
        ["a missing section", (() => {
            const { faq: _faq, ...rest } = payload().sections;
            void _faq;
            return { sections: rest };
        })()],
        ["a section without updatedAt", { sections: { ...payload().sections, hero: { value: demoContent.hero } } }],
        ["a wrong field type", { sections: { ...payload().sections, hero: stamp({ headline: 1, body: "x" }) } }],
        ["a missing event field", { sections: { ...payload().sections, ceremony: stamp({ ...ceremonyValue, venueName: undefined }) } }],
        ["a dinner without its note", { sections: { ...payload().sections, dinner: stamp({ ...dinnerValue, rsvpNote: undefined }) } }],
        ["paragraphs that are not text", { sections: { ...payload().sections, story: stamp({ title: "T", paragraphs: [1] }) } }],
        ["items that are not questions", { sections: { ...payload().sections, qa: stamp({ items: ["x"] }) } }],
    ])("rejects %s", (_name, bad) => {
        expect(() => parseSiteContent(bad)).toThrow(SiteContentError);
    });
});

describe("fetchSiteContent", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("sends the session token and parses the answer", async () => {
        const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => payload() });
        vi.stubGlobal("fetch", fetchMock);
        const signal = new AbortController().signal;

        const { content } = await fetchSiteContent("session-token", signal);

        expect(content.hero.headline).toBe(demoContent.hero.headline);
        expect(fetchMock).toHaveBeenCalledWith("/api/content", { headers: { Authorization: "Bearer session-token" }, signal });
    });

    it("rejects on an error status, a network failure and bad JSON", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "x" }) }));
        await expect(fetchSiteContent("t")).rejects.toBeInstanceOf(SiteContentError);

        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
        await expect(fetchSiteContent("t")).rejects.toThrow("offline");

        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => Promise.reject(new Error("bad")) }));
        await expect(fetchSiteContent("t")).rejects.toBeInstanceOf(SiteContentError);
    });
});

describe("buildDemoContent", () => {
    it("adds the demo dinner only for dinner-level roles", () => {
        expect(buildDemoContent("lunch").dinner).toBeNull();
        expect(buildDemoContent(null).dinner).toBeNull();
        expect(buildDemoContent("full").dinner).toEqual(demoDinnerEvent);
        expect(buildDemoContent("admin").dinner).toEqual(demoDinnerEvent);
    });
});
