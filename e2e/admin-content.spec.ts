import { expect, test, type Page } from "@playwright/test";

// Phones open the list first; wide screens already show the Ceremony editor beside it.
async function openCeremony(page: Page) {
    await expect(page.getByRole("navigation", { name: "Site content sections" })).toBeVisible();
    if (!(await page.getByRole("heading", { name: "Ceremony" }).isVisible())) {
        await page.getByRole("button", { name: /Ceremony/ }).click();
    }
    await expect(page.getByRole("heading", { name: "Ceremony" })).toBeVisible();
}

async function signInAsAdmin(page: Page) {
    await page.goto("/");
    await page.getByPlaceholder("Password").fill("admin");
    await page.getByRole("button", { name: "Enter" }).click();
    await page.goto("/admin?tab=content");
}

test.describe("Admin Content tab", () => {
    test("edits the ceremony, reviews the change, saves, and the site shows it", async ({ page }) => {
        await signInAsAdmin(page);

        await openCeremony(page);

        await page.getByLabel("Title").fill("Garden Ceremony");
        await page.getByLabel("Ends", { exact: true }).fill("15:30");
        await expect(page.getByText("2 changes", { exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Review changes" }).click();

        const dialog = page.getByRole("dialog", { name: "Review Ceremony changes" });
        await expect(dialog.getByText("Garden Ceremony")).toBeVisible();
        await expect(dialog.getByText("3:30 PM")).toBeVisible();
        await dialog.getByLabel("Your name").fill("Demo Admin");
        await dialog.getByRole("button", { name: "Save and publish" }).click();

        await expect(page.getByRole("status").filter({ hasText: "Ceremony saved" })).toBeVisible();

        // Admins are sent to /admin, so sign in as a demo guest to see what guests read.
        await page.evaluate(() => localStorage.removeItem("wedding-access-session-v2"));
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();
        await expect(page.getByText("Garden Ceremony")).toBeAttached();
        await expect(page.getByText("11:00 AM - 3:30 PM")).toBeAttached();
    });

    test("shows the end-before-start error and warns about a kept map link", async ({ page }) => {
        await signInAsAdmin(page);
        await openCeremony(page);

        await page.getByLabel("Ends", { exact: true }).fill("09:00");
        await page.getByRole("button", { name: "Review changes" }).click();
        await expect(page.getByText("The end must be after the start.")).toBeVisible();

        await page.getByLabel("Ends", { exact: true }).fill("14:00");
        await page.getByLabel("Venue").fill("Another Hall");
        await expect(page.getByText("The venue changed, but the exact map link did not.")).toBeVisible();
        await page.getByRole("button", { name: "Clear link" }).first().click();
        await expect(page.getByText("The venue changed, but the exact map link did not.")).toHaveCount(0);
    });

    test("asks before leaving the editor with unsaved changes", async ({ page }) => {
        await signInAsAdmin(page);
        await openCeremony(page);

        await page.getByLabel("Attire").fill("Changed attire");
        const back = page.getByRole("button", { name: "Back to sections" });
        if (await back.isVisible()) {
            await back.click();
        } else {
            await page.getByRole("button", { name: /Dinner/ }).click();
        }
        const prompt = page.getByRole("dialog", { name: "Unsaved changes" });
        await expect(prompt).toBeVisible();
        await prompt.getByRole("button", { name: "Keep editing" }).click();
        await expect(page.getByLabel("Attire")).toHaveValue("Changed attire");
    });
});
