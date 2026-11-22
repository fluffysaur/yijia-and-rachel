import { expect, test } from "@playwright/test";

test.describe("Entry Gate & Navigation Smoke", () => {
    test("renders password gate and rejects an invalid password", async ({ page }) => {
        await page.goto("/");

        await expect(
            page.getByText("Enter your invite password to view wedding details and RSVP."),
        ).toBeVisible();

        const passwordInput = page.getByPlaceholder("Password");
        const submitButton = page.getByRole("button", { name: "Enter" });

        await expect(submitButton).toBeDisabled();
        await passwordInput.fill("wrong-password");
        await expect(submitButton).toBeEnabled();
        await submitButton.click();

        await expect(page.getByText("Invalid password.")).toBeVisible();
    });

    test("signs in as a full guest and displays the wedding site", async ({ page }) => {
        await page.goto("/");

        await page.getByPlaceholder("Password").fill("dinner");
        await page.getByRole("button", { name: "Enter" }).click();

        await expect(page.getByRole("main")).toBeVisible();
        await expect(
            page.getByText("Enter your invite password to view wedding details and RSVP."),
        ).toBeHidden();
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });

    test("signs in as admin and redirects to the admin dashboard", async ({ page }) => {
        await page.goto("/");

        await page.getByPlaceholder("Password").fill("admin");
        await page.getByRole("button", { name: "Enter" }).click();

        await expect(page).toHaveURL(/\/admin$/);
        await expect(page.getByRole("main")).toBeVisible();
    });
});
