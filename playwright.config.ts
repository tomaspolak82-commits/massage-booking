import { defineConfig } from "@playwright/test";

// BASE_URL set: tests run against that URL (e.g. the deployed demo – read-only tests only, spec R-20).
// BASE_URL not set: Playwright builds and starts the app locally on port 3100.
const baseURL = process.env.BASE_URL ?? "http://localhost:3100";

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: !!process.env.CI,
  // No retries anywhere: a test that passes only on the second try is unstable and must fail.
  retries: 0,
  workers: 1,
  use: { baseURL },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        // In CI the build step runs before (and is scanned by check:build-output); test that same build.
        command: process.env.CI ? "npm run start -- --port 3100" : "npm run build && npm run start -- --port 3100",
        url: "http://localhost:3100",
        reuseExistingServer: false,
        timeout: 180_000,
      },
});
