import type { Page } from "@playwright/test";

/**
 * Seeds the dev API's admin session before the first page load, so a test opens an admin page with
 * one load instead of three (sign-in page, redirect, deep link). Those extra cold Vite loads are what
 * timed out under parallel load. Call it before `page.goto`.
 */
export async function seedAdminSession(page: Page) {
    await page.addInitScript(() => {
        // Seed once per tab: steps that sign out later (or reload) must keep the state they set.
        if (sessionStorage.getItem("e2e-admin-seeded")) return;
        sessionStorage.setItem("e2e-admin-seeded", "1");
        const expiresAt = Date.now() + 60 * 60 * 1000;
        localStorage.setItem(
            "wedding-access-session-v2",
            JSON.stringify({ role: "admin", expiresAt, token: `admin:${expiresAt}:local-dev` }),
        );
    });
}
