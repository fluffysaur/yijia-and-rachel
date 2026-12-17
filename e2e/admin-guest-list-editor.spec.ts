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

        // Edit mode: add an invite from a divider, then move it with the keyboard.
        await section.getByRole("button", { name: "Edit", exact: true }).click();
        await list.getByRole("button", { name: "Add invite here in Family" }).first().click();
        await page.getByLabel("New invite name").fill("Casey Demo");
        await page.getByRole("button", { name: "Add", exact: true }).click();
        const first = list.locator("[data-invite-row]").first();
        await expect(first).toContainText("Casey Demo");

        await first.getByRole("button", { name: /^Reorder/ }).focus();
        await page.keyboard.press("ArrowDown");
        await expect(list.locator("[data-invite-row]").first()).not.toContainText("Casey Demo");
        await section.getByRole("button", { name: "Done", exact: true }).click();

        // The Edit Invite sheet: set a category, add a child, save.
        await list.getByRole("button", { name: "Edit Casey Demo" }).click();
        const sheet = page.getByRole("dialog", { name: "Edit Invite & RSVP" });
        await sheet.getByLabel("Category").fill("Colleagues");
        await sheet.getByRole("button", { name: "Add child" }).click();
        await expect(sheet.getByRole("list", { name: "People on this invite" }).getByRole("listitem")).toHaveCount(2);
        await sheet.getByRole("button", { name: "Save changes" }).click();
        await expect(sheet).toBeHidden();
        await expect(list.getByRole("heading", { name: /Colleagues/ })).toBeVisible();
        await expect(list.getByRole("button", { name: "Edit Casey Demo & family" })).toContainText("2 guests, 1 child");

        // New invites are church only; a +1 is removed on Save, and the main guest has no x.
        await list.getByRole("button", { name: "Edit Casey Demo & family" }).click();
        await expect(sheet.getByRole("checkbox", { name: "Dinner for Casey Demo" })).not.toBeChecked();
        await expect(sheet.getByRole("checkbox", { name: "Church for Casey Demo" })).toBeChecked();
        await sheet.getByRole("button", { name: "Add +1" }).click();
        await expect(sheet.getByRole("button", { name: /^Remove (\+1|child)$/ })).toHaveCount(2);
        await sheet.getByRole("button", { name: "Remove +1" }).click();
        await sheet.getByRole("button", { name: "Remove child" }).click();
        await expect(sheet.getByRole("button", { name: /^Remove (\+1|child)$/ })).toHaveCount(0);
        await sheet.getByRole("button", { name: "Save changes" }).click();
        await expect(sheet).toBeHidden();
        await expect(list.getByRole("button", { name: "Edit Casey Demo", exact: true })).toContainText("1 guest");

        // Remove asks first.
        await list.getByRole("button", { name: "Edit Casey Demo", exact: true }).click();
        await sheet.getByRole("button", { name: "Remove", exact: true }).click();
        await expect(sheet.getByText("Remove this invite?")).toBeVisible();
        await sheet.getByRole("button", { name: "Keep" }).click();
        await expect(sheet.getByText("Remove this invite?")).toBeHidden();
        await sheet.getByRole("button", { name: "Remove", exact: true }).click();
        await sheet.getByRole("button", { name: "Remove invite" }).click();
        await expect(sheet).toBeHidden();
        await expect(list.getByRole("button", { name: /Casey Demo/ })).toHaveCount(0);
    });
});

test.describe("Guest list editor on desktop", () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test("expands an invite, toggles an invite and adds an invite in place", async ({ page }) => {
        const section = await openInvites(page);
        const table = section.getByRole("table", { name: "Invites table" });
        await expect(table.getByRole("columnheader", { name: "Notion status" })).toBeVisible();

        await table.getByRole("button", { name: /^Expand Daniel Tan/ }).click();
        const dinner = table.getByRole("checkbox", { name: /^Dinner invite for/ }).first();
        const before = await dinner.isChecked();
        await dinner.click();
        await expect(dinner).toBeChecked({ checked: !before });

        await table.getByRole("button", { name: "+ Add invite here" }).first().click({ force: true });
        await page.getByLabel("New invite name").fill("Casey Demo");
        await page.getByRole("button", { name: "Add", exact: true }).click();
        await expect(table.getByRole("button", { name: "Expand Casey Demo" })).toBeVisible();
    });

    test("drags an invite with the pointer into another category", async ({ page }) => {
        const section = await openInvites(page);
        const table = section.getByRole("table", { name: "Invites table" });
        const row = table.locator("[data-invite-row]").first();
        const rowName = (await row.getByRole("button", { name: /^Expand/ }).innerText()).trim();
        const handle = row.getByRole("button", { name: /^Reorder/ });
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
});
