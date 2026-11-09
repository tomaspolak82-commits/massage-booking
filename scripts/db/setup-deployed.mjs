// Sets up the deployed (Neon) database in one run, from the owner's computer (plan phase 2, step 10):
//   npm run db:setup-deployed                          first run: migrations, role massage_runtime, privileges, owner password
//   npm run db:setup-deployed -- --new-runtime-password  also gives massage_runtime a new password (after a leak)
//   npm run db:setup-deployed -- --owner-password        also sets a new owner password
// Later runs only apply new migrations and privileges.
// The admin connection string is typed into hidden input, so it never lands in the PowerShell history.
// Paste it as Neon shows it: the script switches it to the DIRECT endpoint (migrations need it) with sslmode=verify-full.
import { randomInt } from "node:crypto";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { askHidden, passwordProblem, setOwnerPassword } from "../owner-set-password.mjs";
import { migrateDatabase, RUNTIME_ROLE } from "./migrate.mjs";

// Accepts the address exactly as Neon offers it for copying (pooled host, sslmode=require, channel_binding)
// and turns it into the direct, fully verified one, so nobody has to edit it by hand. Not an address: returned as is.
export function normalizeAdminUrl(text) {
  let url;
  try {
    url = new URL(text.trim());
  } catch {
    return text;
  }
  const [endpoint, ...rest] = url.hostname.split(".");
  url.hostname = [endpoint.replace(/-pooler$/, ""), ...rest].join(".");
  url.searchParams.delete("channel_binding");
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

// Returns a problem description, or undefined when the address is a direct, verified Neon admin connection.
export function adminUrlProblem(text) {
  let url;
  try {
    url = new URL(text.trim());
  } catch {
    return "this is not a connection string (postgresql://…)";
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) return "the address must start with postgresql://";
  if (url.hostname.includes("-pooler")) return "use the direct connection (Connection pooling off): the host must not contain -pooler";
  if (url.searchParams.get("sslmode") !== "verify-full") return "set sslmode=verify-full (and remove channel_binding)";
  if (url.pathname.slice(1).endsWith("_test")) return "this is a test database, not the deployed one";
  if (!url.password) return "the address has no password";
  return undefined;
}

// Connection string for the app on Vercel: same database through the pooler, as massage_runtime.
export function runtimeUrl(adminUrl, password) {
  const url = new URL(adminUrl.trim());
  const [endpoint, ...rest] = url.hostname.split(".");
  const pooled = new URL(`postgresql://${RUNTIME_ROLE}@${[`${endpoint}-pooler`, ...rest].join(".")}${url.pathname}`);
  pooled.password = password;
  pooled.searchParams.set("sslmode", "verify-full");
  return pooled.toString();
}

// Neon requires about 60 bits of entropy with lower and upper case letters, digits and symbols.
// 32 characters from 70 symbols give about 196 bits; no quotes or characters that need escaping in SQL or URLs.
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!*-_.~";
export function generatePassword(length = 32) {
  const all = LOWER + UPPER + DIGITS + SYMBOLS;
  for (;;) {
    const password = Array.from({ length }, () => all[randomInt(all.length)]).join("");
    const classes = [LOWER, UPPER, DIGITS, SYMBOLS].every((set) => [...password].some((c) => set.includes(c)));
    if (classes && !/(.)\1\1/.test(password)) return password;
  }
}

// Pairs of bookings that are not cancelled and whose times overlap (half-open ranges, as in the guard).
export async function countOverlappingBookings(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 1 });
  try {
    const { rows } = await pool.query(`
      select count(*)::int as pairs from bookings a join bookings b on a.id < b.id
      where a.status <> 'cancelled' and b.status <> 'cancelled'
        and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')`);
    return rows[0].pairs;
  } finally {
    await pool.end();
  }
}

// Bookings that migration 0010 (phase 5) cannot take over: at the client's place under the old name (they have no
// address, and the old app version would count client_home as the studio, plan phase 5, T1) and phones outside the
// Czech format (T2). Same pattern as the migration; after 0010 both counts stay 0, so later runs pass.
export const PHASE5_BLOCKERS_SQL = `
  select count(*) filter (where location = 'at_client')::int as "atClient",
         count(*) filter (where customer_phone !~ '^([+]420 ?)?[1-9][0-9]{2} ?[0-9]{3} ?[0-9]{3}$')::int as "badPhone"
  from bookings`;

export async function countPhase5Blockers(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 1 });
  try {
    return (await pool.query(PHASE5_BLOCKERS_SQL)).rows[0];
  } finally {
    await pool.end();
  }
}

// A migration that adds a rule (check, exclusion, foreign key) fails when existing data already break it.
// Drizzle runs all pending migrations in one transaction (drizzle-orm pg-core/dialect.js, migrate), so nothing
// changed; say which rule, never the failed query (it is in the error message). Other errors: null.
const DATA_RULE_CODES = new Set(["23514", "23P01", "23503"]);
export function existingDataProblem(error) {
  const cause = error?.cause ?? error;
  if (!DATA_RULE_CODES.has(cause?.code)) return null;
  return `existing data break the rule ${cause.constraint ?? "(unnamed)"} added by a new migration; fix the data first. Nothing changed.`;
}

async function main() {
  console.log("Deployed database setup. Paste the admin connection string (input is hidden).");
  const adminUrl = normalizeAdminUrl(await askHidden("Admin connection string: "));
  const problem = adminUrlProblem(adminUrl);
  if (problem) {
    console.error(`x ${problem}; nothing changed`);
    process.exit(1);
  }
  const databaseName = new URL(adminUrl).pathname.slice(1);

  // The data checks run first, so "Nothing changed" is true: the runtime password below is not touched yet
  // (Codex 2026-11-09; before, a new password was set and then lost when a check stopped the script).
  // Migration 0005 adds a guard against overlapping bookings (spec R-01/AK6); it fails on data that already overlaps.
  // Stop before changing anything and say why (plan phase 3, T8). After 0005 the guard keeps the count at 0.
  const overlaps = await countOverlappingBookings(adminUrl);
  if (overlaps > 0) {
    console.error(`x ${overlaps} pair(s) of bookings overlap; cancel one of each pair first. Nothing changed.`);
    process.exit(1);
  }
  const blockers = await countPhase5Blockers(adminUrl);
  if (blockers.atClient > 0 || blockers.badPhone > 0) {
    console.error(
      `x ${blockers.atClient} booking(s) at the client's place and ${blockers.badPhone} with a phone that is not Czech; ` +
        "the phase 5 migration cannot take them over (plan phase 5, T1 and T2). Nothing changed.",
    );
    process.exit(1);
  }

  const pool = new pg.Pool({ connectionString: adminUrl, max: 1 });
  let newRuntimePassword;
  try {
    const { rows } = await pool.query("select 1 from pg_roles where rolname = $1", [RUNTIME_ROLE]);
    if (rows.length === 0 || process.argv.includes("--new-runtime-password")) {
      newRuntimePassword = generatePassword();
      // Neon accepts role passwords only in plain text (no pre-hashed passwords); the connection is TLS verify-full.
      const verb = rows.length === 0 ? "create" : "alter";
      await pool.query(`${verb} role ${RUNTIME_ROLE} with login password '${newRuntimePassword}'`);
      await pool.query(`grant connect on database "${databaseName.replaceAll('"', "")}" to ${RUNTIME_ROLE}`);
      console.log(`✔ role ${RUNTIME_ROLE} ${verb === "create" ? "created" : "has a new password"}`);
      // Shown right away: whatever fails later, the app needs this value now that the role's password changed.
      console.log("\nCopy this value into Vercel → Settings → Environment Variables → DATABASE_URL (Production, Secret).");
      console.log("It is shown only now. After copying, close this window (it stays in the window, not in any file):\n");
      console.log(runtimeUrl(adminUrl, newRuntimePassword));
      console.log("");
    } else {
      console.log(`- role ${RUNTIME_ROLE} exists, password unchanged`);
    }
  } finally {
    await pool.end();
  }

  try {
    await migrateDatabase(adminUrl);
  } catch (error) {
    const problem = existingDataProblem(error);
    if (!problem) throw error;
    console.error(`x ${problem}`);
    process.exit(1);
  }

  const ownerPool = new pg.Pool({ connectionString: adminUrl, max: 1 });
  try {
    const { rows } = await ownerPool.query("select 1 from owner");
    if (rows.length === 0 || process.argv.includes("--owner-password")) {
      const password = await askHidden("New owner password (12-256 characters): ");
      const ownerProblem = passwordProblem(password);
      if (ownerProblem) throw new Error(ownerProblem);
      if ((await askHidden("Repeat owner password: ")) !== password) throw new Error("passwords do not match");
      await setOwnerPassword(ownerPool, password);
      console.log("✔ owner password set; all sessions signed out");
    } else {
      console.log("- owner password exists, unchanged");
    }
  } finally {
    await ownerPool.end();
  }

  console.log(`✔ database ${databaseName} is set up`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
