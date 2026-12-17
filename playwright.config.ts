import { defineConfig, devices } from "@playwright/test";
import { inviteSoundMutedKey } from "./src/lib/inviteSounds";

// Dedicated port so e2e never reuses an unrelated dev server on 5173.
const E2E_PORT = Number(process.env.E2E_PORT ?? 5199);
const E2E_URL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
    testDir: "./e2e",
    globalSetup: "./e2e/support/globalSetup.ts",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    // Hosted runners have 2 vCPUs, so the default would be 1 worker.
    workers: process.env.CI ? 2 : undefined,
    reporter: [["list"], ["html", { open: "never" }]],
    use: {
        baseURL: E2E_URL,
        trace: "on-first-retry",
        // Start with the invite's sounds muted so test runs never play through the speakers.
        storageState: {
            cookies: [],
            origins: [{ origin: E2E_URL, localStorage: [{ name: inviteSoundMutedKey, value: "true" }] }],
        },
    },
    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
        },
        {
            name: "Mobile Safari",
            // Desktop admin tests are tagged to skip Safari, where they are slowest and least used.
            grepInvert: /@chromium-only/,
            use: { ...devices["iPhone 12"] },
        },
    ],
    webServer: {
        command: `pnpm exec vite --port ${E2E_PORT} --strictPort`,
        url: E2E_URL,
        reuseExistingServer: false,
        // Empty Supabase vars override any .env file, forcing demo/mock mode.
        env: {
            VITE_SUPABASE_URL: "",
            VITE_SUPABASE_ANON_KEY: "",
            ADMIN_PASSWORD: "admin",
        },
    },
});
