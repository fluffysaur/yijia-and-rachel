import { chromium, type FullConfig } from "@playwright/test";

/**
 * Loads the site once before any worker starts, so the Vite dev server has already transformed every
 * module. Without this, all workers hit a cold server at once and, under heavy host load, the first
 * test in each one can spend its whole timeout on that first page load.
 */
export default async function globalSetup(config: FullConfig) {
    const baseURL = config.projects[0]?.use.baseURL;
    if (!baseURL) return;

    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.goto(baseURL, { waitUntil: "load", timeout: 120_000 });
    } finally {
        await browser.close();
    }
}
