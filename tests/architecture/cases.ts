// Cases for the permanent architecture rule test (docs/architecture.md, rules A-*, S-*; red-team bypasses B-*).
// Every case = the allowed BASELINE project + one intentional change.
// `expect` is the exact set of rule IDs that must fire: missing rule = the check got weaker,
// extra rule = the check got noisier. An empty set means the change is allowed.

type Files = Record<string, string>;

export type ArchitectureCase = {
  name: string;
  files: Files;
  expect: string[];
};

const SERVER_ONLY = 'import "server-only";\n';

// A small project that follows every rule. It also covers the allowed exceptions:
// the health route reading src/db/health.ts (A-16) and a domain test using the clock (S-7 ignores tests).
export const BASELINE: Record<string, string> = {
  "src/texts/cs.ts": 'export const texts = { app: { title: "Rezervace masáží" } } as const;\n',
  "src/db/client.ts": "export const client = { query: (statement: string) => statement };\n",
  "src/db/health.ts":
    'import { client } from "./client";\nexport function checkDatabase() { return client.query("select 1"); }\n',
  "src/app/api/health/route.ts":
    'import { checkDatabase } from "@/db/health";\nexport function GET() { return Response.json({ database: checkDatabase() }); }\n',
  "src/app/api/probe/route.ts":
    'import { createBooking, BOOKING_ERRORS } from "@/modules/bookings";\nimport { texts } from "@/texts/cs";\n' +
    "export function GET() { return Response.json([createBooking(new Date()), BOOKING_ERRORS, texts.app.title]); }\n",
  "src/modules/bookings/index.ts":
    'export { createBooking } from "./api";\nexport { BOOKING_ERRORS } from "./contracts";\n',
  "src/modules/bookings/api.ts":
    SERVER_ONLY +
    'import { save } from "./db/repository";\nimport { isFree } from "./domain/slots";\nimport { listClients } from "@/modules/clients";\n' +
    "export function createBooking(now: Date) { return [save(), isFree(now), listClients()]; }\n",
  "src/modules/bookings/contracts.ts": 'export const BOOKING_ERRORS = ["SLOT_TAKEN"] as const;\n',
  "src/modules/bookings/domain/slots.ts":
    'import { STEP } from "./time";\nexport const isFree = (now: Date) => now.getTime() > STEP;\n',
  "src/modules/bookings/domain/slots.test.ts":
    'import { isFree } from "./slots";\nexport const probe = isFree(new Date());\n',
  "src/modules/bookings/domain/time.ts": "export const STEP = 30;\n",
  "src/modules/bookings/db/schema.ts": 'export const bookingsTable = "bookings";\n',
  "src/modules/bookings/db/repository.ts":
    'import { client } from "@/db/client";\nimport { bookingsTable } from "./schema";\n' +
    "export function save() { return client.query(bookingsTable); }\n",
  "src/modules/clients/index.ts": 'export { listClients } from "./api";\n',
  "src/modules/clients/api.ts": SERVER_ONLY + "export function listClients() { return []; }\n",
};

const PROBE_ROUTE = "src/app/api/probe/route.ts";
const BOOKINGS_API = "src/modules/bookings/api.ts";

export const CASES: ArchitectureCase[] = [
  { name: "baseline project is allowed", files: {}, expect: [] },

  // --- Imports between parts of the app (dependency-cruiser) ---
  {
    name: "A-1 app imports module internals instead of index.ts",
    files: {
      [PROBE_ROUTE]:
        'import { createBooking } from "@/modules/bookings/api";\nexport function GET() { return Response.json(createBooking(new Date())); }\n',
    },
    expect: ["A-1"],
  },
  {
    name: "A-2 app imports a database library",
    files: {
      [PROBE_ROUTE]: 'import { Pool } from "pg";\nexport function GET() { return Response.json(typeof Pool); }\n',
    },
    expect: ["A-2", "A-7"],
  },
  {
    name: "A-3 module imports another module's internals",
    files: {
      "src/modules/clients/api.ts":
        SERVER_ONLY +
        'import { BOOKING_ERRORS } from "@/modules/bookings/contracts";\nexport function listClients() { return [...BOOKING_ERRORS]; }\n',
    },
    expect: ["A-3"],
  },
  {
    name: "A-4 domain imports the database layer",
    files: {
      "src/modules/bookings/domain/slots.ts":
        'import { bookingsTable } from "../db/schema";\nexport const isFree = (now: Date) => now.getTime() > bookingsTable.length;\n',
    },
    expect: ["A-4"],
  },
  {
    name: "A-5 module depends on Next.js",
    files: {
      [BOOKINGS_API]:
        SERVER_ONLY +
        'import { after } from "next/server";\nexport function createBooking(now: Date) { return [now, typeof after]; }\n',
    },
    expect: ["A-5"],
  },
  {
    name: "A-6 circular dependency",
    files: {
      "src/modules/bookings/domain/time.ts":
        'import { isFree } from "./slots";\nexport const STEP = 30;\nexport const check = isFree;\n',
    },
    expect: ["A-6"],
  },
  {
    name: "A-7 api.ts uses the shared connection directly",
    files: {
      [BOOKINGS_API]:
        SERVER_ONLY +
        'import { client } from "@/db/client";\nexport function createBooking(now: Date) { return [now, client]; }\n',
    },
    expect: ["A-7"],
  },
  {
    name: "A-8 index.ts re-exports domain code",
    files: {
      "src/modules/bookings/index.ts":
        'export { createBooking } from "./api";\nexport { BOOKING_ERRORS } from "./contracts";\nexport { isFree } from "./domain/slots";\n',
    },
    expect: ["A-8", "S-5"],
  },
  {
    name: "A-9 contracts.ts imports module code",
    files: {
      "src/modules/bookings/contracts.ts":
        'import { STEP } from "./domain/time";\nexport const BOOKING_ERRORS = ["SLOT_TAKEN"] as const;\nexport const LIMIT = STEP;\n',
    },
    expect: ["A-9"],
  },
  {
    name: "A-10 module reads user-facing texts",
    files: {
      [BOOKINGS_API]:
        SERVER_ONLY +
        'import { texts } from "@/texts/cs";\nexport function createBooking(now: Date) { return [now, texts.app.title]; }\n',
    },
    expect: ["A-10"],
  },
  {
    name: "A-11 import that cannot be resolved",
    files: {
      [PROBE_ROUTE]: 'import { missing } from "./missing";\nexport function GET() { return Response.json(missing); }\n',
    },
    expect: ["A-11", "A-12"],
  },
  {
    name: "A-12 / B-1 bridge file outside src",
    files: {
      "bridge.ts": 'export { client } from "./src/db/client";\n',
      [BOOKINGS_API]:
        SERVER_ONLY +
        'import { client } from "../../../bridge";\nexport function createBooking(now: Date) { return [now, client]; }\n',
    },
    expect: ["A-12", "A-7"], // the bridge itself reads src/db from outside a db layer
  },
  {
    name: "A-13 / B-2 module reaches Next.js through an app helper",
    files: {
      "src/app/session.ts":
        'import { cookies } from "next/headers";\nexport async function currentSession() { return (await cookies()).get("s")?.value ?? null; }\n',
      [BOOKINGS_API]:
        SERVER_ONLY +
        'import { currentSession } from "@/app/session";\nexport async function createBooking(now: Date) { return [now, await currentSession()]; }\n',
    },
    expect: ["A-13"],
  },
  {
    name: "A-14 src/db imports texts",
    files: {
      "src/db/client.ts":
        'import { texts } from "@/texts/cs";\nexport const client = { query: (statement: string) => statement + texts.app.title };\n',
    },
    expect: ["A-14"],
  },
  {
    name: "A-15 texts import something",
    files: {
      "src/texts/cs.ts":
        'import { sep } from "node:path";\nexport const texts = { app: { title: "Rezervace masáží" + sep } } as const;\n',
    },
    expect: ["A-15"],
  },
  {
    name: "A-16 health route uses more of the database than health.ts",
    files: {
      "src/app/api/health/route.ts":
        'import { client } from "@/db/client";\nexport function GET() { return Response.json({ database: client.query("select 1") }); }\n',
    },
    expect: ["A-16"],
  },

  // --- Folder and file shape (scripts/check-structure.mjs) ---
  { name: "S-1 unknown folder in src", files: { "src/utils/format.ts": "export const format = 1;\n" }, expect: ["S-1"] },
  { name: "S-1 file directly in src", files: { "src/helpers.ts": "export const helper = 1;\n" }, expect: ["S-1"] },
  {
    name: "S-1 second texts file",
    files: { "src/texts/en.ts": 'export const texts = { app: { title: "Booking" } } as const;\n' },
    expect: ["S-1"],
  },
  {
    name: "S-2 module not on the list",
    files: { "src/modules/availability/contracts.ts": "export const AVAILABLE = 1;\n" },
    expect: ["S-2"],
  },
  {
    name: "S-3 file not allowed in module",
    files: { "src/modules/bookings/helpers.ts": "export const helper = 1;\n" },
    expect: ["S-3"],
  },
  {
    name: "S-3 subfolder in domain",
    files: { "src/modules/bookings/domain/rules/limit.ts": "export const LIMIT = 1;\n" },
    expect: ["S-3"],
  },

  // --- Code shape inside modules (ESLint) ---
  {
    name: "S-4 export * in a module",
    files: {
      "src/modules/clients/contracts.ts": 'export const CLIENT_ERRORS = ["CLIENT_BLOCKED"] as const;\n',
      "src/modules/clients/api.ts":
        SERVER_ONLY + 'export * from "./contracts";\nexport function listClients() { return []; }\n',
    },
    expect: ["S-4"],
  },
  {
    name: "S-4 dynamic import() in a module",
    files: {
      "src/modules/clients/contracts.ts": 'export const CLIENT_ERRORS = ["CLIENT_BLOCKED"] as const;\n',
      "src/modules/clients/api.ts":
        SERVER_ONLY + 'export async function listClients() { return (await import("./contracts")).CLIENT_ERRORS; }\n',
    },
    expect: ["S-4"],
  },
  {
    name: "S-5 / B-8 logic in index.ts",
    files: {
      "src/modules/bookings/index.ts":
        'export { createBooking } from "./api";\nexport { BOOKING_ERRORS } from "./contracts";\nexport function isOpen(now: Date) { return now.getHours() < 18; }\n',
    },
    expect: ["S-5"],
  },
  {
    name: "S-6 / B-7 logic in contracts.ts",
    files: {
      "src/modules/bookings/contracts.ts":
        'export const BOOKING_ERRORS = ["SLOT_TAKEN"] as const;\nexport function approveBooking(score: number) { return score > 0.5; }\n',
    },
    expect: ["S-6"],
  },
  {
    name: "S-7 / B-9 domain reads the clock",
    files: {
      "src/modules/bookings/domain/slots.ts":
        'import { STEP } from "./time";\nexport const isFree = () => Date.now() > STEP;\n',
    },
    expect: ["S-7"],
  },
  {
    name: "S-7 / B-9 domain uses randomness",
    files: {
      "src/modules/bookings/domain/slots.ts":
        'import { STEP } from "./time";\nexport const isFree = (now: Date) => now.getTime() > STEP * Math.random();\n',
    },
    expect: ["S-7"],
  },
  {
    name: "S-7 / B-9 domain keeps mutable state",
    files: {
      "src/modules/bookings/domain/slots.ts":
        'import { STEP } from "./time";\nlet attempts = 0;\nexport const isFree = (now: Date) => { attempts += 1; return now.getTime() > STEP + attempts; };\n',
    },
    expect: ["S-7"],
  },
  {
    name: "S-8 / B-10 Czech text in a module",
    files: {
      [BOOKINGS_API]:
        SERVER_ONLY + 'export function createBooking(now: Date) { throw new Error("Termín je obsazený: " + now.toISOString()); }\n',
    },
    expect: ["S-8"],
  },
  {
    name: "S-9 / B-6 api.ts without server-only",
    files: { "src/modules/clients/api.ts": "export function listClients() { return []; }\n" },
    expect: ["S-9"],
  },
  {
    name: "S-9 / B-3 connection re-exported through repository and api",
    files: {
      "src/modules/bookings/db/repository.ts": 'export { client } from "@/db/client";\n',
      [BOOKINGS_API]:
        SERVER_ONLY +
        'export { client as createBooking } from "./db/repository";\n',
    },
    expect: ["S-9"],
  },
  // B-4 (writing into another module's table via the shared connection) and B-5 (domain receiving
  // a function that writes to the database) cannot be seen by import or syntax rules; review covers them
  // (docs/architecture.md, "Pravidla bez automatické kontroly").
];
