import { expect, test, type Locator } from "@playwright/test";

/** In view is not enough: a scroll-triggered fade can leave an element in place but see-through. */
async function expectFullyShown(locator: Locator) {
    await expect(locator).toBeInViewport({ ratio: 1 });
    await expect
        .poll(() =>
            locator.evaluate((element) => {
                let opacity = 1;
                for (let node: Element | null = element; node; node = node.parentElement) {
                    opacity *= Number(getComputedStyle(node).opacity);
                }
                return opacity;
            }),
        )
        .toBe(1);
}

test.describe("Home page hero", () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test("shows both buttons on a laptop without scrolling", async ({ page }) => {
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();

        await expectFullyShown(page.getByText("You’re invited"));
        await expectFullyShown(page.getByRole("button", { name: "RSVP now" }));
        await expectFullyShown(page.getByRole("link", { name: "View details" }));
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });
});

test.describe("Home page hero on a phone", () => {
    // Phone mode: a desktop window would give 15px to the scrollbar.
    test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

    test("keeps the couple's names on one line", async ({ page }) => {
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();

        const names = page.getByRole("heading", { level: 1 });
        await expect(names).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const lines = await names.evaluate((element) => element.clientHeight / parseFloat(getComputedStyle(element).lineHeight));
        expect(Math.round(lines)).toBe(1);
    });
});
