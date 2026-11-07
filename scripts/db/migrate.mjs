// Applies database migrations from migrations/ (Drizzle) and the privileges of the application role.
//   npm run db:migrate         -> DATABASE_URL (local development database)
//   npm run db:migrate:test    -> TEST_DATABASE_URL, only a database whose name ends with _test (spec R-20)
// The deployed database is set up by scripts/db/setup-deployed.mjs, which uses migrateDatabase below.
// Variables already set in the shell win over .env.local (process.loadEnvFile does not override them).
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

export const RUNTIME_ROLE = "massage_runtime";

// Only the database name is ever printed, never the address or the user.
export async function migrateDatabase(url) {
  const databaseName = new URL(url).pathname.slice(1);
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder: "migrations" });
    console.log(`✔ migrations applied to database ${databaseName}`);

    // Privileges of the restricted application role, when it exists in this database server.
    const { rows } = await pool.query("select 1 from pg_roles where rolname = $1", [RUNTIME_ROLE]);
    if (rows.length === 1) {
      await pool.query(readFileSync("scripts/db/runtime-grants.sql", "utf8"));
      console.log(`✔ privileges of ${RUNTIME_ROLE} set in database ${databaseName}`);
    } else {
      console.log(`- role ${RUNTIME_ROLE} does not exist here, privileges not set (scripts/db/runtime-grants.sql)`);
    }
  } finally {
    await pool.end();
  }
}

async function main() {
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
  if (forTests && !new URL(url).pathname.endsWith("_test")) {
    console.error("x TEST_DATABASE_URL must point to a database whose name ends with _test (spec R-20).");
    process.exit(1);
  }
  await migrateDatabase(url);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
