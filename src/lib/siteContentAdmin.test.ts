// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../content/wedding";
import { draftFromEvent, valueFromDraft } from "./eventForm";
import { buildDemoContent } from "./siteContent";
import { demoSiteContentHistoryStorageKey, loadAdminContent, loadSectionVersions, saveSection, SaveConflictError } from "./siteContentAdmin";
import type { EventDetails } from "../types/wedding";

vi.mock("./supabase", () => ({ isDemoMode: () => true }));

const ceremony = demoContent.ceremony as EventDetails;
const value = (title: string) => valueFromDraft({ ...draftFromEvent(ceremony), title }, "ceremony");

beforeEach(() => localStorage.clear());

describe("demo mode content edits", () => {
    it("saves into localStorage, shows on the site copy, and writes a before/after history row", async () => {
        const first = await loadAdminContent();
        const saved = await saveSection({ key: "ceremony", value: value("Edited"), updatedAt: first.meta.ceremony!.updatedAt, savedBy: "Yi Jia" });

        expect(saved.updatedBy).toBe("Yi Jia");
        expect(buildDemoContent("admin").ceremony.title).toBe("Edited");
        expect(buildDemoContent("lunch").ceremony.title).toBe("Edited");
        expect((await loadAdminContent()).meta.ceremony).toEqual({ updatedAt: saved.updatedAt, updatedBy: "Yi Jia" });

        const history = JSON.parse(localStorage.getItem(demoSiteContentHistoryStorageKey) ?? "[]");
        expect(history).toEqual([
            expect.objectContaining({ key: "ceremony", savedBy: "Yi Jia", before: ceremony, after: expect.objectContaining({ title: "Edited" }) }),
        ]);
    });

    it("rejects a save made from an older copy with who saved it", async () => {
        const first = await loadAdminContent();
        await saveSection({ key: "ceremony", value: value("One"), updatedAt: first.meta.ceremony!.updatedAt, savedBy: "Rachel" });

        const attempt = saveSection({ key: "ceremony", value: value("Two"), updatedAt: first.meta.ceremony!.updatedAt, savedBy: "Yi Jia" });
        await expect(attempt).rejects.toBeInstanceOf(SaveConflictError);
        await expect(attempt).rejects.toThrow(/^Rachel saved Ceremony just now/);
        expect(buildDemoContent("admin").ceremony.title).toBe("One");
    });

    it("leaves the dinner out for lunch guests even after it was edited", async () => {
        const first = await loadAdminContent();
        await saveSection({
            key: "dinner",
            value: valueFromDraft({ ...draftFromEvent(first.content.dinner!), rsvpNote: "Edited note" }, "dinner"),
            updatedAt: first.meta.dinner!.updatedAt,
            savedBy: "Yi Jia",
        });
        expect(buildDemoContent("full").dinner?.rsvpNote).toBe("Edited note");
        expect(buildDemoContent("lunch").dinner).toBeNull();
    });

    it("saves a text section, shows it on the site copy and lists versions down to the original", async () => {
        const first = await loadAdminContent();
        const one = await saveSection({ key: "hero", value: { headline: "One", body: "b" }, updatedAt: first.meta.hero!.updatedAt, savedBy: "Rachel" });
        await saveSection({ key: "hero", value: { headline: "Two", body: "b" }, updatedAt: one.updatedAt, savedBy: "Yi Jia" });

        expect(buildDemoContent("lunch").hero.headline).toBe("Two");
        const { versions, original } = await loadSectionVersions("hero");
        expect(versions.map((version) => (version.value as { headline: string }).headline)).toEqual(["Two", "One"]);
        expect(versions[0].savedBy).toBe("Yi Jia");
        expect(original).toEqual(demoContent.hero);
        expect(await loadSectionVersions("story")).toEqual({ versions: [], original: null });
    });

    it("an emptied FAQ shows no questions on the site copy", async () => {
        const first = await loadAdminContent();
        await saveSection({ key: "faq", value: { items: [] }, updatedAt: first.meta.faq!.updatedAt, savedBy: "Rachel" });
        expect(buildDemoContent("full").faq).toEqual([]);
    });
});
