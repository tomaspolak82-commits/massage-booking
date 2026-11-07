// Applies database migrations from migrations/ (Drizzle).
//   npm run db:migrate         -> DATABASE_URL (local development, or the deployed database when set for this one command)
//   npm run db:migrate:test    -> TEST_DATABASE_URL, only a database whose name ends with _test (spec R-20)
// Variables already set in the shell win over .env.local (process.loadEnvFile does not override them).
// The deployed database must be migrated over its direct endpoint, not the pooler (docs/decisions.md, 2026-11-06).
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local – rely on environment variables
}

const forTests = process.argv.includes("--test");
const url = forTests ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
if (!url) {
  console.error(`x ${forTests ? "TEST_DATABASE_URL" : "DATABASE_URL"} is not set (see README, section Proměnné prostředí).`);
  process.exit(1);
}
const databaseName = new URL(url).pathname.slice(1);
if (forTests && !databaseName.endsWith("_test")) {
  console.error("x TEST_DATABASE_URL must point to a database whose name ends with _test (spec R-20).");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: url, max: 1 });
try {
  await migrate(drizzle({ client: pool }), { migrationsFolder: "migrations" });
  // Only the database name is printed, never the address or the user.
  console.log(`✔ migrations applied to database ${databaseName}`);
} finally {
  await pool.end();
}
