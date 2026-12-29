import { expect, test, type Page } from "@playwright/test";
import { harbourLinkCode, seedGeneralLink } from "./support/generalInvite";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 2, name });
const person = (page: Page, name: string) => page.getByRole("group", { name, exact: true });

/** Opens the link, then the envelope's RSVP. Reduced motion skips the opening sequence. */
async function openReply(page: Page, action = "RSVP") {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/invite#${harbourLinkCode}`);
    await page.getByRole("button", { name: "Open your invitation" }).click();
    await button(page, action).click();
}

async function replyAlone(page: Page) {
    await button(page, "Yes, I’m coming").click();
    await page.getByLabel("Your full name").fill("Harbour Teo");
    await button(page, "Next").click();
    await button(page, "Next").click();
    await button(page, "Next").click();
}

/** How far the RSVP dialog's scrolling panel reaches past its own width. */
const sidewaysOverflow = (page: Page) =>
    page
        .getByRole("dialog", { name: "RSVP" })
        .locator("> div")
        .evaluate((panel) => panel.scrollWidth - panel.clientWidth);

test.describe("General invite link", () => {
    test("a family replies, with a requested child, and finds the reply again", async ({ page }) => {
        await seedGeneralLink(page);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(`/invite#${harbourLinkCode}`);

        // Nobody is named on the envelope, and the code is wiped from the address.
        await expect(page.getByRole("button", { name: "Open your invitation" })).toBeEnabled();
        await expect(page.getByText("To", { exact: true })).toHaveCount(0);
        expect(page.url()).not.toContain(harbourLinkCode);
        await page.getByRole("button", { name: "Open your invitation" }).click();
        await expect(page.getByText("Demo Banquet Hall")).toBeVisible();
        await button(page, "RSVP").click();

        await expect(page.getByText("Saturday, 19 June 2027.")).toBeVisible();
        await button(page, "Yes, I’m coming").click();
        await expect(heading(page, "Who’s coming?")).toBeFocused();
        await button(page, "Add child").click();
        await button(page, "Add guest").click();
        await button(page, "Next").click();
        await expect(page.getByText("Please add a name.")).toHaveCount(3);
        await page.getByLabel("Your full name").fill("Harbour Teo");
        await page.getByLabel("Guest’s full name").fill("Willow Teo");
        await page.getByLabel("Child’s name").fill("Pebble Teo");
        await page.getByLabel("Age").selectOption("6");
        await page.getByLabel("Child’s name").press("Enter");
        await expect(heading(page, "Who’s coming?")).toBeVisible();
        await button(page, "Next").click();

        await expect(heading(page, "Which parts can you join?")).toBeFocused();
        await page.getByRole("checkbox", { name: "Pebble Teo, dinner" }).check();
        await expect(person(page, "Pebble Teo").getByText("Dinner on request")).toBeVisible();
        await button(page, "Next").click();
        await button(page, "Next").click();

        await expect(heading(page, "Check your reply")).toBeFocused();
        await expect(page.getByText("Lunch, dinner requested")).toBeVisible();
        await button(page, "Send reply").click();

        await expect(heading(page, "Thank you")).toBeFocused();
        await expect(page.getByText("Requested", { exact: true })).toHaveCount(1);
        await expect(page.getByText("Confirmed", { exact: true })).toHaveCount(5);
        const link = page.getByText(/\/invite#harbour-teo/);
        await expect(link).toBeVisible();
        await expect(button(page, "Copy link")).toBeVisible();
        const whatsApp = page.getByRole("link", { name: "Send to my WhatsApp" });
        await expect(whatsApp).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
        await expect(whatsApp).toHaveAttribute("target", "_blank");
        await expect(whatsApp).toHaveAttribute("rel", "noreferrer");
        expect(await sidewaysOverflow(page)).toBe(0);
        const personal = (await link.textContent())!.trim();

        // The general link reopens this reply on the same device.
        await page.goto("/");
        await openReply(page, "View your RSVP");
        await expect(page.getByText("Pebble Teo")).toBeVisible();
        await expect(page.getByText("Requested", { exact: true }).first()).toBeVisible();
        await expect(button(page, "Edit RSVP")).toBeVisible();
        // It still offers the personal link, after a reload too.
        await expect(page.getByText(personal, { exact: true })).toBeVisible();
        await expect(button(page, "Copy link")).toBeVisible();
        await expect(whatsApp).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
        expect(await sidewaysOverflow(page)).toBe(0);

        // So does the personal link.
        await page.goto("/");
        await page.goto(personal);
        await page.getByRole("button", { name: "Open your invitation" }).click();
        await button(page, "View your RSVP").click();
        await expect(page.getByText("Requested", { exact: true }).first()).toBeVisible();
        await expect(page.getByText(personal, { exact: true })).toBeVisible();
    });

    test("asks only for a name and a note when someone can't make it", async ({ page }) => {
        await seedGeneralLink(page);
        await openReply(page);

        await button(page, "Sorry, I can’t make it").click();
        await expect(heading(page, "Who should we say it’s from?")).toBeFocused();
        await expect(page.getByLabel("Mobile number (optional)")).toHaveCount(0);
        await button(page, "Send reply").click();
        await expect(page.getByText("Please add your name.")).toBeVisible();
        await page.getByLabel("Your full name").fill("Harbour Teo");
        await page.getByLabel("A note for us (optional)").fill("Away that week");
        await button(page, "Send reply").click();

        await expect(heading(page, "Thank you")).toBeVisible();
        await expect(page.getByText("We’ll miss you.", { exact: false })).toBeVisible();
        await expect(page.getByText("Keep your personal link")).toBeVisible();
    });

    test("says dinner is for adults only before sending", async ({ page }) => {
        await seedGeneralLink(page, { dinnerChildren: "adults_only" });
        await openReply(page);

        await button(page, "Yes, I’m coming").click();
        await button(page, "Add child").click();
        await page.getByLabel("Your full name").fill("Harbour Teo");
        await page.getByLabel("Child’s name").fill("Pebble Teo");
        await page.getByLabel("Age").selectOption("0");
        await button(page, "Next").click();

        await expect(page.getByText("Children are welcome at lunch. Dinner is for adults only.")).toBeVisible();
        await expect(page.getByRole("checkbox", { name: "Pebble Teo, lunch" })).toBeChecked();
        await expect(page.getByRole("checkbox", { name: "Pebble Teo, dinner" })).toHaveCount(0);
    });

    test("says so when the link is closed", async ({ page }) => {
        await seedGeneralLink(page, { closedAt: "2026-12-02T00:00:00.000Z" });
        await openReply(page);

        await expect(page.getByRole("alert")).toHaveText(/This invite link is closed/);
        await expect(button(page, "Yes, I’m coming")).toHaveCount(0);
    });

    test("says so when the deadline has passed", async ({ page }) => {
        await seedGeneralLink(page);
        await page.addInitScript(() =>
            localStorage.setItem("wedding-demo-rsvp-settings", JSON.stringify({ rsvpDeadline: "2026-01-01T00:00:00Z" })),
        );
        await openReply(page);

        await expect(page.getByRole("alert")).toHaveText(/The RSVP deadline has passed/);
        await expect(button(page, "Yes, I’m coming")).toHaveCount(0);
    });

    test("keeps the answers when a send fails", async ({ page }) => {
        await seedGeneralLink(page);
        await openReply(page);
        await replyAlone(page);
        await page.getByLabel("A note for us (optional)").fill("Running late");

        // Demo mode has no server to drop, so make the save itself fail once.
        await page.evaluate(() => {
            const save = Storage.prototype.setItem;
            Storage.prototype.setItem = function (key, value) {
                if (key !== "wedding-demo-invite-groups-v3") return save.call(this, key, value);
                Storage.prototype.setItem = save;
                throw new TypeError("Load failed");
            };
        });
        await button(page, "Send reply").click();

        await expect(page.getByRole("alert")).toHaveText(/Your answers are still here/);
        await expect(page.getByLabel("A note for us (optional)")).toHaveValue("Running late");
        await expect(page.getByText("Harbour Teo")).toBeVisible();
        await button(page, "Send reply").click();
        await expect(heading(page, "Thank you")).toBeVisible();
    });
});

test.describe("General invite reply on a 360px phone", () => {
    test.use({ viewport: { width: 360, height: 740 } });

    test("fits long names", async ({ page }) => {
        await seedGeneralLink(page);
        await openReply(page);
        await button(page, "Yes, I’m coming").click();
        await page.getByLabel("Your full name").fill("Christopher-Alexanderson Tan-O’Sullivanathan-Featherstonehaugh");
        await button(page, "Next").click();
        expect(await sidewaysOverflow(page)).toBe(0);
        await expect(page.getByRole("checkbox", { name: /dinner$/ })).toBeInViewport();
        await button(page, "Next").click();
        await button(page, "Next").click();
        await button(page, "Send reply").click();
        await expect(heading(page, "Thank you")).toBeVisible();
        expect(await sidewaysOverflow(page)).toBe(0);
    });
});
