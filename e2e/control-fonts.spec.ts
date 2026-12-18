import { expect, test } from "@playwright/test";

test("tailwind font classes apply to form controls and unclassed controls inherit", async ({ page }) => {
    await page.goto("/");
    const sizes = await page.evaluate(() => {
        const host = document.createElement("div");
        host.style.fontSize = "20px";
        host.style.fontWeight = "400";
        document.body.appendChild(host);
        const make = (tag: string, cls: string) => {
            const el = document.createElement(tag);
            el.className = cls;
            host.appendChild(el);
            const style = getComputedStyle(el);
            return { size: style.fontSize, weight: style.fontWeight, family: style.fontFamily };
        };
        return {
            hostFamily: getComputedStyle(host).fontFamily,
            plainButton: make("button", ""),
            classedButton: make("button", "text-xs font-bold"),
            classedInput: make("input", "text-xs"),
            plainSelect: make("select", ""),
            plainTextarea: make("textarea", ""),
        };
    });
    expect(sizes.classedButton.size).toBe("12px");
    expect(sizes.classedButton.weight).toBe("700");
    expect(sizes.classedInput.size).toBe("12px");
    for (const plain of [sizes.plainButton, sizes.plainSelect, sizes.plainTextarea]) {
        expect(plain.size).toBe("20px");
        expect(plain.weight).toBe("400");
        expect(plain.family).toBe(sizes.hostFamily);
    }
});
