import { expect, test } from "@playwright/test";

test.describe("Guest RSVP", () => {
    test("a family answers one question at a time, then changes the reply", async ({ page }) => {
        await page.goto("/rsvp");
        await page.getByPlaceholder("Password").fill("daniel-tan-maple");
        await page.getByRole("button", { name: "Enter" }).click();

        const next = page.getByRole("button", { name: "Next" });
        const heading = (name: string) => page.getByRole("heading", { level: 2, name });
        const person = (name: string) => page.getByRole("group", { name, exact: true });
        const answer = (name: string, choice: "Joining" | "Can't make it") =>
            page.getByRole("radiogroup", { name: `Response for ${name}` }).getByLabel(choice).click();

        // A missed answer holds the step.
        await next.click();
        await expect(person("Child 2").getByRole("alert")).toHaveText("Please choose Joining or Can't make it for Child 2.");

        await answer("Daniel Tan", "Joining");
        await answer("Grace Tan", "Joining");
        await answer("Child 1", "Joining");
        await answer("Child 2", "Can't make it");
        await next.click();
        await expect(heading("Which parts can you join?")).toBeFocused();
        await person("Child 1").getByLabel("Child's name").fill("Millie Demo");
        await person("Millie Demo").getByLabel("Child's name").press("Enter");
        await expect(heading("Which parts can you join?")).toBeVisible();
        await next.click();
        await expect(heading("Anything we should know about food?")).toBeFocused();
        await next.click();

        // Arriving on the last step sends nothing by itself.
        await expect(heading("Check your reply")).toBeFocused();
        await expect(page.getByLabel("Responder name")).toHaveValue("Daniel Tan");
        await page.getByLabel("Responder name").press("Enter");
        await expect(heading("Check your reply")).toBeVisible();
        await page.getByRole("button", { name: "Submit RSVP" }).click();
        await expect(page.getByRole("status")).toContainText("RSVP received.");

        await page.getByRole("button", { name: "Edit RSVP" }).click();
        await expect(heading("Check your reply")).toBeVisible();
        await page.getByRole("button", { name: "Change answers for Millie Demo" }).click();
        await answer("Millie Demo", "Can't make it");
        await next.click();
        await next.click();
        await next.click();
        await page.getByRole("button", { name: "Save RSVP" }).click();
        await expect(page.getByRole("status")).toContainText("RSVP updated.");
    });
});
