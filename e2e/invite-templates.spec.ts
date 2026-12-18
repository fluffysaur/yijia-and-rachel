import { expect, test, type Page } from "@playwright/test";
import { seedAdminSession } from "./support/adminSession";

// Demo mode has no RSVP deadline, and sending is blocked without one.
const settingsKey = "wedding-demo-rsvp-settings";

async function prepare(page: Page) {
    await page.addInitScript((key) => {
        if (!localStorage.getItem(key)) {
            localStorage.setItem(key, JSON.stringify({ rsvpDeadline: "2027-04-30T16:30:00.000Z" }));
        }
        // Stub the clipboard: a real copy needs permissions.
        const copied: string[] = [];
        (window as unknown as { __copied: string[] }).__copied = copied;
        Object.defineProperty(navigator, "clipboard", {
            value: { writeText: async (text: string) => void copied.push(text) },
            configurable: true,
        });
    }, settingsKey);
}

// Signs in through the password form. Only the deep-link test needs it; the others seed the session.
async function signInAsAdmin(page: Page) {
    await page.getByPlaceholder("Password").fill("admin");
    await page.getByRole("button", { name: "Enter" }).click();
}

test.describe("Invite templates and send flow", () => {
    test("a deep link to the template editor survives sign-in and scrolls to it", async ({ page }) => {
        await prepare(page);
        await page.goto("/admin?tab=settings#invite-message-settings");
        await signInAsAdmin(page);

        await expect(page).toHaveURL(/\/admin\?tab=settings#invite-message-settings$/);
        await expect(page.getByRole("heading", { name: "Invite Message Templates" })).toBeInViewport();
    });

    test("sends an invite: copy never marks, only confirming does", async ({ page, isMobile }) => {
        await prepare(page);
        await seedAdminSession(page);
        await page.goto("/admin");

        // Desktop: the Not invited status icon is a button. Phone: tap a Not invited row, then Send invite message.
        const phoneList = page.getByRole("list", { name: "Invites list" });
        const notInvited = isMobile
            ? phoneList.getByRole("img", { name: "Not invited" })
            : page.getByRole("button", { name: "Not invited: send the invite message" });
        const openFirst = async () => {
            if (isMobile) {
                await phoneList
                    .getByRole("button", { name: /^Open/ })
                    .filter({ has: page.getByRole("img", { name: "Not invited" }) })
                    .first()
                    .click();
                await page.getByRole("button", { name: "Send invite message" }).click();
            } else {
                await notInvited.first().click();
            }
        };
        // Wait for the list to render first: counting an empty page would make `before` 0.
        await expect(notInvited.first()).toBeVisible();
        const before = await notInvited.count();
        await openFirst();

        const dialog = page.getByRole("dialog", { name: "Invite Message" });
        await dialog.getByRole("button", { name: "Send", exact: true }).click();
        await dialog.getByRole("button", { name: "Send WhatsApp" }).click();
        await expect(dialog.getByText("Did you send it?")).toBeVisible();

        const copied = await page.evaluate(() => (window as unknown as { __copied: string[] }).__copied);
        expect(copied).toHaveLength(1);
        expect(copied[0]).toMatch(/\/invite#\S+/);
        expect(copied[0]).toContain("enter the password");

        // Try again leaves the guest unmarked.
        await dialog.getByRole("button", { name: "Try again" }).click();
        await dialog.getByRole("button", { name: "Back" }).click();
        await dialog.getByRole("button", { name: "Close Invite Message" }).click();
        await expect(notInvited).toHaveCount(before);

        // Confirming marks the guest invited.
        await openFirst();
        await dialog.getByRole("button", { name: "Send", exact: true }).click();
        await dialog.getByRole("button", { name: "Send Telegram" }).click();
        await dialog.getByRole("button", { name: "Yes, mark invited" }).click();
        await expect(dialog.getByText("Marked as invited.")).toBeVisible();
        await dialog.getByRole("button", { name: "Close Invite Message" }).click();
        await expect(notInvited).toHaveCount(before - 1);
    });

    test("edits a template, saves it, and sees it after a reload", async ({ page }) => {
        await prepare(page);
        await seedAdminSession(page);
        await page.goto("/admin?tab=settings");

        await page.getByRole("button", { name: "Edit", exact: true }).click();
        await page
            .getByLabel("Lunch-only invite template")
            .fill("Hello {inviteName}, this is an e2e wording. Reply by {rsvpDeadline}.");
        await page.getByRole("button", { name: "Save templates" }).click();
        await expect(page.getByText("Invite message templates saved.")).toBeVisible();

        await page.reload();
        await expect(page.getByRole("group", { name: "Lunch-only message preview" })).toContainText(
            "Hello Alex, Sam & family, this is an e2e wording. Reply by 1 May 2027.",
        );
    });
});
