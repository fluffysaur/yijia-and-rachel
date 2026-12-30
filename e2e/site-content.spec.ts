import { expect, test, type Page } from "@playwright/test";

// Same key as demoContentErrorStorageKey in src/lib/siteContent.ts.
const forceErrorKey = "wedding-demo-content-error";

async function signIn(page: Page, password: string) {
    await page.goto("/");
    await page.getByPlaceholder("Password").fill(password);
    await page.getByRole("button", { name: "Enter" }).click();
}

test.describe("Site content from the content provider", () => {
    test("the home page shows the hero, story, Q&A and FAQ", async ({ page }) => {
        await signIn(page, "daniel-tan-maple");

        await expect(page.getByRole("heading", { level: 1, name: "Yi Jia & Rachel" })).toBeVisible();
        await expect(page.getByRole("heading", { level: 2, name: "Our Story" })).toBeAttached();
        await expect(page.getByText("From a green-tinted drawing of a nurse")).toBeAttached();
        await expect(page.getByRole("heading", { level: 3, name: /Who said I love you first/ })).toBeAttached();
        await expect(page.getByRole("button", { name: "What should I wear?" })).toBeAttached();
        await expect(page.locator("#contact").getByText("Need help?")).toBeAttached();
        await expect(page.locator("#contact").getByText(/Questions or RSVP changes/)).toBeAttached();
        await expect(page.locator("#events").getByText("Paya Lebar Methodist Church")).toBeAttached();
    });

    test("a dinner guest sees the dinner and a lunch guest does not", async ({ page }) => {
        await signIn(page, "daniel-tan-maple");
        await expect(page.getByText("Demo Banquet Hall")).toBeAttached();

        await page.evaluate(() => localStorage.clear());
        await signIn(page, "marcus-lee-river");
        await expect(page.locator("#events").getByText("Paya Lebar Methodist Church")).toBeAttached();
        await expect(page.getByText("Demo Banquet Hall")).toHaveCount(0);
    });

    test("shows an error with a retry when the content will not load, then recovers", async ({ page }) => {
        await page.addInitScript((key) => localStorage.setItem(key, "true"), forceErrorKey);
        await signIn(page, "daniel-tan-maple");

        await expect(page.getByRole("alert")).toContainText("couldn't load the wedding details");
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(0);
        await expect(page.getByText("Paya Lebar Methodist Church")).toHaveCount(0);

        await page.evaluate((key) => localStorage.removeItem(key), forceErrorKey);
        await page.getByRole("button", { name: "Try again" }).click();

        await expect(page.getByRole("heading", { level: 1, name: "Yi Jia & Rachel" })).toBeVisible();
        await expect(page.getByRole("alert")).toHaveCount(0);
    });

    test("the invite envelope offers a retry when the content will not load", async ({ page }) => {
        await page.addInitScript((key) => localStorage.setItem(key, "true"), forceErrorKey);
        await page.goto("/invite#daniel-tan-maple");

        await expect(page.getByRole("alert")).toContainText("couldn't load your invitation details");
        await page.evaluate((key) => localStorage.removeItem(key), forceErrorKey);
        await page.getByRole("button", { name: "Try again" }).click();

        await expect(page.getByRole("button", { name: "Open your invitation" })).toBeVisible();
    });
});
