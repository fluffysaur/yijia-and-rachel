import { expect, test } from "@playwright/test";

test.describe("Guest home page on a 320px phone", () => {
    test.use({ viewport: { width: 320, height: 568 } });

    test("has no sideways scroll and keeps both event cards inside the margins", async ({ page }) => {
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
                card.getByRole("button", { name: "Show map" }),
            ]) {
                expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
                expect(await control.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
            }
        }
    });

    test("requests the map only after Show map is tapped", async ({ page }) => {
        const mapRequests: string[] = [];
        await page.route(/maps\.google\.com/, async (route) => {
            mapRequests.push(route.request().url());
            await route.fulfill({ contentType: "text/html", body: "<p>Map</p>" });
        });
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();

        const card = page.locator("#events article").first();
        const showMap = card.getByRole("button", { name: "Show map" });
        await showMap.scrollIntoViewIfNeeded();
        await expect(showMap).toBeInViewport();
        await expect(page.locator("#events iframe")).toHaveCount(0);
        expect(mapRequests).toEqual([]);

        await showMap.click();
        await expect(card.locator("iframe")).toBeVisible();
        await expect.poll(() => mapRequests.length).toBe(1);
        await expect(page.locator("#events iframe")).toHaveCount(1);
        // A z-index on the event would put a white box around its drawing.
        await expect(card).toHaveCSS("z-index", "auto");
    });
});
