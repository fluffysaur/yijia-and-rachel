import { expect, test, type Page } from "@playwright/test";

async function signInAsAdmin(page: Page, path = "/admin") {
    await page.goto(path);
    await page.getByPlaceholder("Password").fill("admin");
    await page.getByRole("button", { name: "Enter" }).click();
    await expect(page.getByRole("button", { name: "View site" })).toBeVisible();
}

const bar = (page: Page) => page.getByRole("region", { name: "Admin view" });

test.describe("Admin viewing the wedding site", () => {
    test("switches to the site, between guest versions, and back to the same tab", async ({ page }) => {
        await signInAsAdmin(page, "/admin?tab=settings");
        await page.getByRole("button", { name: "View site" }).click();

        await expect(page).toHaveURL(/\/$/);
        await expect(page.getByText("Demo Banquet Hall")).toBeVisible();

        await bar(page).getByRole("button", { name: /Lunch/ }).click();
        await expect(page.getByText("Demo Banquet Hall")).toBeHidden();
        await page.reload();
        await expect(bar(page).getByRole("button", { name: /Lunch/ })).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByText("Demo Banquet Hall")).toBeHidden();

        await bar(page).getByRole("link", { name: /dashboard/i }).click();
        await expect(page).toHaveURL(/\/admin\?tab=settings$/);
        await expect(bar(page)).toBeHidden();

        await page.getByRole("button", { name: "View site" }).click();
        await expect(page.getByText("Demo Banquet Hall")).toBeVisible();
    });

    test("the bar and header controls fit a narrow phone, with the header below the bar", async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 640 });
        await signInAsAdmin(page);
        const menuButton = (await page.getByRole("button", { name: "Open navigation" }).boundingBox())!;
        expect(menuButton.x + menuButton.width).toBeLessThanOrEqual(320);

        await page.getByRole("button", { name: "View site" }).click();
        await expect(bar(page)).toBeVisible();
        const barBox = (await bar(page).boundingBox())!;
        const headerBox = (await page.getByRole("banner").boundingBox())!;
        expect(headerBox.y).toBeCloseTo(barBox.y + barBox.height, 0);
        const back = (await bar(page).getByRole("link", { name: /dashboard/i }).boundingBox())!;
        const lunch = (await bar(page).getByRole("button", { name: /Lunch/ }).boundingBox())!;
        expect(back.x).toBeGreaterThanOrEqual(lunch.x + lunch.width);
        expect(back.x + back.width).toBeLessThanOrEqual(320);
    });

    test("the RSVP note leads to the dashboard and closes the dialog", async ({ page }) => {
        await signInAsAdmin(page);
        await page.getByRole("button", { name: "View site" }).click();
        await page.getByRole("button", { name: "RSVP now" }).click();
        const dialog = page.getByRole("dialog", { name: "RSVP" });
        await dialog.getByRole("link", { name: "dashboard" }).click();
        await expect(page).toHaveURL(/\/admin$/);
        await expect(dialog).toBeHidden();
    });

    test("an unsaved content edit asks before leaving for the site or another tab @chromium-only", async ({ page }) => {
        await signInAsAdmin(page, "/admin?tab=content");
        const headline = page.getByLabel("Headline");
        await headline.fill("Demo Headline");

        await page.getByRole("button", { name: "Settings", exact: true }).click();
        const dialog = page.getByRole("dialog", { name: "Unsaved changes" });
        await dialog.getByRole("button", { name: "Keep editing" }).click();
        await expect(page).toHaveURL(/tab=content$/);
        await expect(headline).toHaveValue("Demo Headline");

        await page.getByRole("button", { name: "View site" }).click();
        await dialog.getByRole("button", { name: "Discard changes" }).click();
        await expect(bar(page)).toBeVisible();
    });

    test("the bar stays when the site copy will not load", async ({ page }) => {
        await signInAsAdmin(page);
        // Same key as demoContentErrorStorageKey in src/lib/siteContent.ts.
        await page.evaluate(() => localStorage.setItem("wedding-demo-content-error", "true"));
        await page.getByRole("button", { name: "View site" }).click();
        await expect(page.getByRole("alert")).toContainText("couldn't load the wedding details");
        await bar(page).getByRole("link", { name: /dashboard/i }).click();
        await expect(page).toHaveURL(/\/admin$/);
    });

    test("guests never see the bar", async ({ page }) => {
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(bar(page)).toBeHidden();
    });
});
