import { expect, test, type Locator, type Page } from "@playwright/test";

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

    test("shows the monogram ring while signing in, then the sealed envelope", async ({ page }) => {
        let release: () => void = () => undefined;
        const held = new Promise<void>((resolve) => (release = resolve));
        await page.route("**/api/auth/login", async (route) => {
            await held;
            await route.fulfill(signInReply());
        });
        await page.goto("/invite#held-in-the-post");

        await expect(page.getByRole("status")).toHaveText("Your invitation is on its way…");
        await expect(page.locator(".invite-ring")).toHaveCSS("opacity", "1");
        await expect(page.locator(".invite-letter")).toHaveCSS("opacity", "0");
        await expect(page.getByRole("button", { name: "Open your invitation" })).toHaveCount(0);

        release();
        const seal = page.getByRole("button", { name: "Open your invitation" });
        await expect(seal).toBeEnabled();
        await expect(page.getByText("You’re invited")).toBeVisible();
        await expect(page.locator(".invite-letter")).toHaveCSS("opacity", "1");
        await expect(page.locator(".invite-ring")).toHaveCount(0);
        await expect(page.getByRole("status")).toHaveCount(0);
    });

    test("keeps the ring on a failed sign-in and loads again on Try again", async ({ page }) => {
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

test.describe("Invite stage on a 320px phone", () => {
    test.use({ viewport: { width: 320, height: 568 } });

    const longName = "Christopher & Alexandrina-Genevieve Tan-O’Sullivan";

    const sidewaysOverflow = (page: Page) =>
        page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

    test("is light, and lines the envelope with toile", async ({ page }) => {
        await page.goto("/invite#daniel-tan-maple");
        await expect(page.getByRole("button", { name: "Open your invitation" })).toBeEnabled();
        // The page behind the stage shows beside the scrollbar and when a phone overscrolls.
        await expect(page.locator("html")).toHaveCSS("background-color", "rgb(244, 235, 221)");
        await expect(page.locator(".invite-env-flap-liner")).toHaveCSS("background-image", /art-toile/);
        await expect(page.getByText("You’re invited")).toHaveCSS("color", "rgb(90, 98, 42)");
    });

    test("fits a long guest name, the drawing, the names and the date on the card", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto("/invite#daniel-tan-maple");
        const cover = page.locator(".invite-card-cover");
        const guests = cover.getByText("Daniel Tan, Grace Tan & family");
        await guests.evaluate((el, name) => (el.textContent = name), longName);
        expect(await cover.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);

        await page.getByRole("button", { name: "Open your invitation" }).click();
        await expect(page.getByRole("heading", { level: 1, name: /Yi Jia & Rachel/ })).toBeFocused();
        await expect(page.locator(".invite-unit")).toHaveCSS("opacity", "1");

        const names = page.getByText("Yi Jia & Rachel", { exact: true });
        await expect(names).toHaveCSS("font-family", /Alex Brush/);
        const box = async (target: Locator) => (await target.boundingBox())!;
        const top = await box(page.locator(".invite-card-top"));
        const parts = [
            await box(page.getByText("You are warmly invited")),
            await box(page.locator(".invite-card-top img")),
            await box(names),
            await box(page.locator(".invite-card-top").getByText(/19 June 2027/)),
        ];
        // Inside the double frame (8px), in order, none on top of another.
        expect(parts[0].y).toBeGreaterThanOrEqual(top.y + 9);
        parts.slice(1).forEach((part, index) => expect(part.y).toBeGreaterThanOrEqual(parts[index].y + parts[index].height - 1));
        expect(parts[3].y + parts[3].height).toBeLessThanOrEqual(top.y + top.height);
        expect(await names.evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const text = range.getBoundingClientRect();
            const card = el.closest(".invite-card-top")!.getBoundingClientRect();
            return text.left >= card.left + 12 && text.right <= card.right - 12;
        })).toBe(true);

        const bottom = page.locator(".invite-card-bottom");
        const events = await box(bottom.getByRole("list"));
        const lower = await box(bottom);
        expect(events.y).toBeGreaterThanOrEqual(lower.y + 8);
        expect(events.y + events.height).toBeLessThanOrEqual(lower.y + lower.height - 12);
        expect(await sidewaysOverflow(page)).toBe(0);
    });

    test("shows a failed load in plum with both ways on", async ({ page }) => {
        await page.route("**/api/auth/login", (route) => route.abort());
        await page.goto("/invite#lost-in-the-post");

        const alert = page.getByRole("alert");
        await expect(alert).toHaveCSS("color", "rgb(133, 49, 95)");
        await expect(alert).toHaveCSS("background-color", "rgb(255, 238, 238)");
        await expect(page.getByRole("button", { name: "Try again" })).toHaveCSS("background-color", "rgb(75, 82, 34)");
        await expect(page.getByRole("button", { name: "Enter your password instead" })).toHaveCSS("color", "rgb(75, 82, 34)");
        expect(await sidewaysOverflow(page)).toBe(0);
    });
});
