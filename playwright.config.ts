import { defineConfig } from "@playwright/test";

/**
 * E2E against the live Supabase project using the accounts in .env.test.local.
 * Local dev server by default; set BASE_URL to test a deployment (e.g. the Netlify site).
 */
const baseURL = process.env.BASE_URL ?? "http://localhost:3123";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  workers: 1,
  use: { baseURL, trace: "retain-on-failure" },
  webServer: process.env.BASE_URL
    ? undefined
    : { command: "npx next dev -p 3123", url: "http://localhost:3123", reuseExistingServer: true, timeout: 120_000 },
});
