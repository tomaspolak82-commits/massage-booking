import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Local runs read .env.local; CI provides TEST_DATABASE_URL directly.
try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local – rely on environment variables
}

// Tests always use the test database, never the development or deployed one (spec R-20).
// Stop before any test runs, not in a test that may run after others have already connected.
const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? "";
if (testDatabaseUrl && !/_test$/.test(new URL(testDatabaseUrl).pathname)) {
  throw new Error("TEST_DATABASE_URL must point to a database whose name ends with _test (spec R-20).");
}

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Tests run on the server side: use the no-op entry of the server-only marker
      // (the same file Next.js picks via its "react-server" export condition).
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Password hashing (scrypt, ~0.3 s each) and database tests run next to the CPU-heavy architecture test;
    // the 5 s default timed out under that load (2026-11-07). A time limit, not an assertion.
    testTimeout: 30_000,
    // ALTCHA key for tests only (plan phase 5, question 54): it protects nothing, the deployed app has its own.
    env: { DATABASE_URL: testDatabaseUrl, ALTCHA_HMAC_KEY: "test-only-altcha-key-it-protects-nothing-the-deployed-app-has-its-own" },
    // Files named tests/integration/shared-*.test.ts change data the whole app shares (services, schedule, rules).
    // They run after every other file has finished, one at a time, so no other test reads those data meanwhile
    // (plan phase 4, Codex review). Projects inherit this config and merge arrays, so "include" is set only here.
    projects: [
      {
        test: {
          name: "parallel",
          include: ["src/**/*.test.ts", "tests/integration/**/*.test.ts", "tests/architecture/**/*.test.ts"],
          exclude: ["tests/integration/shared-*.test.ts"],
          sequence: { groupOrder: 0 },
        },
      },
      {
        test: {
          name: "shared-data",
          include: ["tests/integration/shared-*.test.ts"],
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
