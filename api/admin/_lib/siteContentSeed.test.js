import { describe, expect, it } from "vitest";
import { SECTION_KEYS, validateSectionValue } from "./siteContent.js";
import { readSeedSections } from "../../../scripts/siteContentSeed.mjs";
import { demoContent } from "../../../src/content/wedding.ts";

const { id: _ceremonyId, ...ceremony } = demoContent.ceremony;
void _ceremonyId;

describe("site_content seed migration", () => {
    const seeded = readSeedSections();

    it("seeds exactly the editable sections", () => {
        expect(Object.keys(seeded).sort()).toEqual([...SECTION_KEYS].sort());
    });

    it("passes the section validators", () => {
        for (const key of SECTION_KEYS) {
            expect(validateSectionValue(key, seeded[key]), key).toEqual({ ok: true, value: seeded[key] });
        }
    });

    it("matches the copy in src/content/wedding.ts", () => {
        expect(seeded.hero).toEqual(demoContent.hero);
        expect(seeded.story).toEqual(demoContent.story);
        expect(seeded.ceremony).toEqual(ceremony);
        expect(seeded.faq).toEqual({ items: demoContent.faq });
        expect(seeded.qa).toEqual({ items: demoContent.qa });
        expect(seeded.contact).toEqual(demoContent.contact);
    });

    it("never carries an id, which the client adds", () => {
        expect(seeded.ceremony).not.toHaveProperty("id");
        expect(seeded.dinner).not.toHaveProperty("id");
        expect(seeded.dinner.rsvpNote).toEqual(expect.any(String));
    });
});

describe("validateSectionValue", () => {
    it("rejects unknown sections, missing fields and extra fields", () => {
        expect(validateSectionValue("nope", {}).ok).toBe(false);
        expect(validateSectionValue("hero", { headline: "A" }).ok).toBe(false);
        expect(validateSectionValue("hero", { headline: "A", body: "B", extra: "C" }).ok).toBe(false);
        expect(validateSectionValue("ceremony", { ...ceremony, rsvpNote: "x" }).ok).toBe(false);
        expect(validateSectionValue("story", { title: "T", paragraphs: ["a", 2] }).ok).toBe(false);
        expect(validateSectionValue("faq", { items: [{ question: "Q" }] }).ok).toBe(false);
        expect(validateSectionValue("faq", [])).toEqual({ ok: false, error: expect.any(String) });
    });

    it("allows an empty question list", () => {
        expect(validateSectionValue("qa", { items: [] }).ok).toBe(true);
    });
});
