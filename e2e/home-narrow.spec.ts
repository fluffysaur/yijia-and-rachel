import { expect, test } from "@playwright/test";

test.describe("Guest home page on a 320px phone", () => {
    test.use({ viewport: { width: 320, height: 568 } });

    test("has no sideways scroll and keeps both event cards inside the margins", async ({ page }) => {
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();

        const cards = page.locator("#events article");
        await expect(cards).toHaveCount(2);

        const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);

        const shell = (await page.locator("#events .section-shell").boundingBox())!;
        for (const card of await cards.all()) {
            const box = (await card.boundingBox())!;
            expect(box.x).toBeGreaterThanOrEqual(shell.x);
            expect(box.x + box.width).toBeLessThanOrEqual(shell.x + shell.width);

            for (const control of [
                card.getByRole("button", { name: "Add to calendar" }),
                card.getByRole("link", { name: "Directions" }),
            ]) {
                expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
                expect(await control.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
            }
        }
    });
});
