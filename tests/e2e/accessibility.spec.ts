import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import pg from "pg";

// N-2: the automatic accessibility check axe-core (WCAG 2.0, 2.1 and 2.2, levels A and AA) on every page of the
// client and the owner, on a phone (360 px) and a computer (1280 px). axe finds on average 57 % of WCAG problems
// (decisions.md); keyboard, focus and zoom have their own tests.
// Writes data (a login, one card and one booking of its own): runs only against the local app with the TEST
// database (spec R-20).
const PASSWORD = "e2e owner password";
const WIDTHS = [360, 1280];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

try {
  process.loadEnvFile(".env.local");
} catch {
  // CI provides TEST_DATABASE_URL directly
}
const databaseUrl = process.env.TEST_DATABASE_URL ?? "";

let pool: pg.Pool;
let bookingId = "";
let clientId = "";
test.beforeAll(async ({ baseURL }) => {
  if (!baseURL || !/^http:\/\/localhost:3100\/?$/.test(baseURL)) throw new Error(`refusing to write to ${baseURL} (spec R-20)`);
  if (!new URL(databaseUrl).pathname.endsWith("_test")) throw new Error("refusing a database not ending with _test (spec R-20)");
  pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  await pool.query("delete from login_attempts");
  // The same code as `npm run owner:set-password`, run as an ES module in its own process (as in booking-flow).
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      'import pg from "pg"; import { setOwnerPassword } from "./scripts/owner-set-password.mjs";' +
        "const pool = new pg.Pool({ connectionString: process.env.E2E_DATABASE_URL, max: 1 });" +
        "await setOwnerPassword(pool, process.env.E2E_PASSWORD); await pool.end();",
    ],
    { env: { ...process.env, E2E_DATABASE_URL: databaseUrl, E2E_PASSWORD: PASSWORD } },
  );
  // A card with a note and a confirmed booking on a far day no other test uses, so the detail and the card have content.
  const phone = String(randomInt(700_000_000, 800_000_000)).replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
  const client = await pool.query("insert into clients (name, phone) values ('E2E Přístupnost Nováková', $1) returning id", [phone]);
  clientId = client.rows[0].id;
  await pool.query("insert into client_notes (client_id, note_date, text) values ($1, '2031-04-15', 'Záda, pozor na levé rameno.')", [clientId]);
  const booking = await pool.query(
    `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, status, form_token, client_id)
     select id, name, 60, 700, '2031-04-15 10:00 Europe/Prague'::timestamptz, '2031-04-15 11:00 Europe/Prague'::timestamptz, 'E2E Přístupnost Nováková', $1, 'confirmed', gen_random_uuid(), $2
     from services where id = '6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f' returning id`,
    [phone, clientId],
  );
  bookingId = booking.rows[0].id;
});
test.afterAll(async () => {
  await pool.query("delete from bookings where id = $1", [bookingId]);
  await pool.query("delete from client_notes where client_id = $1", [clientId]);
  await pool.query("delete from clients where id = $1", [clientId]);
  await pool.end();
});

// The violations as readable lines (rule, impact, element), so a failing test says what to fix.
async function violations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return result.violations.flatMap((v) => v.nodes.map((node) => `${v.id} (${v.impact}): ${node.target.join(" ")} – ${v.help}`));
}

// Opens a page and waits until its content has streamed in: axe must check the content, not "Načítám…".
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByText("Načítám…")).toHaveCount(0);
}

async function logIn(page: Page) {
  await page.goto("/sprava");
  await page.getByLabel("Heslo").fill(PASSWORD);
  await page.getByRole("button", { name: "Přihlásit" }).click();
  await expect(page.getByRole("button", { name: "Odhlásit" })).toBeVisible();
}

// Opens the first offered day that still has a free time, so the booking form with its times is on the page.
async function openDayWithFreeTime(page: Page) {
  await page.goto("/");
  const days = await page.getByLabel("Den").locator("option").evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
  for (const day of days.slice(0, 10)) {
    await page.goto(`/?misto=studio&den=${day}`);
    const firstTime = page.getByRole("group", { name: "Čas" }).getByRole("radio").first();
    await expect(firstTime.or(page.getByText("V tento den není volný termín."))).toBeVisible();
    if (await firstTime.isVisible()) return;
  }
  throw new Error("no free time in the first 10 days");
}

const CLIENT_PAGES = ["/", "/?misto=client_home", "/stranka-ktera-neexistuje", "/sprava"];
const OWNER_PAGES = () => [
  "/sprava",
  "/sprava/rezervace/nova",
  `/sprava/rezervace/${bookingId}`,
  "/sprava/blokace",
  "/sprava/zrusit-dny",
  "/sprava/klienti",
  `/sprava/klienti/${clientId}`,
  "/sprava/audit",
  "/sprava/sluzby",
  "/sprava/nastaveni",
];

for (const width of WIDTHS) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test(`N-2 axe finds no violation on the client pages and the login at ${width} px`, async ({ page }) => {
      const found: string[] = [];
      for (const path of CLIENT_PAGES) {
        await open(page, path);
        found.push(...(await violations(page)).map((line) => `${path} ${line}`));
      }
      await openDayWithFreeTime(page);
      found.push(...(await violations(page)).map((line) => `booking form ${line}`));
      expect(found).toEqual([]);
    });

    test(`N-2 axe finds no violation on a refused login at ${width} px`, async ({ page }) => {
      await page.goto("/sprava");
      await page.getByLabel("Heslo").fill("wrong password");
      await page.getByRole("button", { name: "Přihlásit" }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      expect(await violations(page)).toEqual([]);
      await pool.query("delete from login_attempts");
    });

    test(`N-2 axe finds no violation on the owner's pages at ${width} px`, async ({ page }) => {
      test.setTimeout(120_000);
      await logIn(page);
      const found: string[] = [];
      for (const path of OWNER_PAGES()) {
        await open(page, path);
        found.push(...(await violations(page)).map((line) => `${path} ${line}`));
      }
      expect(found).toEqual([]);
    });
  });
}
