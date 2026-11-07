// Sets the owner's password (spec role table: "heslo nastavené příkazem"; Z-1, Z-1/AK6).
//   npm run owner:set-password   -> DATABASE_URL (local development, or the deployed database when set for this one command)
// The password is typed twice into hidden input, hashed here and only the hash is sent to the database.
// Changing the password signs the owner out everywhere (all sessions are deleted in the same transaction).
// The hash format must match verifyPassword in src/modules/auth/api.ts (tested in tests/integration/auth.test.ts).
import { randomBytes, scrypt } from "node:crypto";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import pg from "pg";

// OWASP Password Storage Cheat Sheet minimum for scrypt; Node needs maxmem above 128 MiB for these values.
const PARAMS = { N: 2 ** 17, r: 8, p: 1 };
const MAXMEM = 192 * 1024 * 1024;
export const MIN_LENGTH = 12;
export const MAX_LENGTH = 256; // same as PASSWORD_MAX_LENGTH in src/modules/auth/contracts.ts

export function passwordProblem(password) {
  const length = [...password].length;
  if (length < MIN_LENGTH) return `password must have at least ${MIN_LENGTH} characters`;
  if (length > MAX_LENGTH) return `password must have at most ${MAX_LENGTH} characters`;
  return undefined;
}

export function hashPassword(password) {
  const salt = randomBytes(16);
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 32, { ...PARAMS, maxmem: MAXMEM }, (error, key) => {
      if (error) return reject(error);
      resolve(["scrypt", PARAMS.N, PARAMS.r, PARAMS.p, salt.toString("base64"), key.toString("base64")].join("$"));
    });
  });
}

export async function setOwnerPassword(pool, password) {
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  const hash = await hashPassword(password);
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(
      `insert into owner (id, password_hash) values (1, $1)
       on conflict (id) do update set password_hash = excluded.password_hash, updated_at = now()`,
      [hash],
    );
    await client.query("delete from sessions");
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// Reads one line without echoing it to the terminal.
export function askHidden(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (text) => {
      if (text.includes(question)) process.stdout.write(question);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // no .env.local – rely on environment variables
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("x DATABASE_URL is not set (see README, section Proměnné prostředí).");
    process.exit(1);
  }
  const databaseName = new URL(url).pathname.slice(1);
  console.log(`Owner password for database ${databaseName} (input is hidden).`);
  const password = await askHidden("New password: ");
  const problem = passwordProblem(password);
  if (problem) {
    console.error(`x ${problem}`);
    process.exit(1);
  }
  if ((await askHidden("Repeat password: ")) !== password) {
    console.error("x passwords do not match, nothing changed");
    process.exit(1);
  }
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  try {
    await setOwnerPassword(pool, password);
    console.log(`✔ owner password set in database ${databaseName}; all sessions signed out`);
  } finally {
    await pool.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
