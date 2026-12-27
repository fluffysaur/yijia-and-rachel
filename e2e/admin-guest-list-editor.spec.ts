import { expect, test, type Page } from "@playwright/test";

async function openInvites(page: Page) {
    await page.goto("/");
    await page.getByPlaceholder("Password").fill("admin");
    await page.getByRole("button", { name: "Enter" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    const section = page.locator("#invites");
    await section.scrollIntoViewIfNeeded();
    return section;
}

test.describe("Guest list editor on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("adds, reorders, edits people and removes an invite", async ({ page }) => {
        const section = await openInvites(page);
        const list = section.getByRole("list", { name: "Invites list" });
        await expect(list.getByRole("heading", { name: /Family/ })).toBeVisible();
        await expect(list.getByRole("heading", { name: /Friends/ })).toBeVisible();

        // Each category ends with an add link: add an invite there, then move it from its action sheet.
        await expect(section.getByRole("button", { name: "Add invites", exact: true })).toHaveCount(0);
        await list.getByRole("button", { name: "Add invite to Family" }).click();
        await page.getByLabel("New invite name").fill("Casey Demo");
        await page.getByRole("button", { name: "Add", exact: true }).click();
        const casey = list.getByRole("button", { name: "Open Casey Demo", exact: true });
        await expect(casey).toBeVisible();

        await casey.click();
        const actions = page.getByRole("dialog", { name: "Casey Demo" });
        await expect(actions.getByRole("button", { name: "Move up" })).toBeEnabled();
        await actions.getByRole("button", { name: "Move up" }).click();
        await page.keyboard.press("Escape");
        await expect(actions).toBeHidden();

        const openEditor = async (name: string) => {
            await list.getByRole("button", { name: `Open ${name}`, exact: true }).click();
            await page.getByRole("button", { name: "Edit invite and guests" }).click();
        };

        // The Edit Invite sheet: set a category, add a child, save.
        await openEditor("Casey Demo");
        const sheet = page.getByRole("dialog", { name: "Edit Invite & RSVP" });
        await sheet.getByLabel("Category").fill("Colleagues");
        await sheet.getByRole("button", { name: "Add child" }).click();
        await expect(sheet.getByRole("list", { name: "People on this invite" }).getByRole("listitem")).toHaveCount(2);
        // More names than children is caught on Save.
        await sheet.getByLabel("Kids' names").fill("Millie, Lexi");
        await sheet.getByRole("button", { name: "Save" }).click();
        await expect(sheet.getByRole("alert")).toContainText("more kids' names than children");
        await sheet.getByLabel("Kids' names").fill("Millie");
        await sheet.getByRole("button", { name: "Save" }).click();
        await expect(sheet).toBeHidden();
        await expect(list.getByRole("heading", { name: /Colleagues/ })).toBeVisible();
        await expect(list.getByRole("button", { name: "Open Casey Demo & family" })).toBeVisible();

        // The kids' names show on the invite's sheet and stay editable.
        await list.getByRole("button", { name: "Open Casey Demo & family" }).click();
        await expect(page.getByRole("dialog", { name: "Casey Demo & family" }).getByText("Kids: Millie")).toBeVisible();
        await page.keyboard.press("Escape");

        // New invites are church only; a +1 is removed on Save, and the main guest has no x.
        await openEditor("Casey Demo & family");
        await expect(sheet.getByRole("checkbox", { name: "Dinner for Casey Demo" })).not.toBeChecked();
        await expect(sheet.getByRole("checkbox", { name: "Church for Casey Demo" })).toBeChecked();
        await sheet.getByRole("button", { name: "Add +1" }).click();
        await expect(sheet.getByRole("button", { name: /^Remove (\+1|child)$/ })).toHaveCount(2);
        await sheet.getByRole("button", { name: "Remove +1" }).click();
        await sheet.getByRole("button", { name: "Remove child" }).click();
        await expect(sheet.getByText("This child has a name or a reply.")).toBeVisible();
        await sheet.getByRole("button", { name: "Remove", exact: true }).first().click();
        await expect(sheet.getByRole("button", { name: /^Remove (\+1|child)$/ })).toHaveCount(0);
        await sheet.getByRole("button", { name: "Save" }).click();
        await expect(sheet).toBeHidden();
        await expect(list.getByRole("button", { name: "Open Casey Demo", exact: true })).toBeVisible();

        // Remove asks first.
        await openEditor("Casey Demo");
        await sheet.getByRole("button", { name: "Remove", exact: true }).click();
        await expect(sheet.getByText("Remove this invite?")).toBeVisible();
        await sheet.getByRole("button", { name: "Keep" }).click();
        await expect(sheet.getByText("Remove this invite?")).toBeHidden();
        await sheet.getByRole("button", { name: "Remove", exact: true }).click();
        await sheet.getByRole("button", { name: "Remove invite" }).click();
        await expect(sheet).toBeHidden();
        // The invite waits behind an Undo bar before it is really deleted.
        const removed = page.getByRole("status").filter({ hasText: "Removed Casey Demo" });
        await expect(removed).toBeVisible();
        await expect(list.getByRole("button", { name: /Casey Demo/ })).toHaveCount(0);
        await removed.getByRole("button", { name: "Undo" }).click();
        await expect(list.getByRole("button", { name: "Open Casey Demo", exact: true })).toBeVisible();

        // The phone sheet has Delete with a confirm and the same Undo bar; letting it run out deletes for good.
        await list.getByRole("button", { name: "Open Casey Demo", exact: true }).click();
        const phoneSheet = page.getByRole("dialog", { name: "Casey Demo" });
        await phoneSheet.getByRole("button", { name: "Delete invite" }).click();
        await expect(phoneSheet.getByText("Remove this invite and its replies?")).toBeVisible();
        await phoneSheet.getByRole("button", { name: "Remove", exact: true }).click();
        await expect(phoneSheet).toBeHidden();
        await expect(removed).toBeVisible();
        await expect(removed).toBeHidden({ timeout: 15_000 });
        await expect(list.getByRole("button", { name: /Casey Demo/ })).toHaveCount(0);
    });
});

test.describe("Guest list editor on desktop", { tag: "@chromium-only" }, () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test("expands an invite, toggles an invite and adds an invite in place", async ({ page }) => {
        const section = await openInvites(page);
        const table = section.getByRole("table", { name: "Invites table" });
        await expect(table.getByRole("columnheader", { name: "Status" })).toBeVisible();
        await expect(table.getByRole("columnheader", { name: "Church" })).toBeVisible();
        await expect(table.getByRole("button", { name: /^Reorder/ })).toHaveCount(0);
        await expect(table.locator("tfoot")).toContainText("All invites");
        await expect(table.getByRole("columnheader", { name: "Notion status" })).toHaveCount(0);

        await table.getByRole("button", { name: /^Expand Daniel Tan/ }).click();
        const dinner = table.getByRole("checkbox", { name: /^Dinner invite for/ }).first();
        const before = await dinner.isChecked();
        await dinner.click();
        await expect(dinner).toBeChecked({ checked: !before });

        await expect(table.getByRole("button", { name: "+ Add invite here" })).toHaveCount(0);
        await table.getByRole("button", { name: /^Add invite to / }).first().click();
        await page.getByLabel("New invite name").fill("Casey Demo");
        await page.getByRole("button", { name: "Add", exact: true }).click();
        await expect(table.getByRole("button", { name: "Expand Casey Demo" })).toBeVisible();
    });

    test("saves wait for Update Notion in the more menu", async ({ page }) => {
        const section = await openInvites(page);
        const table = section.getByRole("table", { name: "Invites table" });
        await table.getByRole("button", { name: /^Expand Daniel Tan/ }).click();
        await table.getByRole("checkbox", { name: /^Dinner invite for/ }).first().click();
        await expect(table.getByRole("img", { name: "Not in Notion yet" })).toHaveCount(1);
        await section.getByRole("button", { name: /^More (invite )?actions$/ }).click();
        await expect(page.getByLabel("1 invite not in Notion yet")).toBeVisible();
        await page.getByRole("menuitem", { name: /^Update Notion/ }).click();
        await expect(page.getByText("Notion is up to date.")).toBeVisible();
        await expect(table.getByRole("img", { name: "Not in Notion yet" })).toHaveCount(0);
    });

    test("only the page scrolls vertically, not the invite table", async ({ page, isMobile }) => {
        const section = await openInvites(page);
        const table = section.getByRole("table", { name: "Invites table" });
        const wrapper = table.locator("..");
        await expect(wrapper).toHaveCSS("overflow-y", "hidden");
        // Nothing is clipped either, such as the last "Add invite to" link.
        expect(await wrapper.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0);
        // Mobile WebKit has no mouse wheel.
        if (isMobile) return;
        await table.locator("[data-invite-row]").first().hover();
        const pageTop = await page.evaluate(() => window.scrollY);
        await page.mouse.wheel(0, 200);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(pageTop);
        expect(await wrapper.evaluate((element) => element.scrollTop)).toBe(0);
    });

    test("drags an invite with the pointer into another category", async ({ page }) => {
        const section = await openInvites(page);
        const table = section.getByRole("table", { name: "Invites table" });
        const row = table.locator("[data-invite-row]").first();
        const rowName = (await row.getByRole("button", { name: /^Expand/ }).innerText()).trim();
        const handle = row.getByRole("button", { name: /^Expand/ });
        const target = table.locator("[data-invite-row][data-category-key='Friends']").first();
        await target.scrollIntoViewIfNeeded();
        const from = (await handle.boundingBox())!;
        const to = (await target.boundingBox())!;
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(to.x + 100, to.y + 4, { steps: 8 });
        await page.mouse.up();
        const friends = table.locator("tbody[data-drop-category='Friends']");
        await expect(friends.getByRole("button", { name: `Expand ${rowName}` })).toBeVisible();
    });

    test("drops a held invite by the pointer when the list changes under it", async ({ page }) => {
        const section = await openInvites(page);
        const table = section.getByRole("table", { name: "Invites table" });
        const family = table.locator("[data-invite-row][data-category-key='Family']");
        const familyIds = () =>
            family.evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.inviteRow));
        const dragged = table.locator("[data-invite-row][data-category-key='Friends']").first();
        const draggedId = await dragged.getAttribute("data-invite-row");
        await expect.poll(async () => (await familyIds()).length).toBeGreaterThan(1);
        const [first, second] = await familyIds();

        await dragged.scrollIntoViewIfNeeded();
        const from = (await dragged.boundingBox())!;
        const to = (await family.first().boundingBox())!;
        await page.mouse.move(from.x + 200, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(to.x + 200, to.y + 12, { steps: 8 });
        const belowLine = () =>
            table.locator("[data-drop-line] + tr").evaluate((row) => (row as HTMLElement).dataset.inviteRow);
        expect(await belowLine()).toBe(first);

        // The first two invites swap while the pointer stays still, so another one is under it now.
        await family.first().getByRole("button", { name: /^Expand/ }).press("ArrowDown");
        await expect.poll(async () => (await familyIds()).slice(0, 2)).toEqual([second, first]);
        await expect.poll(belowLine).toBe(second);
        await page.mouse.up();
        await expect.poll(async () => (await familyIds()).slice(0, 3)).toEqual([draggedId, second, first]);
    });
});
