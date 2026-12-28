import { expect, test } from "@playwright/test";

test.describe("Password page on a 320px phone", () => {
    test.use({ viewport: { width: 320, height: 568 } });

    test("keeps the card, names and error inside the screen", async ({ page }) => {
        await page.goto("/");
        const field = page.getByPlaceholder("Password");
        await field.fill("wrong-one");
        await page.getByRole("button", { name: "Enter" }).click();

        const alert = page.getByRole("alert");
        await expect(alert).toBeVisible();
        await expect(alert).toHaveCSS("background-color", "rgb(255, 238, 238)");

        const names = page.getByRole("heading", { level: 1 });
        await expect(names).toHaveCSS("font-family", /Alex Brush/);
        expect(await names.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

        expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);
        // The page clips sideways overflow, so check the card itself too.
        const card = (await page.locator("main section").boundingBox())!;
        expect(card.x).toBeGreaterThanOrEqual(16);
        expect(card.x + card.width).toBeLessThanOrEqual(304);
    });
});
