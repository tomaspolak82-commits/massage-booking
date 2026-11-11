import { randomInt } from "node:crypto";
import { defineConfig } from "@playwright/test";

// BASE_URL set: tests run against that URL (e.g. the deployed demo) – only read-only tests run there, spec R-20.
// BASE_URL not set: Playwright builds and starts the app locally on port 3100 with the TEST database,
// and the tests that write data run too.
const baseURL = process.env.BASE_URL ?? "http://localhost:3100";

try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local – rely on environment variables (CI)
}
const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? "";
if (!process.env.BASE_URL && !/_test$/.test(testDatabaseUrl ? new URL(testDatabaseUrl).pathname : "")) {
  throw new Error("Local E2E tests need TEST_DATABASE_URL pointing to a database whose name ends with _test (spec R-20).");
}
const appDatabaseUrl = process.env.E2E_APP_DATABASE_URL ?? testDatabaseUrl;
if (!process.env.BASE_URL && !new URL(appDatabaseUrl).pathname.endsWith("_test")) {
  throw new Error("E2E_APP_DATABASE_URL must point to a database whose name ends with _test (spec R-20).");
}

// Locally the app trusts x-forwarded-for (on Vercel, Vercel overwrites it): every run books from its own made-up
// address, so runs within one hour do not reach the limit of 10 bookings per address (R-18/AK3).
const runAddress = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: !!process.env.CI,
  // No retries anywhere: a test that passes only on the second try is unstable and must fail.
  retries: 0,
  // One test at a time: tests that write share the test database and the owner account.
  workers: 1,
  // A failed test keeps its trace (steps, network, page) to find the cause (spec N-6/AK1).
  use: { baseURL, browserName: "chromium", trace: "retain-on-failure", extraHTTPHeaders: process.env.BASE_URL ? {} : { "x-forwarded-for": runAddress } },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        // In CI the build step runs before (and is scanned by check:build-output); test that same build.
        command: process.env.CI ? "npm run start -- --port 3100" : "npm run build && npm run start -- --port 3100",
        url: "http://localhost:3100",
        reuseExistingServer: false,
        timeout: 180_000,
        // The app under test uses the test database, never the development or deployed one (R-20).
        // CI sets E2E_APP_DATABASE_URL so the app runs as the restricted role massage_runtime, like on Vercel.
        // ALTCHA key for tests only (plan phase 5, question 54): it protects nothing, the deployed app has its own.
        env: { DATABASE_URL: appDatabaseUrl, ALTCHA_HMAC_KEY: "test-only-altcha-key-it-protects-nothing-the-deployed-app-has-its-own" },
      },
});
