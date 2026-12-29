import type { Page } from "@playwright/test";

/** A made-up shared link. The code is what follows `/invite#`. */
export const harbourLinkCode = "harbourfriends00";

export const harbourLink = {
    id: "link-harbour",
    code: harbourLinkCode,
    name: "Harbour friends",
    category: null,
    includesDinner: true,
    extraAdults: 1,
    churchChildren: "welcome",
    dinnerChildren: "ask",
    churchSeatLimit: null as number | null,
    dinnerSeatLimit: null as number | null,
    message: "",
    closedAt: null as string | null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
};

/** Puts a general link in this browser's demo data before the first page load. */
export async function seedGeneralLink(page: Page, changes: Partial<Record<keyof typeof harbourLink, unknown>> = {}) {
    await page.addInitScript(
        (link) => {
            // Once per tab: later loads keep whatever the test has changed since.
            if (sessionStorage.getItem("e2e-link-seeded")) return;
            sessionStorage.setItem("e2e-link-seeded", "1");
            localStorage.setItem("wedding-demo-general-invites", JSON.stringify([link]));
        },
        { ...harbourLink, ...changes },
    );
}
