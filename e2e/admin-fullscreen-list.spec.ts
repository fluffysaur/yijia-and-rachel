import { expect, test } from "@playwright/test";

const viewport = { width: 360, height: 740 };

test.describe("Admin phone fullscreen invite list", () => {
    test.use({ viewport });

    test("gives the list at least 60% of the screen height with icon-only tabs", async ({ page }) => {
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("admin");
        await page.getByRole("button", { name: "Enter" }).click();
        await expect(page).toHaveURL(/\/admin$/);

        const section = page.locator("#invites");
        await section.scrollIntoViewIfNeeded();
        await expect(section.getByRole("button", { name: "Master" })).toBeVisible();
        await section.getByRole("button", { name: "More actions" }).click();
        await page.getByRole("menuitem", { name: "Fullscreen" }).click();

        const bar = page.getByTestId("fullscreen-bar");
        await expect(bar).toBeVisible();
        await expect(page.getByText(/Guest list is managed in Notion/)).toBeHidden();

        for (const name of ["Master", "Church", "Dinner"]) {
            const tab = bar.getByRole("button", { name });
            const box = await tab.boundingBox();
            expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
            const icon = await tab.locator("svg").boundingBox();
            expect(icon?.width ?? 0).toBeGreaterThanOrEqual(20);
        }

        const scroller = page.getByTestId("invite-list-scroller");
        const box = await scroller.boundingBox();
        expect(box).not.toBeNull();
        const ratio = box!.height / viewport.height;
        console.log(`list scroller height ${box!.height}px of ${viewport.height}px (${(ratio * 100).toFixed(1)}%)`);
        expect(ratio).toBeGreaterThanOrEqual(0.6);

        await bar.getByRole("button", { name: "Exit fullscreen (Esc)" }).click();
        await expect(bar).toBeHidden();
    });
});
