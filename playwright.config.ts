import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against the real Next.js app backed by cloud Supabase.
 * The webServer block starts (or reuses) the dev server; env vars are
 * loaded by Next from `.env` / `.env.local` in the repo root.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 240_000,
  expect: {
    timeout: 20_000,
  },
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 240_000,
  },
});
