import { expect, test, type Page } from "@playwright/test";

// Phones open the list first; wide screens already show the Ceremony editor beside it.
async function openCeremony(page: Page) {
    await expect(page.getByRole("navigation", { name: "Site content sections" })).toBeVisible();
    if (!(await page.getByRole("heading", { name: "Ceremony" }).isVisible())) {
        await page.getByRole("button", { name: /Ceremony/ }).click();
    }
    await expect(page.getByRole("heading", { name: "Ceremony" })).toBeVisible();
}

// Seeds the dev API's admin session before the first load, so each test opens the editor with one
// page load instead of three (sign-in page, redirect, deep link). That is what timed out under load.
async function signInAsAdmin(page: Page) {
    await page.addInitScript(() => {
        // Seed once per tab: the guest steps later clear the session and must stay signed out.
        if (sessionStorage.getItem("e2e-admin-seeded")) return;
        sessionStorage.setItem("e2e-admin-seeded", "1");
        const expiresAt = Date.now() + 60 * 60 * 1000;
        localStorage.setItem(
            "wedding-access-session-v2",
            JSON.stringify({ role: "admin", expiresAt, token: `admin:${expiresAt}:local-dev` }),
        );
    });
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

    test("edits the story with blank-line paragraphs and the guest site shows them", async ({ page }) => {
        await signInAsAdmin(page);
        await page.getByRole("button", { name: /Our story/ }).click();

        await page.getByRole("textbox", { name: "Story" }).fill("First demo paragraph.\n\n\n\nSecond demo paragraph.");
        await page.getByRole("button", { name: "Review changes" }).click();
        const dialog = page.getByRole("dialog", { name: "Review Our story changes" });
        await expect(dialog.getByText("Second demo paragraph.")).toBeVisible();
        await dialog.getByLabel("Your name").fill("Demo Admin");
        await dialog.getByRole("button", { name: "Save and publish" }).click();
        await expect(page.getByRole("status").filter({ hasText: "Our story saved" })).toBeVisible();

        await page.evaluate(() => localStorage.removeItem("wedding-access-session-v2"));
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();
        await expect(page.getByText("First demo paragraph.")).toBeAttached();
        await expect(page.getByText("Second demo paragraph.")).toBeAttached();
    });

    test("edits FAQ items in place and hides the section from guests once it is emptied", async ({ page }) => {
        await signInAsAdmin(page);
        await page.getByRole("button", { name: /FAQ/ }).click();

        const toggles = page.locator('button[aria-controls^="item-body-"][aria-expanded="false"]');
        await toggles.first().click();
        await page.getByLabel("Question", { exact: true }).fill("Where do we park?");
        await page.getByRole("button", { name: /^Move .* down$/ }).first().click();
        await expect(page.getByText(/^2 changes?$/)).toBeVisible();
        await page.getByRole("button", { name: "Discard" }).click();
        await expect(page.getByText("No changes yet")).toBeVisible();

        // Delete every item.
        while ((await page.locator('button[aria-controls^="item-body-"]').count()) > 0) {
            if ((await toggles.count()) > 0) await toggles.first().click();
            await page.getByRole("button", { name: /^Delete / }).first().click();
        }
        await expect(page.getByText(/Guests won.t see this section/)).toBeVisible();
        await page.getByRole("button", { name: "Review changes" }).click();
        const dialog = page.getByRole("dialog", { name: "Review FAQ changes" });
        await dialog.getByLabel("Your name").fill("Demo Admin");
        await dialog.getByRole("button", { name: "Save and publish" }).click();
        await expect(page.getByRole("status").filter({ hasText: "FAQ saved" })).toBeVisible();

        await page.evaluate(() => localStorage.removeItem("wedding-access-session-v2"));
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();
        await expect(page.locator("#qa")).toBeAttached();
        await expect(page.locator("#faq")).toHaveCount(0);
    });

    test("loads an older version of the hero into the editor as unsaved edits, then reviews and saves it", async ({ page }) => {
        await signInAsAdmin(page);
        await page.getByRole("button", { name: /Hero/ }).click();

        const original = await page.getByLabel("Headline").inputValue();
        await page.getByLabel("Headline").fill("A Different Headline");
        await page.getByRole("button", { name: "Review changes" }).click();
        let dialog = page.getByRole("dialog", { name: "Review Hero changes" });
        await dialog.getByLabel("Your name").fill("Demo Admin");
        await dialog.getByRole("button", { name: "Save and publish" }).click();
        await expect(page.getByRole("status").filter({ hasText: "Hero saved" })).toBeVisible();

        await page.getByRole("button", { name: /Versions/ }).click();
        const panel = page.getByRole("dialog", { name: "Hero versions" });
        await expect(panel.getByText("Original text")).toBeVisible();
        await panel.getByRole("button", { name: "Load Original text" }).click();

        await expect(page.getByLabel("Headline")).toHaveValue(original);
        await expect(page.getByText("1 change", { exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Review changes" }).click();
        dialog = page.getByRole("dialog", { name: "Review Hero changes" });
        await dialog.getByRole("button", { name: "Save and publish" }).click();
        await expect(page.getByRole("status").filter({ hasText: "Hero saved" })).toBeVisible();
    });
});
