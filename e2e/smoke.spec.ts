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

    test("signs in with an invite password and displays the wedding site", async ({ page }) => {
        await page.goto("/");

        await page.getByPlaceholder("Password").fill("demo-family-tan");
        await page.getByRole("button", { name: "Enter" }).click();

        await expect(page.getByRole("main")).toBeVisible();
        await expect(
            page.getByText("Enter your invite password to view wedding details and RSVP."),
        ).toBeHidden();
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });

    test("keeps a guest signed in across a new tab and a reload", async ({ page, context }) => {
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("demo-family-tan");
        await page.getByRole("button", { name: "Enter" }).click();
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

        await page.reload();
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

        const secondTab = await context.newPage();
        await secondTab.goto("/");
        await expect(secondTab.getByPlaceholder("Password")).toBeHidden();
        await expect(secondTab.getByRole("heading", { level: 1 })).toBeVisible();
    });

    test("signs in as admin and redirects to the admin dashboard", async ({ page }) => {
        await page.goto("/");

        await page.getByPlaceholder("Password").fill("admin");
        await page.getByRole("button", { name: "Enter" }).click();

        await expect(page).toHaveURL(/\/admin$/);
        await expect(page.getByRole("main")).toBeVisible();
    });
});

test.describe("Dinner details visibility", () => {
    test("dinner invitees see the dinner card after signing in", async ({ page }) => {
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("demo-family-tan");
        await page.getByRole("button", { name: "Enter" }).click();

        await expect(page.getByText("Demo Banquet Hall")).toBeVisible();
    });

    test("lunch-only guests see no dinner card or dinner copy", async ({ page }) => {
        await page.goto("/");
        await page.getByPlaceholder("Password").fill("demo-lee-and-partner");
        await page.getByRole("button", { name: "Enter" }).click();

        await expect(page.getByText("Church Wedding Ceremony & Lunch Buffet")).toBeVisible();
        await expect(page.getByText("Demo Banquet Hall")).toHaveCount(0);
        await expect(page.getByText(/dinner|banquet|evening/i)).toHaveCount(0);
    });

    test("a saved dinner-level session without dinner details signs in again", async ({ page }) => {
        await page.goto("/");
        await page.evaluate(() => {
            localStorage.setItem(
                "wedding-access-session-v2",
                JSON.stringify({
                    role: "full",
                    expiresAt: Date.now() + 60_000,
                    token: "stale",
                    inviteGroupId: "demo-family-tan",
                }),
            );
        });
        await page.reload();

        await expect(page.getByPlaceholder("Password")).toBeVisible();
    });
});
