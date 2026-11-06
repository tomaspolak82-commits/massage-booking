import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Local runs read .env.local; CI provides TEST_DATABASE_URL directly.
try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local – rely on environment variables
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
    include: ["src/**/*.test.ts", "tests/integration/**/*.test.ts", "tests/architecture/**/*.test.ts"],
    // Tests always use the test database, never the development one (spec R-20).
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? "" },
  },
});
