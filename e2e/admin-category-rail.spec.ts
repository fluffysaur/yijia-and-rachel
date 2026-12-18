import { expect, test, type Page } from "@playwright/test";
import { seedAdminSession } from "./support/adminSession";

async function openInvites(page: Page) {
    await seedAdminSession(page);
    await page.goto("/admin");
    const section = page.locator("#invites");
    await expect(section.getByRole("heading", { name: "Invites", exact: true })).toBeVisible();
    await section.scrollIntoViewIfNeeded();
    return section;
}

test.describe("Category rail on a wide desktop", () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test("selects a category, combines it with search, and resets the page", async ({ page }) => {
        const section = await openInvites(page);
        const table = section.getByRole("table", { name: "Invites table" });
        const rail = section.getByRole("navigation", { name: "Invite categories" });
        await expect(rail).toBeVisible();
        await expect(section.getByRole("button", { name: /^Category:/ })).toHaveCount(0);

        // The rail lists "All invites" first and "No category" last, with "+ Add category" under it.
        const radios = rail.getByRole("radio");
        await expect(radios.first()).toContainText("All invites");
        await expect(rail.getByRole("button", { name: "+ Add category" })).toBeVisible();

        const allCount = await table.locator("[data-invite-row]").count();
        await expect(table.getByRole("rowheader").first()).toBeVisible();

        await rail.getByRole("radio", { name: /^Friends/ }).click();
        await expect(rail.getByRole("radio", { name: /^Friends/ })).toHaveAttribute("aria-checked", "true");
        await expect(table.getByRole("rowheader")).toHaveCount(0);
        const friendsRows = table.locator("[data-invite-row]");
        expect(await friendsRows.count()).toBeLessThan(allCount);
        for (const category of await friendsRows.evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.categoryKey))) {
            expect(category).toBe("Friends");
        }

        // Reordering stays on for a category alone; a search turns it off with a note.
        await expect(friendsRows.first()).toHaveClass(/cursor-grab/);
        await section.getByLabel("Filter invites").fill("zzz-no-such-guest");
        await expect(section.getByText("No invites match").filter({ visible: true })).toBeVisible();
        await expect(section.getByText("Clear the search and filters to reorder or add invites.")).toBeVisible();
        await section.getByRole("button", { name: "Clear filters" }).filter({ visible: true }).click();
        await expect(rail.getByRole("radio", { name: /^All invites/ })).toHaveAttribute("aria-checked", "true");
        await expect(table.locator("[data-invite-row]")).toHaveCount(allCount);
    });

    test("the rail works from the keyboard", async ({ page }) => {
        const section = await openInvites(page);
        const rail = section.getByRole("navigation", { name: "Invite categories" });
        await rail.getByRole("radio").first().focus();
        await page.keyboard.press("ArrowDown");
        await expect(rail.getByRole("radio").nth(1)).toHaveAttribute("aria-checked", "true");
        await expect(rail.getByRole("radio").nth(1)).toBeFocused();
        await page.keyboard.press("ArrowUp");
        await expect(rail.getByRole("radio").first()).toHaveAttribute("aria-checked", "true");
    });

    test("dragging an invite onto a rail category moves it to the end, and Undo puts it back", async ({ page }) => {
        const section = await openInvites(page);
        const table = section.getByRole("table", { name: "Invites table" });
        const rail = section.getByRole("navigation", { name: "Invite categories" });

        const row = table.locator("[data-invite-row]").first();
        const fromCategory = await row.getAttribute("data-category-key");
        const rowName = (await row.getByRole("button", { name: /^Expand/ }).innerText()).trim();
        const target = fromCategory === "Friends" ? "Family" : "Friends";
        const rowIds = () => table.locator("[data-invite-row]").evaluateAll((rows) => rows.map((r) => (r as HTMLElement).dataset.inviteRow));
        const before = await rowIds();

        const handle = row.getByRole("button", { name: /^Expand/ });
        const from = (await handle.boundingBox())!;
        const to = (await rail.getByRole("radio", { name: new RegExp(`^${target}`) }).boundingBox())!;
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
        await page.mouse.up();

        await expect(section.getByRole("status")).toContainText(`Moved ${rowName} to ${target}`);
        const targetBody = table.locator(`tbody[data-drop-category='${target}']`);
        await expect(targetBody.locator("[data-invite-row]").last()).toContainText(rowName);

        await section.getByRole("button", { name: "Undo" }).click();
        await expect(section.getByRole("status")).toHaveCount(0);
        await expect.poll(rowIds).toEqual(before);
    });
});

test.describe("Category picker below xl", () => {
    for (const viewport of [
        { width: 1024, height: 768 },
        { width: 390, height: 844 },
    ]) {
        test(`opens the same list from a full-width picker at ${viewport.width}px`, async ({ page }) => {
            await page.setViewportSize(viewport);
            const section = await openInvites(page);
            await expect(section.getByRole("navigation", { name: "Invite categories" })).toHaveCount(0);

            const picker = section.getByRole("button", { name: "Category: All categories" });
            await expect(picker).toBeVisible();
            const search = (await section.getByLabel("Filter invites").boundingBox())!;
            const box = (await picker.boundingBox())!;
            expect(box.y).toBeGreaterThan(search.y);
            // Full width: the picker spans the card, not just the search box.
            expect(box.width).toBeGreaterThan((await section.boundingBox())!.width - 64);

            const visible = viewport.width >= 1024 ? section.getByRole("table", { name: "Invites table" }) : section.getByRole("list", { name: "Invites list" });
            const listTopBefore = (await visible.boundingBox())!.y;

            // Below sm the list opens as a bottom sheet portalled to the body, so look it up on the page.
            const options = viewport.width < 640 ? page.getByRole("dialog", { name: "Category" }) : section;

            await picker.click();
            await expect(options.getByRole("radiogroup", { name: "Category" }).getByRole("radio").first()).toContainText("All invites");
            // Opening the picker floats over the list and must not push content down.
            expect(Math.abs((await visible.boundingBox())!.y - listTopBefore)).toBeLessThan(2);

            await options.getByRole("radio", { name: /^Friends/ }).click();
            await expect(section.getByRole("button", { name: "Category: Friends" })).toBeVisible();
            await expect(page.getByRole("radiogroup")).toHaveCount(0);

            await expect(visible.getByRole("heading", { name: /Family/ })).toHaveCount(0);
            if (viewport.width >= 1024) {
                await expect(visible.locator("[data-invite-row]").first()).toHaveAttribute("data-category-key", "Friends");
            }
        });
    }
});

test.describe("Slim invites layout", () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test("shows a one-line summary, one header row and one toolbar row", async ({ page }) => {
        const section = await openInvites(page);
        const line = page.getByRole("button", { name: /invites replied/ });
        await expect(line).toBeVisible();
        await expect(line).toHaveAttribute("aria-expanded", "false");
        await expect(page.getByRole("region", { name: "Summary" })).toHaveCount(0);
        await line.click();
        await expect(page.getByRole("region", { name: "Summary" })).toBeVisible();
        await line.click();

        // The header holds the title and Send, Fullscreen and ⋯ in one row; the Notion actions live in ⋯.
        const title = section.getByRole("heading", { name: "Invites", exact: true });
        const send = section.getByRole("button", { name: /^(Send|All sent)/ });
        const more = section.getByRole("button", { name: "More invite actions" });
        const titleBox = (await title.boundingBox())!;
        const moreBox = (await more.boundingBox())!;
        expect(Math.abs(titleBox.y + titleBox.height / 2 - (moreBox.y + moreBox.height / 2))).toBeLessThan(24);
        await expect(send).toBeVisible();
        await expect(section.getByRole("button", { name: "Fullscreen table (Esc to exit)" })).toBeVisible();
        expect(titleBox.height).toBeLessThan(48);
        await more.click();
        await expect(page.getByRole("menuitem")).toHaveText([
            /Update Notion/,
            /Review Notion edits/,
            /Refresh/,
            /Export CSV/,
            /Edit templates/,
        ]);
        await page.keyboard.press("Escape");
        await expect(more).toBeFocused();

        // Switch, search and Filters share a row; table rows are 48px.
        const master = section.getByRole("button", { name: "Master" });
        const filters = section.getByRole("button", { name: "Filters" });
        const masterBox = (await master.boundingBox())!;
        const filtersBox = (await filters.boundingBox())!;
        expect(Math.abs(masterBox.y - filtersBox.y)).toBeLessThan(4);
        const row = section.getByRole("table", { name: "Invites table" }).locator("[data-invite-row]").first();
        expect((await row.boundingBox())!.height).toBeCloseTo(48, 0);
        await expect(section.getByRole("list", { name: "Legend" })).toBeVisible();
    });
});
