import { expect, test } from "@playwright/test";

const gateText = "Enter your invite password to view wedding details and RSVP.";

/** A sign-in reply for the demo family, sent for a link whose password only the route knows. */
function signInReply() {
    const expiresAt = Date.now() + 60 * 60 * 1000;
    const sessionId = `full:${expiresAt}:e2e`;
    return {
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ role: "full", expiresAt, token: sessionId, inviteGroupId: "demo-family-tan" }),
    };
}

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

    test("flies the winged letter while signing in, then lands as the sealed envelope", async ({ page }) => {
        let release: () => void = () => undefined;
        const held = new Promise<void>((resolve) => (release = resolve));
        await page.route("**/api/auth/login", async (route) => {
            await held;
            await route.fulfill(signInReply());
        });
        await page.goto("/invite#held-in-the-post");

        await expect(page.getByRole("status")).toHaveText("Your invitation is on its way…");
        await expect(page.getByRole("button", { name: "Open your invitation" })).toHaveCount(0);

        release();
        const seal = page.getByRole("button", { name: "Open your invitation" });
        await expect(seal).toBeEnabled();
        await expect(page.getByText("You’re invited")).toBeVisible();
        await expect(page.getByRole("status")).toHaveCount(0);
    });

    test("rests the letter on a failed sign-in and flies again on Try again", async ({ page }) => {
        let fail = true;
        await page.route("**/api/auth/login", (route) => (fail ? route.abort() : route.fulfill(signInReply())));
        await page.goto("/invite#lost-in-the-post");

        const message = page.getByRole("alert");
        await expect(message).toHaveText(/couldn't reach the site/);
        await expect(message).toBeFocused();
        await expect(page.getByRole("button", { name: "Enter your password instead" })).toBeVisible();

        fail = false;
        await page.getByRole("button", { name: "Try again" }).click();
        await expect(page.getByRole("button", { name: "Open your invitation" })).toBeEnabled();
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

    test("asks for the password on a bare /invite, then opens the envelope", async ({ page }) => {
        // A link preview tap can drop the #password.
        await page.goto("/invite");

        await expect(page.getByText("Enter the password from your invitation to open it.")).toBeVisible();
        await expect(page.getByRole("alert")).toHaveCount(0);
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();

        await expect(page.getByRole("button", { name: "Open your invitation" })).toBeEnabled();
        await expect(page).toHaveURL(/\/invite$/);
    });

    test("shows a signed-in guest their envelope again on a bare /invite", async ({ page }) => {
        await page.goto("/invite#daniel-tan-maple");
        await expect(page.getByRole("button", { name: "Open your invitation" })).toBeEnabled();

        await page.goto("/invite");
        await expect(page.getByRole("button", { name: "Open your invitation" })).toBeEnabled();
        await expect(page.getByText(gateText)).toBeHidden();
    });

    test("opens the admin dashboard when the admin signs in on a bare /invite", async ({ page }) => {
        await page.goto("/invite");
        await page.getByPlaceholder("Password").fill("admin");
        await page.getByRole("button", { name: "Enter" }).click();
        await expect(page).toHaveURL(/\/admin$/);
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
