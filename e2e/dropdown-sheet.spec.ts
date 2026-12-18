import { expect, test, type Page } from "@playwright/test";
import { seedAdminSession } from "./support/adminSession";

async function signInAsGuest(page: Page) {
    await page.goto("/");
    await page.getByPlaceholder("Password").fill("daniel-tan-maple");
    await page.getByRole("button", { name: "Enter" }).click();
    const trigger = page.getByRole("button", { name: /add to calendar/i }).first();
    await trigger.scrollIntoViewIfNeeded();
    return trigger;
}

test.describe("Dropdowns on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("Add to calendar opens as a bottom sheet and dismisses by x, backdrop and Escape", async ({ page }) => {
        const trigger = await signInAsGuest(page);

        await trigger.click();
        const sheet = page.getByRole("dialog", { name: "Add to calendar" });
        await expect(sheet).toBeVisible();
        // Edge to edge (as wide as the backdrop) and flush with the bottom once the slide-in settles.
        const backdrop = page.getByTestId("dropdown-sheet-backdrop");
        await expect
            .poll(async () => {
                const [sheetBox, backdropBox] = [await sheet.boundingBox(), await backdrop.boundingBox()];
                return [sheetBox?.x, sheetBox?.width === backdropBox?.width, sheetBox!.y + sheetBox!.height === backdropBox?.height];
            })
            .toEqual([0, true, true]);
        expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");
        await expect(sheet.getByRole("link", { name: "Google Calendar" })).toBeVisible();

        await sheet.getByRole("button", { name: "Close Add to calendar" }).click();
        await expect(sheet).toBeHidden();
        await expect(trigger).toBeFocused();
        expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");

        await trigger.click();
        await page.getByTestId("dropdown-sheet-backdrop").click({ position: { x: 195, y: 20 } });
        await expect(sheet).toBeHidden();

        await trigger.click();
        await page.keyboard.press("Escape");
        await expect(sheet).toBeHidden();
        await expect(trigger).toBeFocused();
    });

    test("the admin category picker and more menu open as sheets @chromium-only", async ({ page }) => {
        await seedAdminSession(page);
        await page.goto("/admin");
        const section = page.locator("#invites");
        await expect(section.getByRole("heading", { name: "Invites", exact: true })).toBeVisible();
        await section.scrollIntoViewIfNeeded();

        await section.getByRole("button", { name: /^Category:/ }).click();
        const picker = page.getByRole("dialog", { name: "Category" });
        await expect(picker).toBeVisible();
        await picker.getByRole("radio", { name: /^Friends/ }).click();
        await expect(picker).toBeHidden();
        await expect(section.getByRole("button", { name: /^Category: Friends/ })).toBeVisible();

        await section.getByRole("button", { name: "More actions" }).first().click();
        const menu = page.getByRole("dialog", { name: "More actions" });
        await expect(menu).toBeVisible();
        await expect(menu.getByRole("menuitem").first()).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(menu).toBeHidden();
    });
});

test.describe("Dropdowns on a desktop", () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test("Add to calendar stays an anchored popover with no sheet @chromium-only", async ({ page }) => {
        const trigger = await signInAsGuest(page);

        await trigger.click();
        await expect(page.getByRole("link", { name: "Google Calendar" }).first()).toBeVisible();
        await expect(page.getByRole("dialog", { name: "Add to calendar" })).toHaveCount(0);
        await expect(page.getByTestId("dropdown-sheet-backdrop")).toHaveCount(0);
        expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");

        await page.keyboard.press("Escape");
        await expect(trigger).toHaveAttribute("aria-expanded", "false");
    });
});
