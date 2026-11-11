import { execFileSync } from "node:child_process";
import { randomInt, randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import pg from "pg";

// The booking form computes ALTCHA before it sends: 0.6–3.3 s measured, longer on a busy computer (decisions.md
// 2026-11-11, spec N-6/AK1). The first check after sending waits for the final result up to 30 s; the others keep 5 s.
const SUBMITTED = { timeout: 30_000 };

// Writes data: runs only against the local app started by Playwright with the TEST database (spec R-20).
// Safety stop: refuses any other address and any database whose name does not end with _test.
const PASSWORD = "e2e owner password";

try {
  process.loadEnvFile(".env.local");
} catch {
  // CI provides TEST_DATABASE_URL directly
}
const databaseUrl = process.env.TEST_DATABASE_URL ?? "";

test.beforeAll(({ baseURL }) => {
  if (!baseURL || !/^http:\/\/localhost:3100\/?$/.test(baseURL)) throw new Error(`refusing to write to ${baseURL} (spec R-20)`);
  if (!new URL(databaseUrl).pathname.endsWith("_test")) throw new Error("refusing a database not ending with _test (spec R-20)");
});

let pool: pg.Pool;
test.beforeAll(async () => {
  pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  await pool.query("delete from login_attempts");
  // Bookings of earlier runs would occupy the times (R-01); only this file's clients ("E2E Klient …") are removed.
  await pool.query("delete from bookings where customer_name like 'E2E Klient %'");
  // Cards of the card file made by confirmations of this file (spec M-6); the app itself never deletes them.
  // Their notes first: a note keeps its card (foreign key).
  await pool.query("delete from client_notes where client_id in (select id from clients where name like 'E2E Klient %')");
  await pool.query("delete from clients where name like 'E2E Klient %' and id not in (select client_id from bookings where client_id is not null)");
  // The same code as `npm run owner:set-password`, run as an ES module in its own process
  // (Playwright's test loader cannot load that .mjs script).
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
});
// Every web submission of the run comes from one address; after 10 in an hour the IP limit (R-18/AK3) would refuse
// the next one. These tests are about other rules (R-18 has its own tests in shared-protection.test.ts), so each
// starts with the limit empty. Only rows of real addresses: integration tests use keys starting with test-.
test.beforeEach(async () => {
  await pool.query("delete from booking_submissions where client_key not like 'test-%'");
});
test.afterAll(() => pool.end());

const bookingsNamed = async (name: string) => (await pool.query("select status from bookings where customer_name = $1", [name])).rows;
const uniqueName = () => `E2E Klient ${randomUUID().slice(0, 8)}`;

// Opens the first offered day that still has a free time (weekends are closed, tomorrow closes at 18:00).
async function openDayWithFreeTime(page: Page): Promise<string> {
  await page.goto("/");
  const days = await page.getByLabel("Den").locator("option").evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
  for (const day of days.slice(0, 10)) {
    await page.goto(`/?misto=studio&den=${day}`);
    // Wait until the day's answer is shown (free times or the "no free time" sentence); count() itself does not wait.
    const firstTime = page.getByRole("group", { name: "Čas" }).getByRole("radio").first();
    await expect(firstTime.or(page.getByText("V tento den není volný termín."))).toBeVisible();
    if (await firstTime.isVisible()) return day;
  }
  throw new Error("no free time in the first 10 days");
}

// Every booking gets its own phone, written with +420 and spaces: the limit per phone (R-06) would refuse a third
// booking of one number in the test database, which keeps the bookings of earlier runs. Returns the stored form too.
function randomPhone() {
  const digits = String(randomInt(700_000_000, 800_000_000));
  const stored = `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  return { typed: `+420 ${stored}`, stored };
}

// Fills the form with the first free time of the first day that has one; returns the day, time and phone.
async function fillBooking(page: Page, name: string): Promise<{ day: string; time: string; phone: { typed: string; stored: string } }> {
  const day = await openDayWithFreeTime(page);
  const first = page.getByRole("group", { name: "Čas" }).getByRole("radio").first();
  const time = await first.getAttribute("value");
  if (!time) throw new Error("time without value");
  await first.check();
  await page.getByLabel("Jméno a příjmení").fill(name);
  const phone = randomPhone();
  await page.getByLabel("Telefon").fill(phone.typed);
  return { day, time, phone };
}

test("F-6/AK2 N-1/AK2 after sending, the client sees the summary, the pending sentence and the contact phone", async ({ page }) => {
  const name = uniqueName();
  const chosen = await fillBooking(page, name);
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();

  const confirmation = page.getByTestId("confirmation");
  await expect(confirmation.getByRole("heading", { name: "Děkujeme, rezervaci jsme přijali" })).toBeVisible(SUBMITTED);
  await expect(confirmation).toContainText("Klasická masáž zad");
  await expect(confirmation).toContainText(chosen.time);
  await expect(confirmation).toContainText(name);
  // The phone is shown as stored, "777 123 456", however the client wrote it (F-6/AK2, question 59).
  await expect(confirmation).toContainText(chosen.phone.stored);
  await expect(confirmation).not.toContainText(chosen.phone.typed);
  await expect(confirmation).toContainText("Rezervace čeká na potvrzení, ozveme se vám telefonicky.");
  await expect(confirmation.getByRole("link", { name: "+420 123 456 789" })).toBeVisible();
  expect(await bookingsNamed(name)).toEqual([{ status: "pending" }]);
});

test("M-2/AK1 M-3/AK1 Z-1/AK4 the owner logs in with a secure cookie, sees the booking and confirms it", async ({ page, context }) => {
  const name = uniqueName();
  const chosen = await fillBooking(page, name);
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);

  await page.goto("/sprava");
  await page.getByLabel("Heslo").fill("wrong password!");
  await page.getByRole("button", { name: "Přihlásit" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nesprávné heslo." })).toBeVisible();

  await page.getByLabel("Heslo").fill(PASSWORD);
  await page.getByRole("button", { name: "Přihlásit" }).click();
  // Since phase 6 the overview shows one week (M-2/AK3); the booking may fall into the next one.
  await expect(page.getByRole("button", { name: "Odhlásit" })).toBeVisible();
  await page.goto(`/sprava?pohled=tyden&den=${chosen.day}`);
  const row = page.getByTestId("booking-row").filter({ hasText: name });
  await expect(row).toContainText("čeká na potvrzení");

  const session = (await context.cookies()).find((cookie) => cookie.name === "__Host-session");
  expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });

  await row.getByRole("button", { name: `Potvrdit: ${name}` }).click();
  await expect(row).toContainText("potvrzená");
  await expect(row.getByRole("button")).toHaveCount(0);
  expect(await bookingsNamed(name)).toEqual([{ status: "confirmed" }]);

  await page.getByRole("button", { name: "Odhlásit" }).click();
  await expect(page.getByLabel("Heslo")).toBeVisible();
});

test("M-1/AK1 M-2/AK2 M-2/AK3 N-1/AK2 the pending bar confirms a booking; the week and the day show its state in colour and text", async ({ page }) => {
  const name = uniqueName();
  const chosen = await fillBooking(page, name);
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);

  await page.goto("/sprava");
  await page.getByLabel("Heslo").fill(PASSWORD);
  await page.getByRole("button", { name: "Přihlásit" }).click();
  const bar = page.getByRole("region", { name: "Čeká na potvrzení" });
  const pendingRow = bar.getByTestId("pending-row").filter({ hasText: name });
  await expect(pendingRow).toContainText(chosen.time);

  await page.goto(`/sprava?pohled=tyden&den=${chosen.day}`);
  await expect(page.getByTestId("overview-day")).toHaveCount(7);
  const weekRow = page.getByTestId("booking-row").filter({ hasText: name });
  await expect(weekRow).toContainText("čeká na potvrzení");

  await page.getByRole("navigation", { name: "Přehled" }).getByRole("link", { name: "Den", exact: true }).click();
  await expect(page.getByTestId("overview-day")).toHaveCount(1);
  await page.goto(`/sprava?pohled=den&den=${chosen.day}`);
  await expect(page.getByTestId("overview-day")).toHaveCount(1);
  await expect(weekRow).toContainText(chosen.time);
  const status = weekRow.getByTestId("booking-status");
  const colour = () => status.evaluate((element) => getComputedStyle(element).backgroundColor);
  const pendingColour = await colour();
  expect(pendingColour).not.toBe("rgba(0, 0, 0, 0)");

  // Confirmed from the bar: it leaves the bar, the day shows it confirmed in another colour and in text.
  await pendingRow.getByRole("button", { name: `Potvrdit: ${name}` }).click();
  await expect(bar.getByTestId("pending-row").filter({ hasText: name })).toHaveCount(0);
  await expect(status).toHaveText("potvrzená");
  expect(await colour()).not.toBe(pendingColour);
  expect(await bookingsNamed(name)).toEqual([{ status: "confirmed" }]);
});

test("M-6/AK1 confirming from the bar: with a card of the same phone the owner must choose; without one a new card is made in one click", async ({ page }) => {
  const clientOf = async (bookingName: string) =>
    (await pool.query("select c.id, c.name, c.phone from bookings b join clients c on c.id = b.client_id where b.customer_name = $1", [bookingName])).rows;

  // A booking whose phone an existing card already has.
  const known = uniqueName();
  const chosen = await fillBooking(page, known);
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);
  const card = (await pool.query("insert into clients (name, phone) values ($1, $2) returning id", [`${uniqueName()} karta`, chosen.phone.stored])).rows[0].id;
  // A booking nobody in the card file shares a phone or name with.
  const fresh = uniqueName();
  await fillBooking(page, fresh);
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);

  await page.goto("/sprava");
  await page.getByLabel("Heslo").fill(PASSWORD);
  await page.getByRole("button", { name: "Přihlásit" }).click();
  const bar = page.getByRole("region", { name: "Čeká na potvrzení" });

  // Nothing is chosen beforehand, so Potvrdit alone sends nothing: the browser asks for the field first.
  const knownRow = bar.getByTestId("pending-row").filter({ hasText: known });
  const choice = knownRow.getByRole("combobox", { name: `Klient: ${known}` });
  await expect(choice).toHaveValue("");
  await knownRow.getByRole("button", { name: `Potvrdit: ${known}` }).click();
  expect(await choice.evaluate((element) => (element as HTMLSelectElement).validity.valueMissing)).toBe(true);
  expect(await bookingsNamed(known)).toEqual([{ status: "pending" }]);
  await choice.selectOption(card);
  await knownRow.getByRole("button", { name: `Potvrdit: ${known}` }).click();
  await expect(bar.getByTestId("pending-row").filter({ hasText: known })).toHaveCount(0);
  expect(await bookingsNamed(known)).toEqual([{ status: "confirmed" }]);
  expect((await clientOf(known)).map((row) => row.id)).toEqual([card]);

  // Without a suggestion the new card is chosen already: one click, the card takes the booking's name and phone.
  const freshRow = bar.getByTestId("pending-row").filter({ hasText: fresh });
  await expect(freshRow.getByRole("combobox", { name: `Klient: ${fresh}` })).toHaveValue("new");
  await freshRow.getByRole("button", { name: `Potvrdit: ${fresh}` }).click();
  await expect(bar.getByTestId("pending-row").filter({ hasText: fresh })).toHaveCount(0);
  const [created] = await clientOf(fresh);
  expect(created).toMatchObject({ name: fresh });
  await page.goto(`/sprava/rezervace/${(await pool.query("select id from bookings where customer_name = $1", [fresh])).rows[0].id}`);
  await expect(page.getByTestId("booking-client")).toHaveText(`${fresh} · ${created.phone}`);
});

const cancelledByOf = async (name: string) =>
  (await pool.query("select status, cancelled_by from bookings where customer_name = $1", [name])).rows;

test("M-3/AK2 M-3/AK5 from the detail the owner cancels on the client's wish; the time is offered to clients again", async ({ page }) => {
  const name = uniqueName();
  const chosen = await fillBooking(page, name);
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);

  await page.goto("/sprava");
  await page.getByLabel("Heslo").fill(PASSWORD);
  await page.getByRole("button", { name: "Přihlásit" }).click();
  await expect(page.getByRole("button", { name: "Odhlásit" })).toBeVisible();
  await page.goto(`/sprava?pohled=den&den=${chosen.day}`);
  await page.getByTestId("booking-row").filter({ hasText: name }).getByRole("link", { name: `Detail: ${name}` }).click();

  // With cacheComponents the overview stays in the page, hidden (docs/decisions.md): text and test-id locators
  // look inside the detail only.
  const detail = page.getByTestId("booking-detail");
  await expect(page.getByRole("heading", { name: "Rezervace", exact: true })).toBeVisible();
  await expect(detail.getByText(name)).toBeVisible();
  await expect(detail.getByTestId("booking-status")).toHaveText("čeká na potvrzení");

  // Nothing is chosen beforehand: without a reason the browser does not send the form and nothing changes.
  const reasons = page.getByRole("group", { name: "Proč rušíte" });
  await expect(reasons.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Zrušit rezervaci" }).click();
  expect(await cancelledByOf(name)).toEqual([{ status: "pending", cancelled_by: null }]);

  await reasons.getByLabel("Na přání klienta").check();
  await page.getByRole("button", { name: "Zrušit rezervaci" }).click();
  await expect(detail.getByTestId("booking-status")).toHaveText("zrušená");
  await expect(detail.getByTestId("cancelled-by")).toContainText("zrušeno na přání klienta");
  await expect(page.getByText("Zrušenou rezervaci nejde potvrdit ani upravit.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Potvrdit|Zrušit rezervaci/ })).toHaveCount(0);
  expect(await cancelledByOf(name)).toEqual([{ status: "cancelled", cancelled_by: "client" }]);

  await page.goto(`/?misto=studio&den=${chosen.day}`);
  await expect(page.getByRole("group", { name: "Čas" }).getByRole("radio", { name: chosen.time })).toBeVisible();
});

test("M-3/AK8 a detail opened before the booking was confirmed elsewhere does not cancel it and shows the current state", async ({ page, context }) => {
  const name = uniqueName();
  await fillBooking(page, name);
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);

  await page.goto("/sprava");
  await page.getByLabel("Heslo").fill(PASSWORD);
  await page.getByRole("button", { name: "Přihlásit" }).click();
  await page.getByTestId("pending-row").filter({ hasText: name }).getByRole("link", { name: `Detail: ${name}` }).click();
  const status = page.getByTestId("booking-detail").getByTestId("booking-status");
  await expect(status).toHaveText("čeká na potvrzení");

  // A second tab of the same owner confirms the booking from the bar meanwhile.
  const other = await context.newPage();
  await other.goto("/sprava");
  await other.getByTestId("pending-row").filter({ hasText: name }).getByRole("button", { name: `Potvrdit: ${name}` }).click();
  await expect(other.getByTestId("pending-row").filter({ hasText: name })).toHaveCount(0);

  await page.getByRole("group", { name: "Proč rušíte" }).getByLabel("Ruším já").check();
  await page.getByRole("button", { name: "Zrušit rezervaci" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Rezervace se mezitím změnila" })).toBeVisible();
  await expect(status).toHaveText("potvrzená");
  expect(await cancelledByOf(name)).toEqual([{ status: "confirmed", cancelled_by: null }]);
});

test("M-3/AK3 R-07/AK1 an edit off the grid shows the broken rule, saves nothing, and saves after Přesto uložit", async ({ page }) => {
  const name = uniqueName();
  const chosen = await fillBooking(page, name);
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);

  await page.goto("/sprava");
  await page.getByLabel("Heslo").fill(PASSWORD);
  await page.getByRole("button", { name: "Přihlásit" }).click();
  await page.getByTestId("pending-row").filter({ hasText: name }).getByRole("link", { name: `Detail: ${name}` }).click();

  // 15 minutes later lies inside the booking's own time (M-3/AK9) but off the 30 minute grid.
  const [hours, minutes] = chosen.time.split(":").map(Number);
  const later = `${String(hours).padStart(2, "0")}:${String(minutes + 15).padStart(2, "0")}`;
  const edit = page.getByRole("form", { name: "Upravit rezervaci" });
  await expect(edit.getByLabel("Čas (po 5 minutách)")).toHaveValue(chosen.time);
  await edit.getByLabel("Čas (po 5 minutách)").fill(later);
  await edit.getByLabel("Poznámka", { exact: true }).fill("Přesunuto po telefonu");
  await edit.getByRole("button", { name: "Uložit změny" }).click();

  const warning = edit.getByRole("alert").filter({ hasText: "porušuje pravidla" });
  await expect(warning).toContainText("Čas neleží na mřížce začátků");
  // Nothing is saved yet and the form keeps what was sent.
  await expect(edit.getByLabel("Čas (po 5 minutách)")).toHaveValue(later);
  const stored = async () => (await pool.query("select to_char(starts_at at time zone 'Europe/Prague', 'HH24:MI') as time, note from bookings where customer_name = $1", [name])).rows;
  expect(await stored()).toEqual([{ time: chosen.time, note: null }]);

  await edit.getByRole("button", { name: "Přesto uložit" }).click();
  await expect(edit.getByRole("status")).toContainText("Uloženo.");
  await expect(page.getByTestId("booking-detail")).toContainText(later);
  expect(await stored()).toEqual([{ time: later, note: "Přesunuto po telefonu" }]);
});

test("M-4/AK1 R-07/AK1 the owner writes a booking on a closed day: it asks first, then saves it confirmed and opens its detail", async ({ page }) => {
  const name = uniqueName();
  // The first Saturday among the days clients can book: closed by the schedule, so nobody else books it.
  await page.goto("/");
  const days = await page.getByLabel("Den").locator("option").evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
  const saturday = days.find((day) => new Date(`${day}T12:00:00Z`).getUTCDay() === 6);
  if (!saturday) throw new Error("no Saturday among the offered days");

  await logIn(page);
  await page.getByRole("navigation", { name: "Správa" }).getByRole("link", { name: "Zapsat rezervaci" }).click();
  const form = page.getByRole("form", { name: "Zapsat rezervaci" });
  await form.getByLabel("u nás").check();
  await form.getByLabel("Den").fill(saturday);
  await form.getByLabel("Čas (po 5 minutách)").fill("10:00");
  await form.getByLabel("Jméno").fill(name);
  const phone = randomPhone();
  await form.getByLabel("Telefon").fill(phone.typed);
  await form.getByLabel("Poznámka", { exact: true }).fill("Domluveno po telefonu");
  await form.getByRole("button", { name: "Zapsat rezervaci" }).click();

  const warning = form.getByRole("alert").filter({ hasText: "porušuje pravidla" });
  await expect(warning).toContainText("V tento den podle pracovní doby nepracujete.");
  // Nothing is saved yet and the form keeps what was sent.
  await expect(form.getByLabel("Jméno")).toHaveValue(name);
  const stored = async () => (await pool.query("select status, source, customer_phone, note from bookings where customer_name = $1", [name])).rows;
  expect(await stored()).toEqual([]);

  await form.getByRole("button", { name: "Přesto uložit" }).click();
  await expect(page).toHaveURL(/\/sprava\/rezervace\/[0-9a-f-]{36}$/);
  const detail = page.getByTestId("booking-detail");
  await expect(detail).toContainText(name);
  await expect(detail).toContainText("potvrzená");
  await expect(detail).toContainText("majitelkou");
  expect(await stored()).toEqual([{ status: "confirmed", source: "owner", customer_phone: phone.stored, note: "Domluveno po telefonu" }]);
});

test("M-6/AK6 the owner's own booking with a known phone offers the card first; the detail changes the client", async ({ page }) => {
  const name = uniqueName();
  const phone = randomPhone();
  const cardName = `${uniqueName()} karta`;
  const card = (await pool.query("insert into clients (name, phone) values ($1, $2) returning id", [cardName, phone.stored])).rows[0].id;
  const stored = async () => (await pool.query("select b.id, c.name from bookings b left join clients c on c.id = b.client_id where b.customer_name = $1", [name])).rows;

  await logIn(page);
  await page.goto("/sprava/rezervace/nova");
  const form = page.getByRole("form", { name: "Zapsat rezervaci" });
  await form.getByLabel("u nás").check();
  // A far Wednesday: open by the schedule, no other test books it.
  await form.getByLabel("Den").fill("2031-03-19");
  await form.getByLabel("Čas (po 5 minutách)").fill("10:00");
  await form.getByLabel("Jméno").fill(name);
  await form.getByLabel("Telefon").fill(phone.typed);
  const choice = form.getByLabel("Klient", { exact: true });
  await expect(choice).toHaveValue("new");
  await form.getByRole("button", { name: "Zapsat rezervaci" }).click();
  // Beyond the furthest day for clients: the owner confirms that rule first (R-07/AK1).
  await form.getByRole("button", { name: "Přesto uložit" }).click();

  // The card with the same phone is offered; nothing is saved and nothing is chosen.
  await expect(form.getByRole("alert").filter({ hasText: "stejným telefonem nebo jménem" })).toBeVisible();
  await expect(choice).toHaveValue("");
  expect(await stored()).toEqual([]);
  await choice.selectOption(card);
  await form.getByRole("button", { name: "Zapsat rezervaci" }).click();
  await expect(page).toHaveURL(/\/sprava\/rezervace\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("booking-client")).toHaveText(`${cardName} · ${phone.stored}`);
  expect((await stored()).map((row) => row.name)).toEqual([cardName]);

  // The detail of the confirmed booking moves it to a new card made from its own contacts.
  const assign = page.getByRole("form", { name: "Uložit klienta" });
  await assign.getByRole("combobox", { name: `Klient: ${name}` }).selectOption("new");
  await assign.getByRole("button", { name: "Uložit klienta" }).click();
  await expect(page.getByTestId("booking-client")).toHaveText(`${name} · ${phone.stored}`);
  expect((await stored()).map((row) => row.name)).toEqual([name]);
  await pool.query("delete from bookings where customer_name = $1", [name]);
});

test("M-5/AK1 R-14/AK1 a block over a booking lists it, saves after Přesto zablokovat, keeps the booking and can be removed", async ({ page }) => {
  const name = uniqueName();
  const chosen = await fillBooking(page, name);
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);
  const [hours, minutes] = chosen.time.split(":").map(Number);
  const end = `${String(hours + 1).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  const blocksOfTheBooking = async () =>
    (await pool.query("select id from blocks where starts_at = ($1 || ' ' || $2 || ' Europe/Prague')::timestamptz", [chosen.day, chosen.time])).rows;

  try {
    await logIn(page);
    await page.getByRole("navigation", { name: "Správa" }).getByRole("link", { name: "Blokace" }).click();
    const form = page.getByRole("form", { name: "Zablokovat čas" });
    await form.getByLabel("Den", { exact: true }).fill(chosen.day);
    await form.getByLabel("Od (po 5 minutách)").fill(chosen.time);
    await form.getByLabel("Do (po 5 minutách)").fill(end);
    await form.getByRole("button", { name: "Zablokovat", exact: true }).click();

    const warning = form.getByRole("alert").filter({ hasText: "zasahuje do těchto rezervací" });
    await expect(warning).toContainText(name);
    await expect(warning).toContainText(chosen.phone.stored);
    expect(await blocksOfTheBooking()).toEqual([]);

    await form.getByRole("button", { name: "Přesto zablokovat" }).click();
    await expect(form.getByRole("status")).toContainText("Uloženo.");
    expect(await blocksOfTheBooking()).toHaveLength(1);
    expect(await bookingsNamed(name)).toEqual([{ status: "pending" }]);

    const row = page.getByTestId("block-row").filter({ hasText: `${chosen.time}–${end}` });
    await expect(row).toHaveCount(1);
    await row.getByRole("button", { name: /^Odstranit/ }).click();
    await expect(row).toHaveCount(0);
    expect(await blocksOfTheBooking()).toEqual([]);
  } finally {
    await pool.query("delete from blocks where starts_at = ($1 || ' ' || $2 || ' Europe/Prague')::timestamptz", [chosen.day, chosen.time]);
    // Its booking would take a free time of the first open day, which the later tests of this file need.
    await pool.query("delete from bookings where customer_name = $1", [name]);
  }
});

test("F-3/AK1 R-01/AK1 the client sees only free times of the chosen day; a booked time disappears", async ({ page }) => {
  const chosen = await fillBooking(page, uniqueName());
  await expect(page.getByLabel("Den")).toHaveValue(chosen.day);
  await expect(page.getByRole("radio", { name: chosen.time })).toBeVisible();
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);

  await page.goto(`/?misto=studio&den=${chosen.day}`);
  await expect(page.getByRole("group", { name: "Čas" })).toBeVisible();
  await expect(page.getByRole("radio", { name: chosen.time })).toHaveCount(0);

  // a closed day (the first Saturday among the offered days) shows no time at all
  const days = await page.getByLabel("Den").locator("option").evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
  const saturday = days.find((day) => new Date(`${day}T12:00:00Z`).getUTCDay() === 6);
  await page.goto(`/?misto=studio&den=${saturday}`);
  await expect(page.getByText("V tento den není volný termín.")).toBeVisible();
  await expect(page.getByRole("group", { name: "Čas" }).getByRole("radio")).toHaveCount(0);
});

// Foreign Origin, Origin "null" and no Origin at all (spec Z-3/AK1).
const FOREIGN_ORIGINS = ["https://evil.example", "null", undefined];

// Clicks the button with the form's POST sent under the given Origin, then restores normal requests.
async function submitWithOrigin(page: Page, button: string, origin: string | undefined) {
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.continue();
    const headers = { ...(await request.allHeaders()) };
    delete headers.origin;
    if (origin) headers.origin = origin;
    // route.fetch sends exactly these headers (the browser may not let route.continue change Origin)
    const response = await route.fetch({ headers });
    return route.fulfill({ response });
  });
  const answered = page.waitForResponse((response) => response.request().method() === "POST");
  // Since phase 6 a pending booking has its Confirm button twice, in the bar (M-1) and in the overview (M-2);
  // both send the same form, so the first one is enough.
  await page.getByRole("button", { name: button }).first().click();
  await answered;
  await page.unroute("**/*");
}

async function logIn(page: Page) {
  await page.goto("/sprava");
  await page.getByLabel("Heslo").fill(PASSWORD);
  await page.getByRole("button", { name: "Přihlásit" }).click();
  await expect(page.getByRole("button", { name: "Odhlásit" })).toBeVisible();
}

const sessionCount = async () => Number((await pool.query("select count(*) from sessions")).rows[0].count);

test("Z-3/AK1 a booking sent from another site, with Origin null or without Origin changes nothing", async ({ page }) => {
  for (const origin of FOREIGN_ORIGINS) {
    const name = uniqueName();
    await fillBooking(page, name);
    await submitWithOrigin(page, "Odeslat rezervaci", origin);

    await expect(page.getByTestId("confirmation"), String(origin)).toHaveCount(0);
    expect(await bookingsNamed(name), String(origin)).toEqual([]);
  }
});

test("Z-3/AK1 a login sent from another site, with Origin null or without Origin creates no session", async ({ page, context }) => {
  for (const origin of FOREIGN_ORIGINS) {
    const before = await sessionCount();
    await page.goto("/sprava");
    await page.getByLabel("Heslo").fill(PASSWORD);
    await submitWithOrigin(page, "Přihlásit", origin);

    expect(await sessionCount(), String(origin)).toBe(before);
    expect((await context.cookies()).some((cookie) => cookie.name === "__Host-session"), String(origin)).toBe(false);
    await page.goto("/sprava");
    await expect(page.getByLabel("Heslo"), String(origin)).toBeVisible();
  }
});

test("Z-3/AK1 a confirmation or logout sent from another site, with Origin null or without Origin changes nothing", async ({ page }) => {
  const name = uniqueName();
  await fillBooking(page, name);
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByTestId("confirmation")).toBeVisible(SUBMITTED);
  await logIn(page);

  for (const origin of FOREIGN_ORIGINS) {
    await page.goto("/sprava");
    await submitWithOrigin(page, `Potvrdit: ${name}`, origin);
    expect(await bookingsNamed(name), String(origin)).toEqual([{ status: "pending" }]);

    await page.goto("/sprava");
    const before = await sessionCount();
    await submitWithOrigin(page, "Odhlásit", origin);
    expect(await sessionCount(), String(origin)).toBe(before);
    await page.goto("/sprava");
    await expect(page.getByRole("button", { name: "Odhlásit" }), String(origin)).toBeVisible();
  }
});

// Deleting and cancelling whole days work on a day far ahead that no other test books, so cancelling the day cannot
// touch bookings of other tests. The bookings are written directly; their status is set as the test needs.
const FAR_DAY = "2031-03-12";
async function farBooking(time: string, status: "pending" | "confirmed"): Promise<{ id: string; name: string; phone: string }> {
  const name = uniqueName();
  // Stored as the app stores it: three groups of three digits (check bookings_phone_format).
  const phone = String(randomInt(700_000_000, 800_000_000)).replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
  const [hours] = time.split(":").map(Number);
  const { rows } = await pool.query(
    `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, status, form_token)
     select id, name, 60, 700, ($1 || ' ' || $2 || ' Europe/Prague')::timestamptz, ($1 || ' ' || $3 || ' Europe/Prague')::timestamptz, $4, $5, $6, gen_random_uuid()
     from services where id = '6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f' returning id`,
    [FAR_DAY, time, `${String(hours + 1).padStart(2, "0")}:00`, name, phone, status],
  );
  return { id: rows[0].id, name, phone };
}
const statesOn = async (ids: string[]) =>
  (await pool.query("select status, cancelled_by from bookings where id = any($1::uuid[]) order by starts_at", [ids])).rows;

test("M-11/AK1 from the detail the owner deletes a booking after Smazat natrvalo; it is gone and the audit keeps a record", async ({ page }) => {
  const booking = await farBooking("10:00", "confirmed");
  try {
    await logIn(page);
    await page.goto(`/sprava/rezervace/${booking.id}`);
    await expect(page.getByTestId("booking-detail").getByText(booking.name)).toBeVisible();
    const form = page.getByRole("form", { name: "Smazat rezervaci" });

    await form.getByRole("button", { name: "Smazat rezervaci" }).click();
    await expect(form.getByRole("alert")).toContainText("Rezervace zmizí natrvalo");
    expect(await statesOn([booking.id])).toEqual([{ status: "confirmed", cancelled_by: null }]);

    await form.getByRole("button", { name: "Smazat natrvalo" }).click();
    await expect(page).toHaveURL(/\/sprava$/);
    expect(await statesOn([booking.id])).toEqual([]);
    const audit = (await pool.query("select actor, after from audit_log where entity_id = $1 and action = 'booking.deleted'", [booking.id])).rows;
    expect(audit).toEqual([{ actor: "owner", after: null }]);
  } finally {
    await pool.query("delete from bookings where id = $1", [booking.id]);
  }
});

test("M-12/AK1 the owner cancels a day: the page lists the count and the bookings, cancels after Zrušit vše and lists whom to call", async ({ page }) => {
  const pending = await farBooking("09:00", "pending");
  const confirmed = await farBooking("11:00", "confirmed");
  try {
    await logIn(page);
    await page.getByRole("navigation", { name: "Správa" }).getByRole("link", { name: "Zrušit dny" }).click();
    const form = page.getByRole("form", { name: "Zrušit rezervace ve dnech" });
    await form.getByLabel("První den").fill(FAR_DAY);
    await form.getByRole("button", { name: "Ukázat rezervace" }).click();

    await expect(form.getByText("Počet rezervací: 2")).toBeVisible();
    const warning = form.getByTestId("affected");
    for (const booking of [pending, confirmed]) {
      await expect(warning).toContainText(booking.name);
      await expect(warning).toContainText(booking.phone);
    }
    expect(await statesOn([pending.id, confirmed.id])).toEqual([
      { status: "pending", cancelled_by: null },
      { status: "confirmed", cancelled_by: null },
    ]);

    await form.getByRole("button", { name: "Zrušit vše" }).click();
    const done = form.getByTestId("affected").filter({ hasText: "Ozvěte se prosím těmto klientům" });
    await expect(done).toContainText(pending.name);
    await expect(done).toContainText(confirmed.phone);
    expect(await statesOn([pending.id, confirmed.id])).toEqual([
      { status: "cancelled", cancelled_by: "owner" },
      { status: "cancelled", cancelled_by: "owner" },
    ]);
  } finally {
    await pool.query("delete from bookings where id = any($1::uuid[])", [[pending.id, confirmed.id]]);
  }
});

test("M-12/AK3 the owner deletes the cancelled bookings of a day after Smazat natrvalo; the page says why only cancelled ones and the confirmed one stays", async ({ page }) => {
  const confirmed = await farBooking("09:00", "confirmed");
  const cancelled = await farBooking("11:00", "pending");
  await pool.query("update bookings set status = 'cancelled', cancelled_by = 'client', version = version + 1 where id = $1", [cancelled.id]);
  try {
    await logIn(page);
    await page.getByRole("navigation", { name: "Správa" }).getByRole("link", { name: "Zrušit dny" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Zrušit nebo smazat rezervace" })).toBeVisible();
    const form = page.getByRole("form", { name: "Smazat zrušené rezervace natrvalo" });
    // The reason is on the page before anything is chosen, not behind an icon (Tomáš 2026-11-11).
    await expect(form).toContainText("Z bezpečnostních důvodů jde smazat jen zrušené rezervace.");
    await form.getByLabel("První den").fill(FAR_DAY);
    await form.getByRole("button", { name: "Ukázat zrušené rezervace" }).click();

    await expect(form.getByText("Počet rezervací: 1")).toBeVisible();
    const toDelete = form.getByTestId("affected").filter({ hasText: "Natrvalo smažete tyto zrušené rezervace" });
    await expect(toDelete).toContainText(cancelled.name);
    await expect(toDelete).not.toContainText(confirmed.name);
    const stays = form.getByTestId("affected").filter({ hasText: "Ve vybraných dnech je 1 rezervace, která není zrušená" });
    await expect(stays).toContainText("Z bezpečnostních důvodů ji nejdřív zrušte");
    await expect(stays).toContainText(confirmed.name);
    expect(await statesOn([confirmed.id, cancelled.id])).toHaveLength(2);

    await form.getByRole("button", { name: "Smazat natrvalo" }).click();
    await expect(form.getByTestId("affected").filter({ hasText: "Smazáno natrvalo" })).toContainText(cancelled.name);
    expect(await statesOn([confirmed.id, cancelled.id])).toEqual([{ status: "confirmed", cancelled_by: null }]);
    expect((await pool.query("select actor from audit_log where entity_id = $1 and action = 'booking.deleted'", [cancelled.id])).rows).toEqual([{ actor: "owner" }]);
  } finally {
    await pool.query("delete from bookings where id = any($1::uuid[])", [[confirmed.id, cancelled.id]]);
  }
});

test("M-9/AK1 M-11/AK1 the audit of a booking reads in Czech, newest first, and after deleting shows smazaná rezervace", async ({ page }) => {
  const booking = await farBooking("13:00", "pending");
  try {
    await logIn(page);
    await page.goto(`/sprava/rezervace/${booking.id}`);
    await page.getByRole("button", { name: `Potvrdit: ${booking.name}` }).click();
    await expect(page.getByTestId("booking-detail").getByTestId("booking-status")).toHaveText("potvrzená");
    await page.getByRole("link", { name: "Historie rezervace v auditu" }).click();

    const rows = page.getByTestId("audit-row");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("majitelka");
    await expect(rows.first()).toContainText(`Rezervace potvrzena (${booking.name})`);
    await expect(rows.first()).toContainText("stav: čeká na potvrzení → potvrzená");

    await page.goto(`/sprava/rezervace/${booking.id}`);
    const form = page.getByRole("form", { name: "Smazat rezervaci" });
    await form.getByRole("button", { name: "Smazat rezervaci" }).click();
    await form.getByRole("button", { name: "Smazat natrvalo" }).click();
    await expect(page).toHaveURL(/\/sprava$/);

    await page.goto(`/sprava/audit?rezervace=${booking.id}`);
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Rezervace smazána (smazaná rezervace)");
    await expect(rows.nth(1)).toContainText("Rezervace potvrzena (smazaná rezervace)");
    await expect(page.getByText(booking.name)).toHaveCount(0);

    // The filter by type works from the form, without JavaScript-only controls.
    await page.getByLabel("Typ záznamu").selectOption({ label: "Rezervace smazána" });
    await page.getByRole("button", { name: "Zobrazit" }).click();
    await expect(page).toHaveURL(/typ=booking\.deleted/);
    await expect(rows).toHaveCount(1);
  } finally {
    await pool.query("delete from bookings where id = $1", [booking.id]);
  }
});

test("M-5/AK1 a whole-day block reads as celý den in the list of blocks and in the day overview, not 00:00–00:00", async ({ page }) => {
  const day = "2031-03-16"; // a Sunday far ahead, no other test uses it
  const blocksOfTheDay = `delete from blocks where starts_at = ($1 || ' 00:00 Europe/Prague')::timestamptz`;
  await pool.query(blocksOfTheDay, [day]);
  try {
    await logIn(page);
    await page.goto("/sprava/blokace");
    const form = page.getByRole("form", { name: "Zablokovat čas" });
    await form.getByLabel("Den", { exact: true }).fill(day);
    await form.getByLabel("Celý den").check();
    await form.getByRole("button", { name: "Zablokovat", exact: true }).click();
    await expect(form.getByRole("status")).toContainText("Uloženo.");

    const row = page.getByTestId("block-row").filter({ hasText: "16. 3. 2031" });
    await expect(row).toContainText("neděle 16. 3. 2031, celý den");
    await expect(row).not.toContainText("00:00");

    await page.goto(`/sprava?pohled=den&den=${day}`);
    const overviewRow = page.getByTestId("overview-day").getByTestId("block-row");
    await expect(overviewRow).toHaveText("Blokováno celý den");
  } finally {
    await pool.query(blocksOfTheDay, [day]);
  }
});

test("M-6/AK3 M-6/AK4 M-6/AK5 L-3/AK2 from the list the owner opens a card, sees its history, edits the contacts, adds, edits and deletes a note and reads its audit", async ({ page }) => {
  const name = uniqueName();
  const phone = String(randomInt(700_000_000, 800_000_000)).replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
  const clientId = (await pool.query("insert into clients (name, phone) values ($1, $2) returning id", [name, phone])).rows[0].id;
  // One confirmed booking of the card on a far Wednesday no other test uses, with the audit entry of its confirmation:
  // the client's audit must show it (L-3/AK2; a planted bug leaving out the bookings went unnoticed, phase 7 step 7).
  const bookingId = (
    await pool.query(
      `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, status, form_token, client_id)
       select id, name, 60, 700, '2031-03-26 10:00 Europe/Prague', '2031-03-26 11:00 Europe/Prague', $1, $2, 'confirmed', gen_random_uuid(), $3
       from services where id = '6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f' returning id`,
      [name, phone, clientId],
    )
  ).rows[0].id;
  await pool.query("insert into audit_log (action, actor, entity_id, before, after) values ('booking.confirmed', 'owner', $1, $2, $3)", [
    bookingId,
    JSON.stringify({ status: "pending" }),
    JSON.stringify({ status: "confirmed", clientId }),
  ]);
  const notes = async () => (await pool.query("select text from client_notes where client_id = $1", [clientId])).rows.map((row) => row.text);
  try {
    await logIn(page);
    await page.goto("/sprava/klienti");
    await page.getByTestId("client-list").getByRole("link", { name }).click();
    await expect(page).toHaveURL(`/sprava/klienti/${clientId}`);
    await expect(page.getByTestId("client-heading")).toHaveText(`${name} · ${phone}`);
    await expect(page.getByTestId("client-history").getByRole("listitem")).toHaveCount(1);
    await expect(page.getByTestId("client-history")).toContainText("potvrzená");

    const contacts = page.getByRole("form", { name: "Kontakty" });
    await contacts.getByLabel("Adresa").fill("Brno, Lidická 1");
    await contacts.getByRole("button", { name: "Uložit kontakty" }).click();
    await expect(contacts.getByRole("status")).toHaveText("Uloženo.");
    expect((await pool.query("select address from clients where id = $1", [clientId])).rows).toEqual([{ address: "Brno, Lidická 1" }]);
    // A too short address saves nothing and says why.
    await contacts.getByLabel("Adresa").fill("Brno");
    await contacts.getByRole("button", { name: "Uložit kontakty" }).click();
    await expect(contacts.getByRole("alert")).toContainText("5 až 200 znaků");
    expect((await pool.query("select address from clients where id = $1", [clientId])).rows).toEqual([{ address: "Brno, Lidická 1" }]);

    const newNote = page.getByRole("form", { name: "Nová poznámka" });
    await newNote.getByLabel("Datum masáže").fill("2031-03-26");
    await newNote.getByLabel("Poznámka (nejvýš 2 000 znaků)").fill("Bolí ji záda.");
    await newNote.getByRole("button", { name: "Přidat poznámku" }).click();
    const note = page.getByRole("region", { name: "Poznámka: středa 26. 3. 2031" });
    await expect(note.getByLabel("Poznámka (nejvýš 2 000 znaků)")).toHaveValue("Bolí ji záda.");
    expect(await notes()).toEqual(["Bolí ji záda."]);

    await note.getByLabel("Poznámka (nejvýš 2 000 znaků)").fill("Bolí ji záda, pozor na levé rameno.");
    await note.getByRole("button", { name: "Uložit poznámku" }).click();
    await expect(note.getByRole("status")).toHaveText("Uloženo.");
    expect(await notes()).toEqual(["Bolí ji záda, pozor na levé rameno."]);

    await note.getByRole("button", { name: "Smazat poznámku" }).click();
    await expect(page.getByTestId("client-note")).toHaveCount(0);
    expect(await notes()).toEqual([]);

    // The audit names the note and the changed fields, never the text or the contacts (L-1).
    const entries = (await pool.query("select coalesce(before::text, '') || coalesce(after::text, '') as entry from audit_log where entity_id = $1", [clientId])).rows;
    expect(entries).toHaveLength(4);
    expect(entries.filter((row) => /záda|Lidická|Brno/.test(row.entry))).toEqual([]);

    // From the card to its audit (L-3/AK2): the filter names the client, the entries read in Czech with its name.
    await page.goto(`/sprava/klienti/${clientId}`);
    await page.getByRole("link", { name: "Historie klienta v auditu" }).click();
    await expect(page).toHaveURL(`/sprava/audit?klient=${clientId}`);
    await expect(page.getByTestId("audit-client")).toHaveText(`Klient: ${name} Všichni klienti`);
    const rows = page.getByTestId("audit-row");
    await expect(rows).toHaveCount(5);
    await expect(rows.nth(4)).toContainText(`Rezervace potvrzena (${name})`);
    await expect(rows.nth(4)).toContainText(`klient: — → ${name}`);
    await expect(rows.nth(0)).toContainText(`Poznámka smazána (${name})`);
    await expect(rows.nth(0)).toContainText("datum masáže: středa 26. 3. 2031");
    await expect(rows.nth(1)).toContainText(`Poznámka změněna (${name})`);
    await expect(rows.nth(1)).toContainText("Změněno (hodnoty se neukládají): text poznámky");
    // The date did not change: shown once, without an arrow (manual check in production, phase 7).
    await expect(rows.nth(1)).toContainText("datum masáže: středa 26. 3. 2031");
    await expect(rows.nth(1)).not.toContainText("→");
    await expect(rows.nth(3)).toContainText(`Karta klienta upravena (${name})`);
    await expect(rows.nth(3)).toContainText("Změněno (hodnoty se neukládají): adresa");
    await expect(page.getByRole("table")).not.toContainText(/záda|Lidická|noteId/);
  } finally {
    await pool.query("delete from bookings where client_id = $1", [clientId]);
    await pool.query("delete from client_notes where client_id = $1", [clientId]);
    await pool.query("delete from clients where id = $1", [clientId]);
  }
});

test("M-6/AK8 M-6/AK9 the list marks a client without bookings; the owner deletes it from its card after Smazat natrvalo and the audit shows smazaný klient", async ({ page }) => {
  const name = uniqueName();
  const phone = String(randomInt(700_000_000, 800_000_000)).replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
  const clientId = (await pool.query("insert into clients (name, phone) values ($1, $2) returning id", [name, phone])).rows[0].id;
  // A card with a booking next to it: marked differently and without the delete form.
  const bookedName = uniqueName();
  const bookedId = (await pool.query("insert into clients (name, phone) values ($1, $2) returning id", [bookedName, phone])).rows[0].id;
  const bookingId = (
    await pool.query(
      `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, status, form_token, client_id, cancelled_by)
       select id, name, 60, 700, '2031-03-27 10:00 Europe/Prague', '2031-03-27 11:00 Europe/Prague', $1, $2, 'cancelled', gen_random_uuid(), $3, 'client'
       from services where id = '6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f' returning id`,
      [bookedName, phone, bookedId],
    )
  ).rows[0].id;
  try {
    await logIn(page);
    await page.goto("/sprava/klienti");
    const list = page.getByTestId("client-list");
    await expect(list.getByRole("listitem").filter({ hasText: name })).toContainText("bez rezervací");
    await expect(list.getByRole("listitem").filter({ hasText: bookedName })).not.toContainText("bez rezervací");

    await page.goto(`/sprava/klienti/${bookedId}`);
    await expect(page.getByTestId("client-heading")).toContainText(bookedName);
    await expect(page.getByRole("button", { name: "Smazat klienta" })).toHaveCount(0);

    await pool.query("insert into client_notes (client_id, note_date, text) values ($1, '2031-03-01', 'Poznámka k smazání.')", [clientId]);
    await page.goto(`/sprava/klienti/${clientId}`);
    const form = page.getByRole("form", { name: "Smazat klienta" });
    await form.getByRole("button", { name: "Smazat klienta" }).click();
    await expect(form.getByRole("alert")).toContainText("počet: 1");
    expect((await pool.query("select 1 from clients where id = $1", [clientId])).rows).toHaveLength(1);

    await form.getByRole("button", { name: "Smazat natrvalo" }).click();
    await expect(page).toHaveURL(/\/sprava\/klienti$/);
    await expect(page.getByTestId("client-list").getByText(name)).toHaveCount(0);
    expect((await pool.query("select 1 from clients where id = $1", [clientId])).rows).toEqual([]);
    expect((await pool.query("select 1 from client_notes where client_id = $1", [clientId])).rows).toEqual([]);

    await page.goto(`/sprava/audit?typ=client.deleted`);
    await expect(page.getByTestId("audit-row").filter({ hasText: "Klient smazán (smazaný klient)" }).first()).toBeVisible();
  } finally {
    await pool.query("delete from bookings where id = $1", [bookingId]);
    await pool.query("delete from client_notes where client_id = any($1::uuid[])", [[clientId, bookedId]]);
    await pool.query("delete from clients where id = any($1::uuid[])", [[clientId, bookedId]]);
  }
});

test("M-6/AK4 M-6/AK5 a card or note changed meanwhile: the old form saves nothing and then shows the current values", async ({ page }) => {
  const name = uniqueName();
  const clientId = (await pool.query("insert into clients (name, phone, address) values ($1, '777 400 100', 'Brno, Stará 1') returning id", [name])).rows[0].id;
  await pool.query("insert into client_notes (client_id, note_date, text) values ($1, '2031-03-26', 'Původní text.')", [clientId]);
  const stored = async () =>
    (await pool.query("select c.address, n.text from clients c join client_notes n on n.client_id = c.id where c.id = $1", [clientId])).rows[0];
  try {
    await logIn(page);
    await page.goto(`/sprava/klienti/${clientId}`);
    // Meanwhile, elsewhere: the card changes (Codex review of phase 7).
    await pool.query("update clients set address = 'Brno, Jiná 2', version = version + 1 where id = $1", [clientId]);

    const contacts = page.getByRole("form", { name: "Kontakty" });
    await contacts.getByLabel("Adresa").fill("Brno, Moje 3");
    await contacts.getByRole("button", { name: "Uložit kontakty" }).click();
    await expect(contacts.getByRole("alert")).toContainText("Karta klienta se mezitím změnila");
    await expect(contacts.getByLabel("Adresa")).toHaveValue("Brno, Jiná 2");
    // Sent again as shown, it overwrites nothing of the other change.
    await contacts.getByRole("button", { name: "Uložit kontakty" }).click();
    await expect(contacts.getByRole("status")).toHaveText("Uloženo.");

    const note = page.getByRole("region", { name: "Poznámka: středa 26. 3. 2031" });
    // Saving the contacts showed the page anew; now the note changes elsewhere.
    await pool.query("update client_notes set text = 'Text odjinud.', version = version + 1 where client_id = $1", [clientId]);
    await note.getByLabel("Poznámka (nejvýš 2 000 znaků)").fill("Můj text.");
    await note.getByRole("button", { name: "Uložit poznámku" }).click();
    await expect(note.getByRole("alert")).toContainText("Poznámka se mezitím změnila");
    await expect(note.getByLabel("Poznámka (nejvýš 2 000 znaků)")).toHaveValue("Text odjinud.");
    await note.getByRole("button", { name: "Uložit poznámku" }).click();
    await expect(note.getByRole("status")).toHaveText("Uloženo.");
    expect(await stored()).toEqual({ address: "Brno, Jiná 2", text: "Text odjinud." });
  } finally {
    await pool.query("delete from client_notes where client_id = $1", [clientId]);
    await pool.query("delete from clients where id = $1", [clientId]);
  }
});

test("M-6/AK6 a client changed meanwhile: the old form of the detail assigns nothing and then shows the client now", async ({ page }) => {
  const first = uniqueName();
  const second = uniqueName();
  const cardOf = async (name: string) => (await pool.query("insert into clients (name, phone) values ($1, '777 400 200') returning id", [name])).rows[0].id;
  const [firstId, secondId] = [await cardOf(first), await cardOf(second)];
  const booking = await farBooking("15:00", "confirmed");
  await pool.query("update bookings set client_id = $1 where id = $2", [firstId, booking.id]);
  try {
    await logIn(page);
    await page.goto(`/sprava/rezervace/${booking.id}`);
    // Meanwhile, elsewhere: the booking goes to the second card (Codex review of phase 7).
    await pool.query("update bookings set client_id = $1, version = version + 1 where id = $2", [secondId, booking.id]);
    const assign = page.getByRole("form", { name: "Uložit klienta" });
    const choice = assign.getByRole("combobox", { name: `Klient: ${booking.name}` });
    await choice.selectOption("new");
    await assign.getByRole("button", { name: "Uložit klienta" }).click();
    await expect(assign.getByRole("alert")).toContainText("Rezervace se mezitím změnila");
    await expect(choice).toHaveValue(secondId);
    expect((await pool.query("select client_id from bookings where id = $1", [booking.id])).rows).toEqual([{ client_id: secondId }]);
  } finally {
    await pool.query("delete from bookings where id = $1", [booking.id]);
    await pool.query("delete from clients where id = any($1)", [[firstId, secondId]]);
  }
});

test("M-3/AK8 a booking changed meanwhile: the old edit form saves nothing and then shows the booking as it is now", async ({ page }) => {
  const booking = await farBooking("16:00", "confirmed");
  try {
    await logIn(page);
    await page.goto(`/sprava/rezervace/${booking.id}`);
    // Meanwhile, elsewhere: the note of the booking changes (question 92, Codex review of phase 7).
    await pool.query("update bookings set note = 'Poznámka odjinud.', version = version + 1 where id = $1", [booking.id]);
    const edit = page.getByRole("form", { name: "Upravit rezervaci" });
    await edit.getByLabel("Poznámka", { exact: true }).fill("Moje poznámka.");
    await edit.getByRole("button", { name: "Uložit změny" }).click();
    await expect(edit.getByRole("alert")).toContainText("Rezervace se mezitím změnila");
    await expect(edit.getByLabel("Poznámka", { exact: true })).toHaveValue("Poznámka odjinud.");
    expect((await pool.query("select note from bookings where id = $1", [booking.id])).rows).toEqual([{ note: "Poznámka odjinud." }]);
  } finally {
    await pool.query("delete from bookings where id = $1", [booking.id]);
  }
});
