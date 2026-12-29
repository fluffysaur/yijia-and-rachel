import { expect, test, type Page } from "@playwright/test";
import { seedAdminSession } from "./support/adminSession";
import { demoInvites, demoLinks, seedGeneralLinks } from "./support/generalLinks";

const copied = (page: Page) => page.evaluate(() => (window as unknown as { copied?: string }).copied);

async function open(page: Page, seed: Parameters<typeof seedGeneralLinks>[1] = {}) {
    await seedGeneralLinks(page, seed);
    await seedAdminSession(page);
    await page.goto("/admin?tab=links");
    await expect(page.getByRole("heading", { level: 1, name: "Links" })).toBeVisible();
}

test.describe("General links", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("creates a link and copies its message", async ({ page }) => {
        await open(page, { links: [], invites: [] });
        await expect(page.getByText("No general links yet")).toBeVisible();
        await page.getByRole("button", { name: "New link" }).click();
        const sheet = page.getByRole("dialog", { name: "New link" });
        await sheet.getByLabel("Name (only you see this)").fill("Uncle Tan’s friends");
        await sheet.getByRole("combobox", { name: /^Invited to/ }).selectOption({ label: "Church, lunch and dinner" });
        await sheet.getByLabel("Dinner seats").fill("40");
        await sheet.getByRole("button", { name: "Create link" }).click();
        await expect(sheet).toBeHidden();
        await expect(page.getByText("0 of 40 seats")).toBeVisible();

        await page.getByRole("button", { name: "Copy message for Uncle Tan’s friends" }).click();
        await expect(page.getByText("Message copied, ready to forward")).toBeVisible();
        expect(await copied(page)).toMatch(/Please reply here by 1 May 2027: http:\/\/localhost:\d+\/invite#[a-z2-9-]{19}$/);
    });

    test("approves a request from the waiting count, then undoes it", async ({ page }) => {
        await seedGeneralLinks(page);
        await seedAdminSession(page);
        await page.goto("/admin");
        await page.getByRole("button", { name: "3 waiting for you" }).click();

        const waiting = page.getByRole("region", { name: "Waiting for you" });
        await expect(waiting.getByText("Dinner is full. Approving goes 2 over")).toBeVisible();
        await expect(waiting.getByText("Dinner seat for Noah, age 6")).toBeVisible();
        await waiting.getByRole("button", { name: "Approve Goh Mei Ling" }).click();
        await expect(page.getByText("Approved", { exact: true })).toBeVisible();
        await expect(page.getByText("4 of 2 seats")).toBeVisible();
        await expect(waiting.getByText("Goh Mei Ling")).toBeHidden();
        // No number was left, so there is no message to send.
        await expect(page.getByRole("link", { name: /on WhatsApp$/ })).toHaveCount(0);

        await page.getByRole("button", { name: "Undo" }).click();
        await expect(waiting.getByText("Goh Mei Ling")).toBeVisible();
        await expect(page.getByText("2 of 2 seats")).toBeVisible();
    });

    test("compares a duplicate, undoes a removal and keeps both", async ({ page }) => {
        await open(page);
        const compare = page.getByRole("button", { name: "Compare Marcus Lee" });
        await compare.click();
        const sheet = page.getByRole("dialog", { name: "Same person?" });
        await expect(sheet.getByText("Personal invite, in Friends")).toBeVisible();
        await sheet.getByRole("button", { name: /^Remove this one: Marcus Lee, Personal invite, in Friends/ }).click();
        const removed = page.getByRole("status").filter({ hasText: "Removed the personal invite" });
        await expect(removed).toBeVisible();
        await expect(compare).toBeHidden();
        await removed.getByRole("button", { name: "Undo" }).click();

        await compare.click();
        await sheet.getByRole("button", { name: "Different people" }).click();
        await expect(page.getByText("Kept both")).toBeVisible();
        await expect(compare).toBeHidden();
        // Kept once the Undo window has passed.
        await expect(page.getByRole("button", { name: "Undo" })).toBeHidden({ timeout: 10_000 });
        await page.reload();
        await expect(page.getByRole("button", { name: "Approve Goh Mei Ling" })).toBeVisible();
        await expect(compare).toBeHidden();
    });

    test("keeps both Undo bars usable at once", async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 780 });
        // A second pair: Jasmine replied on a link and also has a personal invite.
        const jasmine = demoInvites.find((item) => item.id === "jasmine")!;
        const personal = { ...jasmine, id: "jasmine-personal", category: "Friends", generalInviteId: null };
        await open(page, { links: demoLinks, invites: [...demoInvites, personal] });

        await page.getByRole("button", { name: "Compare Marcus Lee" }).click();
        await page.getByRole("button", { name: /^Remove this one: Marcus Lee, Personal invite/ }).click();
        const removed = page.getByRole("status").filter({ hasText: "Removed the personal invite" });
        await page.getByRole("button", { name: "Compare Jasmine Teo" }).click();
        await page.getByRole("button", { name: "Different people" }).click();
        const kept = page.getByRole("status").filter({ hasText: "Kept both" });

        const above = (await kept.boundingBox())!;
        const below = (await removed.boundingBox())!;
        expect(above.y + above.height).toBeLessThanOrEqual(below.y);
        await kept.getByRole("button", { name: "Undo" }).click();
        await removed.getByRole("button", { name: "Undo" }).click();
        await expect(page.getByRole("button", { name: "Compare Jasmine Teo" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Compare Marcus Lee" })).toBeVisible();
    });

    test("closes and reopens a link", async ({ page }) => {
        await open(page);
        const card = page.getByRole("region", { name: "General links" }).getByRole("listitem").filter({ hasText: "Uncle Tan" });
        for (const [action, status] of [
            ["Close link", "Closed"],
            ["Reopen link", "Open"],
        ]) {
            await card.getByRole("button", { name: "Edit Uncle Tan’s friends" }).click();
            await page.getByRole("dialog", { name: "Edit link" }).getByRole("button", { name: action }).click();
            await expect(page.getByRole("dialog")).toHaveCount(0);
            await expect(card.getByText(status, { exact: true })).toBeVisible();
        }
    });
});

test("shows requests and links side by side on a desktop @chromium-only", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    const waiting = await page.getByRole("region", { name: "Waiting for you" }).boundingBox();
    const links = await page.getByRole("region", { name: "General links" }).boundingBox();
    expect(links!.x).toBeGreaterThan(waiting!.x + waiting!.width);
    expect(Math.abs(links!.y - waiting!.y)).toBeLessThan(2);
    await expect(page.getByRole("button", { name: /^Links 3 waiting for you$/ })).toBeVisible();
});

test("keeps the five admin tabs on one line on a small desktop @chromium-only", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 700 });
    await open(page);
    const tabs = page.locator("header nav").first().getByRole("button");
    await expect(tabs).toHaveCount(5);
    const tops = await tabs.evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().top)));
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(8);
});
