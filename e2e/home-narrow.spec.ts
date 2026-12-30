import { expect, test } from "@playwright/test";

test.describe("Guest home page on narrow phones", () => {
    test.use({ viewport: { width: 320, height: 568 } });

    test("has no sideways scroll and keeps both event cards inside the margins without Show map", async ({ page }) => {
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();

        const cards = page.locator("#events article");
        await expect(cards).toHaveCount(2);

        // Admins can enter any venue, including one with a very long word.
        for (const card of await cards.all()) {
            await card.getByTestId("event-venue").evaluate((el) => {
                el.textContent = "The Grand Demonstration Conservatory & Sanctuary Pavilion at Llanfairpwllgwyngyllgogerychwyrndrobwll";
            });
        }

        const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);

        const shell = (await page.locator("#events .section-shell").boundingBox())!;
        for (const card of await cards.all()) {
            const box = (await card.boundingBox())!;
            expect(box.x).toBeGreaterThanOrEqual(shell.x);
            expect(box.x + box.width).toBeLessThanOrEqual(shell.x + shell.width);

            const venue = card.getByTestId("event-venue");
            expect(await venue.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

            for (const control of [
                card.getByRole("button", { name: "Add to calendar" }),
                card.getByRole("link", { name: "Directions" }),
            ]) {
                expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
                expect(await control.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
            }
            await expect(card.getByRole("button", { name: /show map/i })).toHaveCount(0);
        }
        await expect(page.locator("#events iframe")).toHaveCount(0);
    });
});

test.describe("Guest home page at 360px", () => {
    test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

    test("shows RSVP button on the first screen and fits long names and event titles", async ({ page }) => {
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();

        const rsvp = page.getByRole("button", { name: "RSVP now" });
        await expect(rsvp).toBeInViewport();

        await page.locator("h1").evaluate((el) => {
            el.textContent = "Bartholomew & Alexandria-Montgomery";
        });
        await page.locator("#events article h3").first().evaluate((el) => {
            el.textContent = "Morning Church Wedding Ceremony and Garden Luncheon Celebration";
        });
        const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
    });
});
