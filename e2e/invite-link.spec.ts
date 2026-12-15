import { expect, test } from "@playwright/test";

const gateText = "Enter your invite password to view wedding details and RSVP.";

test.describe("Personal invite link", () => {
    test("signs the guest in without typing and wipes the password from the address", async ({ page }) => {
        await page.goto("/invite#daniel-tan-maple");

        await expect(page).toHaveURL(/\/$/);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.getByText(gateText)).toBeHidden();
        expect(page.url()).not.toContain("daniel-tan-maple");

        // The password is gone from history too.
        await page.goBack();
        expect(page.url()).not.toContain("daniel-tan-maple");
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
