import { randomInt, randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import pg from "pg";

// The booking form computes ALTCHA before it sends: 0.6–3.3 s measured, longer on a busy computer (decisions.md
// 2026-11-11, spec N-6/AK1). The first check after sending waits for the final result up to 30 s; the others keep 5 s.
const SUBMITTED = { timeout: 30_000 };

// The client's booking form of phase 5: place, address, note, values kept after an error, ALTCHA (spec F-2, F-4, F-5).
// Writes data: runs only against the local app started by Playwright with the TEST database (spec R-20).

try {
  process.loadEnvFile(".env.local");
} catch {
  // CI provides TEST_DATABASE_URL directly
}
const databaseUrl = process.env.TEST_DATABASE_URL ?? "";
const SERVICE_ID = "6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f"; // seeded by migrations/0001, 60 minutes
const CONTACT = "+420 123 456 789"; // migrations/0008; owner-settings.spec.ts puts it back after changing it

test.beforeAll(({ baseURL }) => {
  if (!baseURL || !/^http:\/\/localhost:3100\/?$/.test(baseURL)) throw new Error(`refusing to write to ${baseURL} (spec R-20)`);
  if (!new URL(databaseUrl).pathname.endsWith("_test")) throw new Error("refusing a database not ending with _test (spec R-20)");
});

let pool: pg.Pool;
const cleanUp = () => pool.query("delete from bookings where customer_name like 'E2E Formulář %' or customer_name like 'E2E Pauza %'");
test.beforeAll(async () => {
  pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  await cleanUp();
});
// Every web submission of the run comes from one address; after 10 in an hour the IP limit (R-18/AK3) would refuse
// the next one. These tests are about other rules (R-18 has its own tests in shared-protection.test.ts), so each
// starts with the limit empty. Only rows of real addresses: integration tests use keys starting with test-.
test.beforeEach(async () => {
  await pool.query("delete from booking_submissions where client_key not like 'test-%'");
});
test.afterAll(async () => {
  await cleanUp();
  await pool.end();
});

const uniqueName = () => `E2E Formulář ${randomUUID().slice(0, 8)}`;
const times = (page: Page) => page.getByRole("group", { name: "Čas" }).getByRole("radio");
const bookingForm = (page: Page) => page.getByRole("form", { name: "Objednat masáž" });

// Offered Mondays, Tuesdays, Thursdays and Fridays from the end of the offer, after the three that
// booking-privacy.spec.ts uses; other test files use the first days and change Wednesdays.
async function lateWorkdays(page: Page): Promise<string[]> {
  await page.goto("/");
  const days = await page.getByLabel("Den").locator("option").evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
  return days
    .filter((day) => [1, 2, 4, 5].includes(new Date(`${day}T12:00:00Z`).getUTCDay()))
    .reverse()
    .slice(3);
}

test("F-2/AK1 without a chosen place no times are offered; the chosen place decides the pause for travelling", async ({ page }) => {
  const rules = (await pool.query("select travel_pause_minutes, home_pause_minutes, slot_interval_minutes from booking_rules")).rows;
  expect(rules, "default rules of migrations/0004 expected").toEqual([{ travel_pause_minutes: 30, home_pause_minutes: 0, slot_interval_minutes: 30 }]);
  const [day] = await lateWorkdays(page);
  // A massage at our place 9:00-10:00 (spec F-2/AK1 example).
  await pool.query(
    `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at,
       customer_name, customer_phone, location, form_token)
     values ($1, 'Klasická masáž zad', 60, 700, ($2 || ' 09:00 Europe/Prague')::timestamptz, ($2 || ' 10:00 Europe/Prague')::timestamptz,
       $3, '777 000 222', 'studio', $4)`,
    [SERVICE_ID, day, `E2E Pauza ${randomUUID().slice(0, 8)}`, randomUUID()],
  );

  // No place in the address: a sentence instead of times, and no booking form.
  await page.goto(`/?den=${day}`);
  await expect(page.getByText("Vyberte prosím, kde masáž proběhne")).toBeVisible();
  await expect(times(page)).toHaveCount(0);
  await expect(page.getByRole("radio", { name: "U nás" })).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "U vás doma (přijedeme za vámi)" })).not.toBeChecked();

  // The client picks the place in the form (works without JavaScript: a GET form).
  await page.getByRole("radio", { name: "U vás doma (přijedeme za vámi)" }).check();
  await page.getByRole("button", { name: "Zobrazit volné časy" }).click();
  await expect(page).toHaveURL(/misto=client_home/);
  await expect(times(page).first()).toHaveAttribute("value", "10:30");

  await page.getByRole("radio", { name: "U nás" }).check();
  await page.getByRole("button", { name: "Zobrazit volné časy" }).click();
  await expect(page).toHaveURL(/misto=studio/);
  await expect(times(page).first()).toHaveAttribute("value", "10:00");
});

test("F-4/AK1 the address field is there only for a visit at the client's place", async ({ page }) => {
  const [, day] = await lateWorkdays(page);
  await page.goto(`/?misto=client_home&den=${day}`);
  await expect(bookingForm(page).getByLabel("Adresa, kam máme přijet")).toBeVisible();
  await expect(bookingForm(page).getByLabel("Poznámka (nepovinná)")).toBeVisible();

  await page.goto(`/?misto=studio&den=${day}`);
  await expect(times(page).first()).toBeVisible();
  await expect(bookingForm(page).getByLabel("Adresa, kam máme přijet")).toHaveCount(0);
  await expect(bookingForm(page).getByLabel("Poznámka (nepovinná)")).toBeVisible();
});

test("F-4/AK2 R-08/AK1 a refused booking shows the message with the contact phone and keeps every sent value", async ({ page }) => {
  const [, , day] = await lateWorkdays(page);
  await page.goto(`/?misto=client_home&den=${day}`);
  const second = times(page).nth(1);
  const time = await second.getAttribute("value");
  if (!time) throw new Error("time without value");
  await second.check();
  const sent = { name: uniqueName(), phone: "12 345", address: "Dlouhá 12, Praha", note: "Prosím zazvonit dvakrát." };
  await bookingForm(page).getByLabel("Jméno a příjmení").fill(sent.name);
  await bookingForm(page).getByLabel("Telefon").fill(sent.phone);
  await bookingForm(page).getByLabel("Adresa, kam máme přijet").fill(sent.address);
  await bookingForm(page).getByLabel("Poznámka (nepovinná)").fill(sent.note);
  await bookingForm(page).getByRole("button", { name: "Odeslat rezervaci" }).click();

  const alert = bookingForm(page).getByRole("alert");
  await expect(alert).toContainText("Telefon napište jako 9 číslic", SUBMITTED);
  await expect(alert.getByRole("link", { name: CONTACT })).toHaveAttribute("href", `tel:${CONTACT.replaceAll(" ", "")}`);
  await expect(bookingForm(page).getByLabel("Jméno a příjmení")).toHaveValue(sent.name);
  await expect(bookingForm(page).getByLabel("Telefon")).toHaveValue(sent.phone);
  await expect(bookingForm(page).getByLabel("Adresa, kam máme přijet")).toHaveValue(sent.address);
  await expect(bookingForm(page).getByLabel("Poznámka (nepovinná)")).toHaveValue(sent.note);
  await expect(page.getByRole("radio", { name: time })).toBeChecked();
  expect((await pool.query("select id from bookings where customer_name = $1", [sent.name])).rows).toEqual([]);
});

test("F-5/AK1 the robot check solves itself without a puzzle and shows that it is checking meanwhile", async ({ page }) => {
  const [, , , day] = await lateWorkdays(page);
  await page.goto(`/?misto=studio&den=${day}`);
  await times(page).first().check();
  const name = uniqueName();
  await bookingForm(page).getByLabel("Jméno a příjmení").fill(name);
  await bookingForm(page).getByLabel("Telefon").fill(String(randomInt(700_000_000, 800_000_000)));
  await bookingForm(page).getByRole("button", { name: "Odeslat rezervaci" }).click();

  // One click is all: no puzzle, no checkbox. The widget computes for at least 0.5 s (its minDuration).
  await expect(page.getByText("Ověřujeme, že formulář neposílá robot…")).toBeVisible();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);
  expect((await pool.query("select status from bookings where customer_name = $1", [name])).rows).toEqual([{ status: "pending" }]);
});

test("F-5/AK1 R-18/AK3 after a refused booking the corrected form is checked again and then saved", async ({ page }) => {
  const [, , , , , day] = await lateWorkdays(page);
  await page.goto(`/?misto=studio&den=${day}`);
  await times(page).first().check();
  const name = uniqueName();
  await bookingForm(page).getByLabel("Jméno a příjmení").fill(name);
  await bookingForm(page).getByLabel("Telefon").fill("12 345");
  await bookingForm(page).getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(bookingForm(page).getByRole("alert")).toContainText("Telefon napište jako 9 číslic", SUBMITTED);

  // The refused submission spent its solution (question 66): the widget computes a new one, the client sees it again.
  await bookingForm(page).getByLabel("Telefon").fill(String(randomInt(700_000_000, 800_000_000)));
  await bookingForm(page).getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByText("Ověřujeme, že formulář neposílá robot…")).toBeVisible();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);
  expect((await pool.query("select status from bookings where customer_name = $1", [name])).rows).toEqual([{ status: "pending" }]);
});

// Makes the audit write fail for clients named "E2E Výpadek …" only, so saving is rolled back in the middle
// (found by the planted bug "an error after saving shown as booking received", plan phase 5, step 8). The audit entry
// holds no name (M-11/AK2), so the trigger finds it on the booking saved earlier in the same transaction.
const OUTAGE_TRIGGER = `
  create or replace function e2e_audit_outage() returns trigger language plpgsql as $$
  begin
    if exists (select 1 from bookings where id::text = new.entity_id::text and customer_name like 'E2E Výpadek %') then
      raise exception 'planted outage (test)';
    end if;
    return new;
  end $$;
  drop trigger if exists e2e_audit_outage on audit_log;
  create trigger e2e_audit_outage before insert on audit_log for each row execute function e2e_audit_outage();`;
const REMOVE_OUTAGE = "drop trigger if exists e2e_audit_outage on audit_log; drop function if exists e2e_audit_outage();";

test("R-11/AK1 when saving fails, the client sees the message with the contact phone, no confirmation, and nothing is saved", async ({ page }) => {
  await pool.query(OUTAGE_TRIGGER);
  try {
    const [, , , , day] = await lateWorkdays(page);
    await page.goto(`/?misto=studio&den=${day}`);
    await times(page).first().check();
    const name = `E2E Výpadek ${randomUUID().slice(0, 8)}`;
    await bookingForm(page).getByLabel("Jméno a příjmení").fill(name);
    await bookingForm(page).getByLabel("Telefon").fill(String(randomInt(700_000_000, 800_000_000)));
    await bookingForm(page).getByRole("button", { name: "Odeslat rezervaci" }).click();

    const alert = bookingForm(page).getByRole("alert");
    await expect(alert).toContainText("Něco se pokazilo. Zkuste to prosím znovu.", SUBMITTED);
    await expect(alert.getByRole("link", { name: CONTACT })).toBeVisible();
    await expect(page.getByTestId("confirmation")).toHaveCount(0);
    expect((await pool.query("select id from bookings where customer_name = $1", [name])).rows).toEqual([]);
  } finally {
    await pool.query(REMOVE_OUTAGE);
  }
});
