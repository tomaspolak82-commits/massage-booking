import { defineConfig } from "drizzle-kit";

// Local development reads .env.local; CI and hosting provide DATABASE_URL directly.
try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local – rely on environment variables
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/modules/*/db/schema.ts",
  out: "./migrations",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
