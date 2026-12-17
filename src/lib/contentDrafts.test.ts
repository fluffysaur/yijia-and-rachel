import { describe, expect, it } from "vitest";
import { demoContent } from "../content/wedding";
import { adapterFor, contentWithSection, splitParagraphs, type QuestionsDraft, type StoryDraft } from "./contentDrafts";
import type { SiteContent } from "../types/wedding";

const content = demoContent as unknown as SiteContent;

describe("splitParagraphs", () => {
    it("starts a paragraph at a blank line, collapses extra blank lines and drops empty paragraphs", () => {
        expect(splitParagraphs("One\n\n\n\n  \nTwo\nstill two\n\n")).toEqual(["One", "Two\nstill two"]);
        expect(splitParagraphs(" \n\n ")).toEqual([]);
    });
});

describe("story adapter", () => {
    const adapter = adapterFor("story");
    it("round-trips paragraphs and ignores whitespace-only edits in the diff", () => {
        const original = adapter.draftFromContent(content) as StoryDraft;
        expect(adapter.toValue(original)).toEqual({ title: content.story.title, paragraphs: content.story.paragraphs });
        expect(adapter.diff(original, { ...original, text: `${original.text}\n\n\n` })).toEqual([]);
    });

    it("lists changed, added and removed paragraphs", () => {
        const original = adapter.draftFromContent(content) as StoryDraft;
        const edited = { ...original, text: `Changed\n\n${content.story.paragraphs.slice(1, 4).join("\n\n")}` };
        const fields = adapter.diff(original, edited).map((change) => change.field);
        expect(fields).toEqual(["Paragraph 1", "Paragraph 5"]);
    });
});

describe("questions adapter", () => {
    const adapter = adapterFor("faq");
    const original = adapter.draftFromContent(content) as QuestionsDraft;

    it("reports edits, order, removal and additions", () => {
        const [a, b, ...rest] = original.items;
        const edited: QuestionsDraft = {
            items: [{ ...b, question: "Reworded" }, a, ...rest.slice(1), { id: "n99", question: "Fresh", answer: "Yes" }],
        };
        const fields = adapter.diff(original, edited).map((change) => change.field);
        expect(fields).toContain("Removed question");
        expect(fields).toContain("Order");
        expect(fields).toContain("Question 1");
        expect(fields.some((field) => field.startsWith("New question"))).toBe(true);
    });

    it("requires both a question and an answer on every item and allows an empty list", () => {
        expect(adapter.validate({ items: [{ id: "x", question: "Q", answer: " " }] })).toEqual({ x: expect.any(String) });
        expect(adapter.validate({ items: [] })).toEqual({});
        expect(adapter.toValue({ items: [{ id: "x", question: " Q ", answer: " A " }] })).toEqual({ items: [{ question: "Q", answer: "A" }] });
    });

    it("loads a saved value as editor state matching the live items by position", () => {
        const loaded = adapter.draftFromValue({ items: [{ question: "Old", answer: "Older" }] }, content) as QuestionsDraft;
        expect(loaded.items).toEqual([{ id: "o0", question: "Old", answer: "Older" }]);
    });
});

describe("contentWithSection", () => {
    it("lays a saved value over one section and ignores a malformed one", () => {
        expect(contentWithSection(content, "hero", { headline: "H", body: "B" }).hero).toEqual({ headline: "H", body: "B" });
        expect(contentWithSection(content, "faq", { items: [{ question: "Q", answer: "A" }] }).faq).toHaveLength(1);
        expect(contentWithSection(content, "hero", { nope: 1 })).toBe(content);
    });
});
