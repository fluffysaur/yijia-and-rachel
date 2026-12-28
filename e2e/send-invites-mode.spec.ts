import { expect, test, type Page } from "@playwright/test";
import { seedAdminSession } from "./support/adminSession";

// Demo mode has no RSVP deadline, and sending is blocked without one.
const settingsKey = "wedding-demo-rsvp-settings";
const invitesKey = "wedding-demo-invite-groups-v3";

// Four fictional invites that are all still to send, so the walk has something to step through.
const queuedInvites = ["Ada Demo", "Bo Sample", "Cy Example", "Di Placeholder"].map((name, index) => ({
    id: `send-demo-${index}`,
    groupName: name,
    category: "Friends",
    sortOrder: index,
    guests: [{ id: `send-demo-guest-${index}`, sortOrder: 0, name, dinnerInvited: index % 2 === 1 }],
}));

async function open(page: Page, { deadline = true }: { deadline?: boolean } = {}) {
    await page.addInitScript(
        ({ key, withDeadline, invitesStorageKey, invites }) => {
            if (withDeadline && !localStorage.getItem(key)) {
                localStorage.setItem(key, JSON.stringify({ rsvpDeadline: "2027-04-30T16:30:00.000Z" }));
            }
            if (!localStorage.getItem(invitesStorageKey)) localStorage.setItem(invitesStorageKey, JSON.stringify(invites));
        },
        { key: settingsKey, withDeadline: deadline, invitesStorageKey: invitesKey, invites: queuedInvites },
    );
    await seedAdminSession(page);
    await page.goto("/admin");
    const entry = sendEntry(page);
    // The button shows 0 left until the invites have loaded.
    await expect(entry).toHaveText(/^(Send invites \(4 left\)|Send4)$/);
    await expect(entry).toBeEnabled();
    return entry;
}

// Phones show "Send invites (4 left)"; from lg up the header shows "Send" with a count chip.
function sendEntry(page: Page) {
    return page.getByRole("button", { name: /^Send (invites \(\d+ left\)|\d+ invites? left to send)$/ });
}

function leftCount(label: string | null) {
    return Number(/(\d+)/.exec(label ?? "")?.[1]);
}

test.describe("Send invites mode", () => {
    test("walks the queue: skip goes to the end, sent can be undone, summary lists the skipped", async ({ page }) => {
        const entry = await open(page);
        const left = leftCount(await entry.textContent());
        expect(left).toBe(4);
        await entry.click();

        const mode = page.getByRole("dialog", { name: "Send invites" });
        await expect(mode.getByText(`1 of ${left}`)).toBeVisible();
        const first = await mode.getByRole("heading", { level: 3 }).textContent();
        await expect(mode.getByText("Next:")).toBeVisible();

        // The app buttons open the share pages with the message filled in.
        await expect(mode.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
        await expect(mode.getByRole("link", { name: "Telegram" })).toHaveAttribute(
            "href",
            /^https:\/\/t\.me\/share\/url\?url=.+&text=/,
        );

        // Sent is always enabled and turns olive only after an app was opened.
        const sent = mode.getByRole("button", { name: "Sent" });
        await expect(sent).toBeEnabled();
        await expect(sent).not.toHaveClass(/(^|\s)bg-olive(!|\s|$)/);
        const popup = page.waitForEvent("popup").catch(() => null);
        await mode.getByRole("link", { name: "WhatsApp" }).evaluate((link) => {
            link.addEventListener("click", (event) => event.preventDefault());
            (link as HTMLElement).click();
        });
        void popup;
        await expect(sent).toHaveClass(/(^|\s)bg-olive(!|\s|$)/);

        // Skip moves to the next card.
        await mode.getByRole("button", { name: "Skip" }).click();
        await expect(mode.getByText(`2 of ${left}`)).toBeVisible();
        await expect(mode.getByRole("heading", { level: 3 })).not.toHaveText(first ?? "");

        // Sent saves at once and shows an Undo bar; Undo brings the card back.
        const second = await mode.getByRole("heading", { level: 3 }).textContent();
        await sent.click();
        const bar = page.getByRole("status").filter({ hasText: "sent" });
        await expect(bar).toContainText(`Marked ${second} sent`);
        await bar.getByRole("button", { name: "Undo" }).click();
        await expect(mode.getByRole("heading", { level: 3 })).toHaveText(second ?? "");

        // Send or skip everything; the summary counts them.
        await sent.click();
        for (let remaining = left - 2; remaining > 0; remaining -= 1) {
            await mode.getByRole("button", { name: "Skip" }).click();
        }
        await expect(mode.getByText("All done")).toBeVisible();
        await expect(mode.getByText(`1 sent · ${left - 1} skipped`)).toBeVisible();
        await expect(mode.getByRole("listitem")).toHaveCount(left - 1);
        await mode.getByRole("button", { name: "Back to invites" }).click();
        await expect(mode).toBeHidden();
        await expect(sendEntry(page)).toHaveText(new RegExp(`^(Send invites \\(${left - 1} left\\)|Send${left - 1})$`));
    });

    test("a swipe left skips and a swipe right marks sent", async ({ page }) => {
        const entry = await open(page);
        const left = leftCount(await entry.textContent());
        await entry.click();
        const mode = page.getByRole("dialog", { name: "Send invites" });
        const card = mode.getByTestId("send-card");
        await expect(card).toBeVisible();

        const swipe = async (distance: number) => {
            const box = (await card.boundingBox())!;
            const y = box.y + 24;
            const x = box.x + box.width / 2;
            await page.mouse.move(x, y);
            await page.mouse.down();
            await page.mouse.move(x + distance / 2, y + 2, { steps: 4 });
            await page.mouse.move(x + distance, y + 4, { steps: 4 });
            await page.mouse.up();
        };

        await swipe(-200);
        await expect(mode.getByText(`2 of ${left}`)).toBeVisible();
        await swipe(200);
        await expect(page.getByRole("status").filter({ hasText: "Marked" })).toBeVisible();
    });

    test("shows a banner and disables sending when the RSVP deadline is missing", async ({ page }) => {
        const entry = await open(page, { deadline: false });
        await entry.click();
        const mode = page.getByRole("dialog", { name: "Send invites" });
        await expect(mode.getByRole("alert")).toContainText("Set the RSVP deadline in Settings before sending.");
        await expect(mode.getByRole("link", { name: "Set deadline" })).toBeVisible();
        await expect(mode.getByRole("button", { name: "Sent" })).toHaveCount(0);
        await expect(mode.getByRole("link", { name: "WhatsApp" })).toHaveCount(0);
    });
});
