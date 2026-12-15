import { expect, test } from "@playwright/test";

const gateText = "Enter your invite password to view wedding details and RSVP.";

test.describe("Personal invite link", () => {
    test("signs the guest in, opens the envelope and continues to the site", async ({ page }) => {
        await page.goto("/invite#daniel-tan-maple");

        const seal = page.getByRole("button", { name: "Open your invitation" });
        await expect(seal).toBeVisible();
        await expect(page.getByText("You’re invited")).toBeVisible();
        expect(page.url()).not.toContain("daniel-tan-maple");
        // playwright.config.ts mutes the opening so test runs stay quiet.
        await expect(page.getByRole("button", { name: "Turn sound on" })).toBeVisible();

        await seal.click();
        const card = page.getByRole("heading", { level: 1, name: /Yi Jia & Rachel/ });
        await expect(card).toBeFocused({ timeout: 10_000 });
        await expect(page.getByText("Daniel Tan, Grace Tan & family")).toBeAttached();
        await expect(page.getByText("Demo Banquet Hall")).toBeVisible();

        await page.evaluate(() => window.scrollTo({ top: 400, behavior: "instant" }));
        await page.getByRole("button", { name: "View site" }).click();
        await expect(page).toHaveURL(/\/$/);
        await expect(page.getByText(gateText)).toBeHidden();
        expect(await page.evaluate(() => window.scrollY)).toBe(0);

        // The password is gone from history too.
        await page.goBack();
        expect(page.url()).not.toContain("daniel-tan-maple");
    });

    test("plays a lunch-only opening through a stray tap and opens the RSVP from it", async ({ page }) => {
        await page.goto("/invite#marcus-lee-river");

        await expect(page.getByRole("button", { name: "Skip" })).toHaveCount(0);
        await page.getByRole("button", { name: "Open your invitation" }).click();
        await page.locator("main").click({ position: { x: 8, y: 8 } });
        const card = page.getByRole("heading", { level: 1, name: /Yi Jia & Rachel/ });
        await expect(card).not.toBeFocused();
        await expect(card).toBeFocused({ timeout: 10_000 });
        await expect(page.getByText("Paya Lebar Methodist Church")).toBeVisible();
        await expect(page.getByText("Demo Banquet Hall")).toBeHidden();

        await page.getByRole("button", { name: "RSVP" }).click();
        await expect(page).toHaveURL(/\/$/);
        await expect(page.getByRole("dialog")).toBeVisible();
    });

    test("opens straight to the card when motion is reduced", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto("/invite#daniel-tan-maple");

        await expect(page.getByRole("button", { name: /Turn sound/ })).toBeHidden();
        await page.getByRole("button", { name: "Open your invitation" }).click();
        await expect(page.getByRole("heading", { level: 1, name: /Yi Jia & Rachel/ })).toBeFocused();
    });

    test("sends an outdated link to the password page with a note", async ({ page }) => {
        await page.goto("/invite#no-such-password");

        await expect(page.getByText(gateText)).toBeVisible();
        await expect(page.getByRole("alert")).toHaveText(/That invite link didn't work/);
        expect(page.url()).not.toContain("no-such-password");
    });

    test("never signs in the admin from a link", async ({ page }) => {
        await page.goto("/invite#admin");

        await expect(page.getByText(gateText)).toBeVisible();
        await expect(page.getByRole("alert")).toHaveText(/That invite link didn't work/);
    });
});
