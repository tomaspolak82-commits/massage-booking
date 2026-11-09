// Cases for the permanent architecture rule test (docs/architecture.md, rules A-*, S-*; red-team bypasses B-*).
// Every case = the allowed BASELINE project + one intentional change.
// `expect` is the exact list of "<rule ID> <file>" that must fail: a missing entry = the check got weaker,
// an extra entry = the check got noisier. An empty list means the change is allowed.

export type ArchitectureCase = {
  name: string;
  files: Record<string, string>;
  expect: string[];
};

const SERVER_ONLY = 'import "server-only";\n';

const PROBE = "src/app/api/probe/route.ts";
const HEALTH = "src/app/api/health/route.ts";
const B_INDEX = "src/modules/bookings/index.ts";
const B_API = "src/modules/bookings/api.ts";
const B_CONTRACTS = "src/modules/bookings/contracts.ts";
const B_SLOTS = "src/modules/bookings/domain/slots.ts";
const B_SLOTS_TEST = "src/modules/bookings/domain/slots.test.ts";
const B_TIME = "src/modules/bookings/domain/time.ts";
const B_REPO = "src/modules/bookings/db/repository.ts";
const C_API = "src/modules/clients/api.ts";
const C_CONTRACTS = "src/modules/clients/contracts.ts";
const DB_CLIENT = "src/db/client.ts";
const SHARED_LOG = "src/shared/log.ts";
const P_API = "src/modules/protection/api.ts";
const WIDGET = "src/app/altcha-widget.tsx";
const SUPPORT = "tests/integration/support.ts";
const INTEGRATION_TEST = "tests/integration/db-health.test.ts";
const E2E = "tests/e2e/health.spec.ts";
const SUPPORT_ALLOWED =
  'import { randomInt } from "node:crypto";\nimport { createChallenge } from "altcha/lib";\n' +
  "export const randomPhone = () => String(randomInt(700_000_000, 800_000_000));\nexport const challenge = createChallenge;\n";
const PROTECTION_API =
  SERVER_ONLY +
  'import { createChallenge } from "altcha/lib";\n' +
  "export function issueChallenge() { return [createChallenge, process.env.ALTCHA_HMAC_KEY]; }\n";

// A small project that follows every rule. It also covers the allowed exceptions:
// the health route reading src/db/health.ts (A-16), a domain test using vitest (A-17) and the clock (S-7 ignores tests),
// Czech text in src/texts (S-8 applies to modules only) and every allowed file in tests/ (S-10).
export const BASELINE: Record<string, string> = {
  "src/texts/cs.ts": 'export const texts = { app: { title: "Rezervace masáží" } } as const;\n',
  "src/db/health.ts":
    'import { client } from "./client";\nexport function checkDatabase() { return client.query("select 1"); }\n',
  [HEALTH]:
    'import { checkDatabase } from "@/db/health";\nexport function GET() { return Response.json({ database: checkDatabase() }); }\n',
  [PROBE]:
    'import { createBooking, BOOKING_ERRORS } from "@/modules/bookings";\nimport { texts } from "@/texts/cs";\n' +
    "export function GET() { return Response.json([createBooking(new Date()), BOOKING_ERRORS, texts.app.title]); }\n",
  [B_INDEX]: 'export { createBooking } from "./api";\nexport { BOOKING_ERRORS } from "./contracts";\n',
  [B_API]:
    SERVER_ONLY +
    'import type { Tx } from "@/db/transaction";\nimport { logError } from "@/shared/log";\n' +
    'import { save } from "./db/repository";\nimport { isFree } from "./domain/slots";\nimport { listClients } from "@/modules/clients";\n' +
    "export function createBooking(now: Date, tx?: Tx) { return [save(), isFree(now), listClients(), tx, logError]; }\n",
  [B_CONTRACTS]: 'export const BOOKING_ERRORS = ["SLOT_TAKEN"] as const;\n',
  [B_SLOTS]:
    'import { STEP } from "./time";\nimport { ok } from "@/shared/result";\nexport const isFree = (now: Date) => ok(now.getTime() > STEP).data;\n',
  [B_SLOTS_TEST]:
    'import { expect, test } from "vitest";\nimport { isFree } from "./slots";\n' +
    'test("slot", () => { expect(isFree(new Date())).toBe(true); });\n',
  [B_TIME]: "export const STEP = 30;\n",
  "src/modules/bookings/db/schema.ts": 'export const bookingsTable = "bookings";\n',
  [B_REPO]:
    'import { client } from "@/db/client";\nimport { bookingsTable } from "./schema";\n' +
    "export function save() { return client.query(bookingsTable); }\n",
  "src/modules/clients/index.ts": 'export { listClients } from "./api";\n',
  [C_API]: SERVER_ONLY + "export function listClients() { return []; }\n",
  "src/db/transaction.ts":
    'import { client } from "./client";\nexport type Tx = { readonly brand: true };\n' +
    "export const inTransaction = (work: (tx: Tx) => string) => work(client as unknown as Tx);\n",
  "src/shared/result.ts": "export const ok = <T>(data: T) => ({ ok: true, data });\n",
  [SHARED_LOG]: 'import { randomUUID } from "node:crypto";\nexport const logError = (event: string) => event + randomUUID();\n',
  "src/shared/log.test.ts":
    'import { expect, test } from "vitest";\nimport { logError } from "./log";\ntest("log", () => { expect(logError("E")).toContain("E"); });\n',
  [E2E]: "export const e2e = 1;\n",
  [SUPPORT]: SUPPORT_ALLOWED,
  // integration tests may use the database (A-7), altcha/lib (A-20 is for src only) and the support file (A-21)
  [INTEGRATION_TEST]:
    'import { client } from "@/db/client";\nimport { createChallenge } from "altcha/lib";\nimport { randomPhone } from "./support";\n' +
    "export const integration = [client, createChallenge, randomPhone];\n",
  "tests/architecture/architecture-rules.test.ts": "export const rules = 1;\n",
  "tests/architecture/cases.ts": "export const cases = 1;\n",
  "vercel.json": '{ "$schema": "https://openapi.vercel.sh/vercel.json", "regions": ["fra1"] }\n',
  "next.config.ts": "const nextConfig = { cacheComponents: true, poweredByHeader: false };\nexport default nextConfig;\n",
  [DB_CLIENT]: "export const client = { query: (statement: string) => statement + process.env.DATABASE_URL };\n",
};

export const CASES: ArchitectureCase[] = [
  { name: "baseline project is allowed", files: {}, expect: [] },

  // --- Imports between parts of the app (dependency-cruiser) ---
  {
    name: "A-1 app imports module internals instead of index.ts",
    files: {
      [PROBE]:
        'import { createBooking } from "@/modules/bookings/api";\nexport function GET() { return Response.json(createBooking(new Date())); }\n',
    },
    expect: [`A-1 ${PROBE}`],
  },
  {
    name: "A-2 app imports a database library",
    files: { [PROBE]: 'import { Pool } from "pg";\nexport function GET() { return Response.json(typeof Pool); }\n' },
    expect: [`A-2 ${PROBE}`, `A-7 ${PROBE}`],
  },
  {
    name: "A-2 app imports the Vercel database pool helper",
    files: {
      [PROBE]:
        'import { attachDatabasePool } from "@vercel/functions/db-connections";\nexport function GET() { return Response.json(typeof attachDatabasePool); }\n',
    },
    expect: [`A-2 ${PROBE}`, `A-7 ${PROBE}`],
  },
  {
    name: "A-3 module imports another module's internals",
    files: {
      [C_API]:
        SERVER_ONLY +
        'import { BOOKING_ERRORS } from "@/modules/bookings/contracts";\nexport function listClients() { return [...BOOKING_ERRORS]; }\n',
    },
    expect: [`A-3 ${C_API}`],
  },
  {
    name: "A-4 domain imports the database layer",
    files: {
      [B_SLOTS]:
        'import { bookingsTable } from "../db/schema";\nexport const isFree = (now: Date) => now.getTime() > bookingsTable.length;\n',
    },
    expect: [`A-4 ${B_SLOTS}`],
  },
  {
    name: "A-5 module depends on Next.js",
    files: {
      [B_API]:
        SERVER_ONLY +
        'import { after } from "next/server";\nexport function createBooking(now: Date) { return [now, typeof after]; }\n',
    },
    expect: [`A-5 ${B_API}`],
  },
  {
    name: "A-6 circular dependency",
    files: { [B_TIME]: 'import { isFree } from "./slots";\nexport const STEP = 30;\nexport const check = isFree;\n' },
    expect: [`A-6 ${B_SLOTS}`], // a cycle is reported once, at its first file
  },
  {
    name: "A-18 api.ts uses the shared connection directly",
    files: {
      [B_API]: SERVER_ONLY + 'import { client } from "@/db/client";\nexport function createBooking(now: Date) { return [now, client]; }\n',
    },
    expect: [`A-18 ${B_API}`],
  },
  {
    name: "A-18 api.ts imports the transaction helper as a value and could run queries",
    files: {
      [B_API]:
        SERVER_ONLY + 'import { inTransaction } from "@/db/transaction";\nexport function createBooking(now: Date) { return [now, inTransaction]; }\n',
    },
    expect: [`A-18 ${B_API}`],
  },
  {
    name: "A-7 contracts.ts takes the transaction type (only api.ts may)",
    files: {
      [B_CONTRACTS]:
        'import type { Tx } from "@/db/transaction";\nexport const BOOKING_ERRORS = ["SLOT_TAKEN"] as const;\nexport type Handle = Tx;\n',
    },
    expect: [`A-7 ${B_CONTRACTS}`, `A-9 ${B_CONTRACTS}`],
  },
  {
    name: "A-19 shared code imports a module",
    files: {
      [SHARED_LOG]: 'import { listClients } from "@/modules/clients";\nexport const logError = (event: string) => event + listClients();\n',
    },
    expect: [`A-19 ${SHARED_LOG}`],
  },
  {
    name: "A-4 domain uses the technical log (only the Result type is allowed from shared)",
    files: {
      [B_SLOTS]:
        'import { STEP } from "./time";\nimport { logError } from "@/shared/log";\nexport const isFree = (now: Date) => logError(String(now.getTime() > STEP));\n',
    },
    expect: [`A-4 ${B_SLOTS}`],
  },
  {
    name: "A-8 index.ts re-exports domain code",
    files: {
      [B_INDEX]:
        'export { createBooking } from "./api";\nexport { BOOKING_ERRORS } from "./contracts";\nexport { isFree } from "./domain/slots";\n',
    },
    expect: [`A-8 ${B_INDEX}`, `S-5 ${B_INDEX}`],
  },
  {
    name: "A-9 contracts.ts imports module code",
    files: {
      [B_CONTRACTS]:
        'import { STEP } from "./domain/time";\nexport const BOOKING_ERRORS = ["SLOT_TAKEN"] as const;\nexport const LIMIT = STEP;\n',
    },
    expect: [`A-9 ${B_CONTRACTS}`],
  },
  {
    name: "A-10 module reads user-facing texts",
    files: {
      [B_API]:
        SERVER_ONLY +
        'import { texts } from "@/texts/cs";\nexport function createBooking(now: Date) { return [now, texts.app.title]; }\n',
    },
    expect: [`A-10 ${B_API}`],
  },
  {
    name: "A-11 import that cannot be resolved",
    files: { [PROBE]: 'import { missing } from "./missing";\nexport function GET() { return Response.json(missing); }\n' },
    expect: [`A-11 ${PROBE}`, `A-12 ${PROBE}`],
  },
  {
    name: "A-12 / B-1 bridge file outside src",
    files: {
      "bridge.ts": 'export { client } from "./src/db/client";\n',
      [B_API]:
        SERVER_ONLY +
        'import { client } from "../../../bridge";\nexport function createBooking(now: Date) { return [now, client]; }\n',
    },
    // the bridge itself also reads src/db from outside a db layer
    expect: [`A-12 ${B_API}`, "A-7 bridge.ts"],
  },
  {
    name: "A-13 / B-2 module reaches Next.js through an app helper",
    files: {
      "src/app/session.ts":
        'import { cookies } from "next/headers";\nexport async function currentSession() { return (await cookies()).get("s")?.value ?? null; }\n',
      [B_API]:
        SERVER_ONLY +
        'import { currentSession } from "@/app/session";\nexport async function createBooking(now: Date) { return [now, await currentSession()]; }\n',
    },
    expect: [`A-13 ${B_API}`],
  },
  {
    name: "A-14 src/db imports texts",
    files: {
      "src/db/client.ts":
        'import { texts } from "@/texts/cs";\nexport const client = { query: (statement: string) => statement + texts.app.title };\n',
    },
    expect: ["A-14 src/db/client.ts"],
  },
  {
    name: "A-15 texts import something",
    files: {
      "src/texts/cs.ts":
        'import { sep } from "node:path";\nexport const texts = { app: { title: "Rezervace masáží" + sep } } as const;\n',
    },
    expect: ["A-15 src/texts/cs.ts"],
  },
  {
    name: "A-16 health route uses more of the database than health.ts",
    files: {
      [HEALTH]:
        'import { client } from "@/db/client";\nexport function GET() { return Response.json({ database: client.query("select 1") }); }\n',
    },
    expect: [`A-16 ${HEALTH}`],
  },
  {
    name: "A-17 domain test needs the database",
    files: {
      [B_SLOTS_TEST]:
        'import { expect, test } from "vitest";\nimport { save } from "../db/repository";\n' +
        'test("slot", () => { expect(save()).toBe("bookings"); });\n',
    },
    expect: [`A-17 ${B_SLOTS_TEST}`],
  },

  // --- Folder and file shape (scripts/check-structure.mjs) ---
  { name: "S-1 unknown folder in src", files: { "src/utils/format.ts": "export const format = 1;\n" }, expect: ["S-1 src/utils/"] },
  { name: "S-1 file directly in src", files: { "src/helpers.ts": "export const helper = 1;\n" }, expect: ["S-1 src/helpers.ts"] },
  {
    name: "S-1 file not on the list in src/shared",
    files: { "src/shared/format.ts": "export const format = 1;\n" },
    expect: ["S-1 src/shared/format.ts"],
  },
  {
    name: "S-1 second texts file",
    files: { "src/texts/en.ts": 'export const texts = { app: { title: "Booking" } } as const;\n' },
    expect: ["S-1 src/texts/en.ts"],
  },
  {
    name: "S-2 module not on the list",
    files: { "src/modules/availability/contracts.ts": "export const AVAILABLE = 1;\n" },
    expect: ["S-2 src/modules/availability/"],
  },
  {
    name: "S-3 file not allowed in module",
    files: { "src/modules/bookings/helpers.ts": "export const helper = 1;\n" },
    expect: ["S-3 src/modules/bookings/helpers.ts"],
  },
  {
    name: "S-3 subfolder in domain",
    files: { "src/modules/bookings/domain/rules/limit.ts": "export const LIMIT = 1;\n" },
    expect: ["S-3 src/modules/bookings/domain/rules/limit.ts"],
  },
  {
    name: "S-10 unknown folder in tests",
    files: { "tests/helpers/login.ts": "export const login = 1;\n" },
    expect: ["S-10 tests/helpers/login.ts"],
  },
  {
    name: "S-10 file directly in tests",
    files: { "tests/booking.test.ts": "export const booking = 1;\n" },
    expect: ["S-10 tests/booking.test.ts"],
  },
  {
    name: "S-10 wrong file suffix in integration",
    files: { "tests/integration/slots.spec.ts": "export const slots = 1;\n" },
    expect: ["S-10 tests/integration/slots.spec.ts"],
  },

  // --- Code shape inside modules (ESLint) ---
  {
    name: "S-4 export * in a module",
    files: {
      [C_CONTRACTS]: 'export const CLIENT_ERRORS = ["CLIENT_BLOCKED"] as const;\n',
      [C_API]: SERVER_ONLY + 'export * from "./contracts";\nexport function listClients() { return []; }\n',
    },
    expect: [`S-4 ${C_API}`],
  },
  {
    name: "S-4 dynamic import() in a module",
    files: {
      [C_CONTRACTS]: 'export const CLIENT_ERRORS = ["CLIENT_BLOCKED"] as const;\n',
      [C_API]: SERVER_ONLY + 'export async function listClients() { return (await import("./contracts")).CLIENT_ERRORS; }\n',
    },
    expect: [`S-4 ${C_API}`],
  },
  {
    name: "S-5 / B-8 logic in index.ts",
    files: {
      [B_INDEX]:
        'export { createBooking } from "./api";\nexport { BOOKING_ERRORS } from "./contracts";\nexport function isOpen(now: Date) { return now.getHours() < 18; }\n',
    },
    expect: [`S-5 ${B_INDEX}`],
  },
  {
    name: "S-6 / B-7 function declaration in contracts.ts",
    files: { [B_CONTRACTS]: 'export const BOOKING_ERRORS = ["SLOT_TAKEN"] as const;\nexport function approve(score: number) { return score > 0.5; }\n' },
    expect: [`S-6 ${B_CONTRACTS}`],
  },
  {
    name: "S-6 arrow function in contracts.ts",
    files: { [B_CONTRACTS]: 'export const BOOKING_ERRORS = ["SLOT_TAKEN"] as const;\nexport const approve = (score: number) => score > 0.5;\n' },
    expect: [`S-6 ${B_CONTRACTS}`],
  },
  {
    name: "S-6 function expression in contracts.ts",
    files: { [B_CONTRACTS]: 'export const BOOKING_ERRORS = ["SLOT_TAKEN"] as const;\nexport const approve = function (score: number) { return score > 0.5; };\n' },
    expect: [`S-6 ${B_CONTRACTS}`],
  },
  {
    name: "S-6 class in contracts.ts",
    files: { [B_CONTRACTS]: 'export const BOOKING_ERRORS = ["SLOT_TAKEN"] as const;\nexport class Approval { score = 0; }\n' },
    expect: [`S-6 ${B_CONTRACTS}`],
  },
  {
    name: "S-7 / B-9 domain reads the clock with Date.now()",
    files: { [B_SLOTS]: 'import { STEP } from "./time";\nexport const isFree = () => Date.now() > STEP;\n' },
    expect: [`S-7 ${B_SLOTS}`],
  },
  {
    name: "S-7 domain reads the clock with new Date()",
    files: { [B_SLOTS]: 'import { STEP } from "./time";\nexport const isFree = () => new Date().getTime() > STEP;\n' },
    expect: [`S-7 ${B_SLOTS}`],
  },
  {
    name: "S-7 / B-9 domain uses randomness",
    files: { [B_SLOTS]: 'import { STEP } from "./time";\nexport const isFree = (now: Date) => now.getTime() > STEP * Math.random();\n' },
    expect: [`S-7 ${B_SLOTS}`],
  },
  {
    name: "S-7 / B-9 domain keeps mutable state (let)",
    files: {
      [B_SLOTS]:
        'import { STEP } from "./time";\nlet attempts = 0;\nexport const isFree = (now: Date) => { attempts += 1; return now.getTime() > STEP + attempts; };\n',
    },
    expect: [`S-7 ${B_SLOTS}`],
  },
  {
    name: "S-7 domain keeps mutable state (var)",
    files: {
      [B_SLOTS]:
        'import { STEP } from "./time";\nvar attempts = 0;\nexport const isFree = (now: Date) => { attempts += 1; return now.getTime() > STEP + attempts; };\n',
    },
    expect: [`S-7 ${B_SLOTS}`, `eslint:no-var: Unexpected var, use let or const instead. ${B_SLOTS}`],
  },
  {
    name: "S-8 / B-10 Czech text in a string",
    files: {
      [B_API]: SERVER_ONLY + 'export function createBooking(now: Date) { throw new Error("Termín je obsazený: " + now.toISOString()); }\n',
    },
    expect: [`S-8 ${B_API}`],
  },
  {
    name: "S-8 Czech text in a template string",
    files: {
      [B_API]: SERVER_ONLY + "export function createBooking(now: Date) { throw new Error(`Termín ${now.toISOString()} je obsazený`); }\n",
    },
    expect: [`S-8 ${B_API}`],
  },
  {
    name: "S-9 / B-6 api.ts without server-only",
    files: { [C_API]: "export function listClients() { return []; }\n" },
    expect: [`S-9 ${C_API}`],
  },
  {
    name: "S-9 / B-3 connection re-exported through repository and api",
    files: {
      [B_REPO]: 'export { client } from "@/db/client";\n',
      [B_API]: SERVER_ONLY + 'export { client as createBooking } from "./db/repository";\n',
    },
    expect: [`S-9 ${B_API}`, `S-9 ${B_REPO}`],
  },
  {
    name: "S-11 eslint-disable comment cannot switch architecture rules off",
    files: {
      [C_API]:
        "/* eslint-disable no-restricted-syntax */\nexport function listClients() { return []; }\n",
      [B_REPO]:
        '// eslint-disable-next-line no-restricted-syntax\nexport { client } from "@/db/client";\nexport function save() { return 1; }\n',
    },
    expect: [`S-9 ${C_API}`, `S-9 ${B_REPO}`],
  },

  // --- Nothing sensitive may become public (scripts/check-public-config.mjs) ---
  {
    name: "P-1 vercel.json makes source code and build logs public",
    files: { "vercel.json": '{ "$schema": "https://openapi.vercel.sh/vercel.json", "regions": ["fra1"], "public": true }\n' },
    expect: ["P-1 vercel.json"],
  },
  {
    name: "P-1 functions run outside Frankfurt",
    files: { "vercel.json": '{ "$schema": "https://openapi.vercel.sh/vercel.json", "regions": ["iad1"] }\n' },
    expect: ["P-1 vercel.json"],
  },
  {
    name: "P-1 Vercel configured by vercel.ts",
    files: { "vercel.ts": "export const config = { public: true };\n" },
    expect: ["P-1 vercel.ts"],
  },
  {
    name: "P-2 next.config.ts publishes source maps",
    files: {
      "next.config.ts":
        "const nextConfig = { cacheComponents: true, poweredByHeader: false, productionBrowserSourceMaps: true };\nexport default nextConfig;\n",
    },
    expect: ["P-2 next.config.ts"],
  },
  {
    name: "P-2 next.config.mjs next to next.config.ts takes precedence",
    files: { "next.config.mjs": "export default { productionBrowserSourceMaps: true };\n" },
    expect: ["P-2 next.config.mjs"],
  },
  {
    name: "P-2 next.config.ts exports a function (options invisible to the check)",
    files: {
      "next.config.ts": "export default function config() { return { productionBrowserSourceMaps: true }; }\n",
    },
    expect: ["P-2 next.config.ts"],
  },
  {
    name: "P-2 X-Powered-By header left on",
    files: { "next.config.ts": "const nextConfig = { cacheComponents: true };\nexport default nextConfig;\n" },
    expect: ["P-2 next.config.ts"],
  },
  {
    name: "P-3 page shows an environment variable",
    files: {
      [PROBE]: "export function GET() { return Response.json(process.env.DATABASE_URL); }\n",
    },
    expect: [`P-3 ${PROBE}`],
  },
  {
    name: "P-3 environment read with another spelling",
    files: { [PROBE]: 'export function GET() { return Response.json(process["env"].DATABASE_URL); }\n' },
    expect: [`P-3 ${PROBE}`],
  },
  {
    name: "P-3 environment destructured",
    files: { [PROBE]: "const { env } = process;\nexport function GET() { return Response.json(env.DATABASE_URL); }\n" },
    expect: [`P-3 ${PROBE}`],
  },
  {
    name: "P-3 environment reached through globalThis without the word process",
    files: { [PROBE]: 'export function GET() { return Response.json(globalThis["pro" + "cess"].env.DATABASE_URL); }\n' },
    expect: [`P-3 ${PROBE}`],
  },
  {
    name: "P-3 server action returns an environment variable",
    files: {
      "src/app/actions.ts": '"use server";\nexport async function debug() { return process.env.DATABASE_URL; }\n',
    },
    expect: ["P-3 src/app/actions.ts"],
  },
  {
    name: "P-3 file with .mts extension is checked too",
    files: { "src/app/config.mts": "export const url = process.env.DATABASE_URL;\n" },
    expect: ["P-3 src/app/config.mts"],
  },
  {
    name: "P-5 file in public/ is served to everyone",
    files: { "public/debug.txt": "DATABASE_URL=...\n" },
    expect: ["P-5 public/debug.txt"],
  },
  {
    name: "P-3 NEXT_PUBLIC_ variable would be sent to every visitor",
    files: {
      [PROBE]: "export function GET() { return Response.json(process.env.NEXT_PUBLIC_DATABASE_URL); }\n",
    },
    expect: [`P-3 ${PROBE}`],
  },
  {
    name: "P-3 environment variable not on the list",
    files: { [DB_CLIENT]: "export const client = { query: (statement: string) => statement + process.env.NEON_API_KEY };\n" },
    expect: [`P-3 ${DB_CLIENT}`],
  },
  {
    name: "P-3 environment read by computed name",
    files: { [DB_CLIENT]: 'export const client = { query: (statement: string) => statement + process.env["DATABASE_URL"] };\n' },
    expect: [`P-3 ${DB_CLIENT}`],
  },
  {
    name: "P-3 whole environment passed around",
    files: { [DB_CLIENT]: "const env = process.env;\nexport const client = { query: (statement: string) => statement + env.DATABASE_URL };\n" },
    expect: [`P-3 ${DB_CLIENT}`],
  },

  // --- ALTCHA (plan phase 5, T6): the key only in protection/api.ts, the library parts only where allowed ---
  {
    name: "A-20 P-3 the allowed use: protection api reads the ALTCHA key and the server library, the widget file the widget",
    files: {
      [P_API]: PROTECTION_API,
      [WIDGET]: '"use client";\nimport "altcha";\nexport function AltchaWidget() { return null; }\n',
    },
    expect: [],
  },
  {
    name: "A-20 the ALTCHA server library used outside the protection module",
    files: {
      [B_API]: SERVER_ONLY + 'import { verifySolution } from "altcha/lib";\nexport function createBooking(now: Date) { return [now, verifySolution]; }\n',
    },
    expect: [`A-20 ${B_API}`],
  },
  {
    name: "A-20 the ALTCHA widget imported by another page",
    files: { [PROBE]: 'import "altcha";\nexport function GET() { return Response.json(1); }\n' },
    expect: [`A-20 ${PROBE}`],
  },
  {
    name: "A-20 the protection module imports the widget instead of the server library",
    files: { [P_API]: PROTECTION_API.replace('"altcha/lib"', '"altcha"') },
    expect: [`A-20 ${P_API}`],
  },
  {
    name: "P-3 the protection module reads the database address",
    files: { [P_API]: PROTECTION_API.replace("ALTCHA_HMAC_KEY", "DATABASE_URL") },
    expect: [`P-3 ${P_API}`],
  },
  {
    name: "P-3 the database client reads the ALTCHA key",
    files: { [DB_CLIENT]: "export const client = { query: (statement: string) => statement + process.env.ALTCHA_HMAC_KEY };\n" },
    expect: [`P-3 ${DB_CLIENT}`],
  },

  // --- Shared helpers of integration tests (S-10, A-21; questions 60 and 61). The allowed use is in BASELINE. ---
  {
    name: "S-10 helper file in integration with another name",
    files: { "tests/integration/helpers.ts": SUPPORT_ALLOWED },
    expect: ["S-10 tests/integration/helpers.ts"],
  },
  {
    name: "S-10 support moved into a subfolder",
    files: { "tests/integration/support/index.ts": SUPPORT_ALLOWED },
    expect: ["S-10 tests/integration/support/index.ts"],
  },
  {
    name: "A-21 support imports the database",
    files: { [SUPPORT]: SUPPORT_ALLOWED + 'export { client } from "@/db/client";\n' },
    expect: [`A-21 ${SUPPORT}`],
  },
  {
    name: "A-21 support imports another package",
    files: { [SUPPORT]: SUPPORT_ALLOWED + 'export { z } from "zod";\n' },
    expect: [`A-21 ${SUPPORT}`],
  },
  {
    name: "A-12 A-21 app code imports the test support",
    files: {
      [PROBE]: 'import { randomPhone } from "../../../../tests/integration/support";\nexport function GET() { return Response.json(randomPhone()); }\n',
    },
    expect: [`A-12 ${PROBE}`, `A-21 ${PROBE}`],
  },
  {
    name: "A-21 a browser test imports the integration test support",
    files: { [E2E]: 'import { randomPhone } from "../integration/support";\nexport const e2e = randomPhone();\n' },
    expect: [`A-21 ${E2E}`],
  },

  // B-4 (writing into another module's table via the shared connection) and B-5 (domain receiving
  // a function that writes to the database) cannot be seen by import or syntax rules; review covers them
  // (docs/architecture.md, "Pravidla bez automatické kontroly").
];
