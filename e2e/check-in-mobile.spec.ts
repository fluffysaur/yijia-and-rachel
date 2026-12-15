import { expect, test } from "@playwright/test";

test.describe("Check-In Mobile Layout & Tap Targets", () => {
    test("stacks switch below party name, enforces 44px tap targets, and fits 320px without overflow", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 320, height: 640 });
        await page.goto("/check-in");
        await page.getByLabel(/invitation password/i).fill("daniel-tan-maple");
        await page.getByRole("button", { name: /^check-in$/i }).click();

        const heading = page.getByRole("heading", { name: /Daniel Tan/i });
        await expect(heading).toBeVisible();

        const eventSwitch = page.getByRole("group", { name: /event switch/i });
        const churchBtn = page.getByRole("button", { name: /^Church$/i });
        const dinnerBtn = page.getByRole("button", { name: /^Dinner$/i });
        const selectAllBtn = page.getByRole("button", { name: /Select all/i });
        const clearAllBtn = page.getByRole("button", { name: /Clear all/i });
        const editAnotherBtn = page.getByRole("button", { name: /Check in another group/i });

        const headingBox = await heading.boundingBox();
        const switchBox = await eventSwitch.boundingBox();
        const churchBox = await churchBtn.boundingBox();
        const dinnerBox = await dinnerBtn.boundingBox();
        const selectAllBox = await selectAllBtn.boundingBox();
        const clearAllBox = await clearAllBtn.boundingBox();
        const editAnotherBox = await editAnotherBtn.boundingBox();

        expect(headingBox).not.toBeNull();
        expect(switchBox).not.toBeNull();
        expect(churchBox).not.toBeNull();
        expect(dinnerBox).not.toBeNull();
        expect(selectAllBox).not.toBeNull();
        expect(clearAllBox).not.toBeNull();
        expect(editAnotherBox).not.toBeNull();

        // Switch sits below the party name on phones
        expect(switchBox!.y).toBeGreaterThanOrEqual(headingBox!.y + headingBox!.height);

        // Tap targets are at least 44px tall
        expect(churchBox!.height).toBeGreaterThanOrEqual(44);
        expect(dinnerBox!.height).toBeGreaterThanOrEqual(44);
        expect(selectAllBox!.height).toBeGreaterThanOrEqual(44);
        expect(clearAllBox!.height).toBeGreaterThanOrEqual(44);
        expect(editAnotherBox!.height).toBeGreaterThanOrEqual(44);

        // Nothing overflows horizontally at 320px
        const editHasOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(editHasOverflow).toBe(false);

        // Confirm check-in and verify checked-in summary view at 320px too
        await selectAllBtn.click();
        await page.getByRole("button", { name: /Confirm Check-In/i }).click();
        await expect(page.getByText(/You're Checked In!/i)).toBeVisible();

        const summaryAnotherBtn = page.getByRole("button", { name: /Check in another group/i });
        const summaryAnotherBox = await summaryAnotherBtn.boundingBox();
        expect(summaryAnotherBox).not.toBeNull();
        expect(summaryAnotherBox!.height).toBeGreaterThanOrEqual(44);

        const summaryHasOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(summaryHasOverflow).toBe(false);
    });

    test("places event switch side-by-side with party name on sm:+ viewports", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 768, height: 800 });
        await page.goto("/check-in");
        await page.getByLabel(/invitation password/i).fill("daniel-tan-maple");
        await page.getByRole("button", { name: /^check-in$/i }).click();

        const heading = page.getByRole("heading", { name: /Daniel Tan/i });
        await expect(heading).toBeVisible();

        const eventSwitch = page.getByRole("group", { name: /event switch/i });
        const headingBox = await heading.boundingBox();
        const switchBox = await eventSwitch.boundingBox();

        expect(headingBox).not.toBeNull();
        expect(switchBox).not.toBeNull();
        expect(switchBox!.x).toBeGreaterThanOrEqual(headingBox!.x + headingBox!.width);
        expect(switchBox!.y).toBeLessThan(headingBox!.y + headingBox!.height);
    });
});
