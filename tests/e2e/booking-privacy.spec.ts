import { randomInt, randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import pg from "pg";

// R-12: the client's page (HTML with the data for the browser) and the answer to a sent form contain nothing
// of somebody else's booking: no name, phone, address, note, service or booked time (plan phase 5, T9).
// Writes data: runs only against the local app started by Playwright with the TEST database (spec R-20).
// Blocked times (phase 6) have their own case: the times they cover are not on the page, not even hidden.

try {
  process.loadEnvFile(".env.local");
} catch {
  // CI provides TEST_DATABASE_URL directly
}
const databaseUrl = process.env.TEST_DATABASE_URL ?? "";
const SERVICE_ID = "6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f"; // seeded by migrations/0001, 60 minutes

test.beforeAll(({ baseURL }) => {
  if (!baseURL || !/^http:\/\/localhost:3100\/?$/.test(baseURL)) throw new Error(`refusing to write to ${baseURL} (spec R-20)`);
  if (!new URL(databaseUrl).pathname.endsWith("_test")) throw new Error("refusing a database not ending with _test (spec R-20)");
});

let pool: pg.Pool;
test.beforeAll(async () => {
  pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  await pool.query("delete from bookings where customer_name like 'E2E Cizí %' or customer_name like 'E2E Soukromí %'");
});
// Every web submission of the run comes from one address; after 10 in an hour the IP limit (R-18/AK3) would refuse
// the next one. These tests are about other rules (R-18 has its own tests in shared-protection.test.ts), so each
// starts with the limit empty. Only rows of real addresses: integration tests use keys starting with test-.
test.beforeEach(async () => {
  await pool.query("delete from booking_submissions where client_key not like 'test-%'");
});
test.afterAll(async () => {
  await pool.query("delete from bookings where customer_name like 'E2E Cizí %' or customer_name like 'E2E Soukromí %'");
  await pool.end();
});

// Values that cannot appear on the page by chance.
function stranger() {
  const tag = randomUUID().slice(0, 8);
  const digits = String(randomInt(700_000_000, 800_000_000));
  const phone = `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  return { name: `E2E Cizí ${tag}`, phone, digits, address: `Skrytá ${tag} 12, Praha`, note: `Cizí poznámka ${tag}`, service: `Cizí služba ${tag}` };
}
type Stranger = ReturnType<typeof stranger>;
const secretsOf = (s: Stranger) => [s.name, s.phone, s.digits, s.address, s.note, s.service];

// Somebody else's booking written straight into the database, at the client's place so it has an address.
async function bookAsStranger(s: Stranger, day: string, start: string, minutes: number) {
  await pool.query(
    `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at,
       customer_name, customer_phone, customer_address, note, location, form_token)
     values ($1, $2, $3, 700, ($4 || ' ' || $5 || ' Europe/Prague')::timestamptz,
       ($4 || ' ' || $5 || ' Europe/Prague')::timestamptz + make_interval(mins => $3),
       $6, $7, $8, $9, 'client_home', $10)`,
    [SERVICE_ID, s.service, minutes, day, start, s.name, s.phone, s.address, s.note, randomUUID()],
  );
}

// Offered working days (Monday, Tuesday, Thursday, Friday) from the end of the offer: other test files use the
// first days and change Wednesdays.
async function lateWorkdays(page: Page): Promise<string[]> {
  await page.goto("/");
  const days = await page.getByLabel("Den").locator("option").evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
  return days.filter((day) => [1, 2, 4, 5].includes(new Date(`${day}T12:00:00Z`).getUTCDay())).reverse();
}

const times = (page: Page) => page.getByRole("group", { name: "Čas" }).getByRole("radio");

test("R-12/AK1 the offer of a day with somebody else's booking contains none of its data, at both places", async ({ page }) => {
  const [day] = await lateWorkdays(page);
  const s = stranger();
  // 13:05 to 14:05 is off the 30-minute grid, so neither time can be an offered time of the day.
  await bookAsStranger(s, day, "13:05", 60);

  for (const place of ["studio", "client_home"]) {
    const response = await page.goto(`/?misto=${place}&den=${day}`);
    await expect(times(page).first(), place).toBeVisible();
    const body = (await response?.text()) ?? "";
    for (const secret of [...secretsOf(s), "13:05", "14:05"]) expect(body, `${place}: ${secret}`).not.toContain(secret);
  }
});

test("R-12/AK1 R-12/AK2 a time taken meanwhile is refused with a message and an answer without the other booking's data", async ({ page }) => {
  const [, day] = await lateWorkdays(page);
  await page.goto(`/?misto=studio&den=${day}`);
  const first = times(page).first();
  const time = await first.getAttribute("value");
  if (!time) throw new Error("time without value");
  await first.check();
  await page.getByLabel("Jméno a příjmení").fill(`E2E Soukromí ${randomUUID().slice(0, 8)}`);
  await page.getByLabel("Telefon").fill(String(randomInt(700_000_000, 800_000_000)));

  // Somebody else books the same time before the client sends the form.
  const s = stranger();
  await bookAsStranger(s, day, time, 60);
  const answered = page.waitForResponse((response) => response.request().method() === "POST");
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  const body = await (await answered).text();

  await expect(page.getByRole("form", { name: "Objednat masáž" }).getByRole("alert")).toContainText("Tento čas si mezitím rezervoval někdo jiný.");
  for (const secret of secretsOf(s)) {
    expect(body, secret).not.toContain(secret);
    await expect(page.getByRole("form", { name: "Objednat masáž" }).getByRole("alert"), secret).not.toContainText(secret);
  }
});

test("R-12/AK2 a fully booked day says only that there is no free time, without the reason or the bookings", async ({ page }) => {
  const [, , day] = await lateWorkdays(page);
  // The whole working day 9:00-17:00 (migrations/0004) in two bookings of 4 hours.
  const morning = stranger();
  const afternoon = stranger();
  await bookAsStranger(morning, day, "09:00", 240);
  await bookAsStranger(afternoon, day, "13:00", 240);

  const response = await page.goto(`/?misto=studio&den=${day}`);
  await expect(page.getByText("V tento den není volný termín.")).toBeVisible();
  await expect(times(page)).toHaveCount(0);
  const body = (await response?.text()) ?? "";
  for (const secret of [...secretsOf(morning), ...secretsOf(afternoon)]) expect(body, secret).not.toContain(secret);
});

test("R-12/AK1 the offer of a day with a block contains neither its times nor the times it covers, at both places", async ({ page }) => {
  const [, , , day] = await lateWorkdays(page);
  // 10:05 to 11:05 is off the 30-minute grid, so neither time can be an offered time of the day.
  const { rows } = await pool.query(
    `insert into blocks (starts_at, ends_at)
     values (($1 || ' 10:05 Europe/Prague')::timestamptz, ($1 || ' 11:05 Europe/Prague')::timestamptz) returning id`,
    [day],
  );
  try {
    for (const place of ["studio", "client_home"]) {
      const response = await page.goto(`/?misto=${place}&den=${day}`);
      await expect(times(page).first(), place).toBeVisible();
      for (const covered of ["10:00", "10:30", "11:00"]) await expect(page.getByRole("radio", { name: covered }), `${place}: ${covered}`).toHaveCount(0);
      const body = (await response?.text()) ?? "";
      for (const secret of ["10:05", "11:05"]) expect(body, `${place}: ${secret}`).not.toContain(secret);
    }
  } finally {
    await pool.query("delete from blocks where id = $1", [rows[0].id]);
  }
});
