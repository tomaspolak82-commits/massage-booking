import { execFileSync } from "node:child_process";
import { randomInt, randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import pg from "pg";

// The booking form computes ALTCHA before it sends: 0.6–3.3 s measured, longer on a busy computer (decisions.md
// 2026-11-11, spec N-6/AK1). The first check after sending waits for the final result up to 30 s; the others keep 5 s.
const SUBMITTED = { timeout: 30_000 };

// The owner's pages for services and settings (spec M-7, M-8, R-15). Writes data: runs only against the local app
// started by Playwright with the TEST database (spec R-20). Services made here are named "E2E Služba …";
// schedule, rules and contact are put back to the defaults after every test.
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
async function restoreDefaults() {
  // Bookings of booking-flow.spec.ts ("E2E Klient …") go too: after the cutoff hour they fall on the Wednesday whose
  // offer the schedule tests read (found 2026-11-09, Monday evening).
  await pool.query(
    "delete from bookings where service_id in (select id from services where name like 'E2E Služba%') or customer_name like 'E2E Nastavení%' or customer_name like 'E2E Klient %'",
  );
  // Since phase 6 a schedule leaving a booking outside the hours asks first (M-10/AK1). The schedule tests here are
  // about saving without bookings, so bookings that have not ended, left by integration tests of the same test
  // database, go as well.
  await pool.query("delete from bookings where ends_at > now()");
  await pool.query("delete from services where name like 'E2E Služba%'");
  await pool.query(`update weekly_schedule set closed = weekday > 5, opens_at = case when weekday <= 5 then time '09:00' end,
    closes_at = case when weekday <= 5 then time '17:00' end`);
  await pool.query(`update booking_rules set travel_pause_minutes = 30, home_pause_minutes = 0, slot_interval_minutes = 30,
    cutoff_hour = 18, max_days_ahead = 90, max_bookings_per_phone = 2`);
  await pool.query("update contact set phone = '+420 123 456 789'");
}
test.beforeAll(async () => {
  pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  await pool.query("delete from login_attempts");
  await restoreDefaults();
  // Same as in booking-flow.spec.ts: the owner password is set by the real script in its own process.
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
test.afterEach(() => restoreDefaults());
// Every web submission of the run comes from one address; after 10 in an hour the IP limit (R-18/AK3) would refuse
// the next one. These tests are about other rules (R-18 has its own tests in shared-protection.test.ts), so each
// starts with the limit empty. Only rows of real addresses: integration tests use keys starting with test-.
test.beforeEach(async () => {
  await pool.query("delete from booking_submissions where client_key not like 'test-%'");
});
test.afterAll(() => pool.end());

async function logIn(page: Page, path: string) {
  await page.goto("/sprava");
  await page.getByLabel("Heslo").fill(PASSWORD);
  await page.getByRole("button", { name: "Přihlásit" }).click();
  await expect(page.getByRole("button", { name: "Odhlásit" })).toBeVisible();
  await page.goto(path);
}
const servicesNamed = async (name: string) => (await pool.query("select name, price_czk, active from services where name = $1", [name])).rows;
const offeredServices = async (page: Page) => {
  await page.goto("/");
  return page.getByLabel("Služba", { exact: true }).locator("option").allTextContents();
};

// The first offered Wednesday from the day after tomorrow (tomorrow may already be past the cutoff).
async function offeredWednesday(page: Page): Promise<string> {
  await page.goto("/");
  const days = await page.getByLabel("Den").locator("option").evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
  const wednesday = days.slice(1).find((day) => new Date(`${day}T12:00:00Z`).getUTCDay() === 3);
  if (!wednesday) throw new Error("no Wednesday offered");
  return wednesday;
}

test("M-7/AK1 M-7/AK2 M-7/AK4 R-15/AK1 the owner adds, edits, switches off and on and deletes a service; the client page follows", async ({ page }) => {
  const name = `E2E Služba ${randomUUID().slice(0, 8)}`;
  await logIn(page, "/sprava/sluzby");

  const newForm = page.getByRole("region", { name: "Nová služba" });
  await newForm.getByLabel("Název").fill(name);
  await newForm.getByLabel("Popis").fill("Služba z testu v prohlížeči.");
  await newForm.getByLabel("Délka v minutách").fill("45");
  await newForm.getByLabel("Cena v Kč").fill("650");
  await newForm.getByRole("button", { name: "Přidat službu" }).click();
  const card = page.getByRole("region", { name });
  await expect(card).toContainText("Nabízí se klientům");
  expect(await offeredServices(page)).toContain(name);

  // An edit outside the range is refused with a message; a valid one shows on the client page.
  await page.goto("/sprava/sluzby");
  await card.getByLabel("Délka v minutách").fill("17");
  await card.getByRole("button", { name: "Uložit změny" }).click();
  await expect(card.getByRole("alert")).toContainText("mimo povolený rozsah");
  await card.getByLabel("Délka v minutách").fill("45");
  await card.getByLabel("Cena v Kč").fill("700");
  await card.getByRole("button", { name: "Uložit změny" }).click();
  await expect(card.getByRole("status")).toContainText("Uloženo.");
  expect(await servicesNamed(name)).toEqual([{ name, price_czk: 700, active: true }]);
  await page.goto("/");
  await expect(page.getByTestId("service").filter({ hasText: name })).toContainText("700 Kč");

  await page.goto("/sprava/sluzby");
  await card.getByRole("button", { name: `Vypnout: ${name}` }).click();
  await expect(card).toContainText("Vypnutá, klientům se nenabízí");
  expect(await offeredServices(page)).not.toContain(name);

  await page.goto("/sprava/sluzby");
  await card.getByRole("button", { name: `Znovu zapnout: ${name}` }).click();
  await expect(card).toContainText("Nabízí se klientům");
  expect(await offeredServices(page)).toContain(name);

  await page.goto("/sprava/sluzby");
  await card.getByRole("button", { name: `Smazat: ${name}` }).click();
  await expect(card).toHaveCount(0);
  expect(await servicesNamed(name)).toEqual([]);
});

test("R-15/AK2 deleting a service somebody booked shows that it can only be switched off", async ({ page }) => {
  const name = `E2E Služba ${randomUUID().slice(0, 8)}`;
  const { rows } = await pool.query(
    "insert into services (name, description, duration_minutes, price_czk) values ($1, 'Rezervovaná služba.', 60, 500) returning id",
    [name],
  );
  await pool.query(
    `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at,
       customer_name, customer_phone, status, cancelled_by, form_token)
     values ($1, $2, 60, 500, '2031-04-07 09:00+02', '2031-04-07 10:00+02', 'E2E Nastavení rezervace', '777 000 111', 'cancelled', 'owner', gen_random_uuid())`,
    [rows[0].id, name],
  );
  await logIn(page, "/sprava/sluzby");
  const card = page.getByRole("region", { name });
  await card.getByRole("button", { name: `Smazat: ${name}` }).click();
  await expect(card.getByRole("alert")).toContainText("Službu už někdo rezervoval, můžete ji jen vypnout.");
  expect(await servicesNamed(name)).toHaveLength(1);
});

test("M-8/AK5 the cutoff hour is explained on an example that follows the chosen hour", async ({ page }) => {
  await logIn(page, "/sprava/nastaveni");
  const rules = page.getByRole("form", { name: "Pravidla rezervací" });
  await expect(rules).toContainText("Rezervaci na středu lze poslat nejpozději v úterý do 18:00.");
  await rules.getByLabel("Uzávěrka").selectOption("0");
  await expect(rules).toContainText("Rezervaci na středu lze poslat nejpozději v pondělí do 24:00.");
  await rules.getByLabel("Uzávěrka").selectOption("12");
  await expect(rules).toContainText("Rezervaci na středu lze poslat nejpozději v úterý do 12:00.");
  await rules.getByRole("button", { name: "Uložit" }).click();
  await expect(rules.getByRole("status")).toContainText("Uloženo.");
  expect((await pool.query("select cutoff_hour from booking_rules")).rows).toEqual([{ cutoff_hour: 12 }]);
});

test("M-8/AK1 M-8/AK2 changed working hours show in the client's offer; a closed day offers nothing; a wrong order is refused", async ({ page }) => {
  const wednesday = await offeredWednesday(page);
  await logIn(page, "/sprava/nastaveni");
  const schedule = page.getByRole("form", { name: "Pracovní doba" });
  const day = schedule.getByRole("group", { name: "Středa" });

  await day.getByLabel("Od").fill("18:00");
  await day.getByLabel("Do").fill("10:00");
  await schedule.getByRole("button", { name: "Uložit" }).click();
  await expect(schedule.getByRole("alert")).toContainText("Opravte prosím dny označené níže.");
  await expect(day).toContainText("Středa: pracovní doba musí začínat dřív, než končí.");

  await day.getByLabel("Od").fill("10:00");
  await day.getByLabel("Do").fill("18:00");
  await schedule.getByRole("button", { name: "Uložit" }).click();
  await expect(schedule.getByRole("status")).toContainText("Uloženo.");
  await page.goto(`/?misto=studio&den=${wednesday}`);
  const times = page.getByRole("group", { name: "Čas" }).getByRole("radio");
  await expect(times.first()).toHaveAttribute("value", "10:00");
  await expect(times.last()).toHaveAttribute("value", "17:00");

  await page.goto("/sprava/nastaveni");
  await page.getByRole("form", { name: "Pracovní doba" }).getByRole("group", { name: "Středa" }).getByLabel("Zavřeno").check();
  await page.getByRole("form", { name: "Pracovní doba" }).getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByRole("form", { name: "Pracovní doba" }).getByRole("status")).toContainText("Uloženo.");
  await page.goto(`/?misto=studio&den=${wednesday}`);
  await expect(page.getByText("V tento den není volný termín.")).toBeVisible();
  await expect(page.getByRole("group", { name: "Čas" }).getByRole("radio")).toHaveCount(0);
});

test("M-10/AK1 a schedule leaving a booking outside the hours lists it, saves after Přesto uložit and keeps the booking", async ({ page }) => {
  const wednesday = await offeredWednesday(page);
  const name = `E2E Nastavení ${randomUUID().slice(0, 8)}`;
  await pool.query(
    `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, form_token)
     select id, name, 60, 700, ($1 || ' 09:00 Europe/Prague')::timestamptz, ($1 || ' 10:00 Europe/Prague')::timestamptz, $2, '777 000 321', gen_random_uuid()
     from services where id = '6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f'`,
    [wednesday, name],
  );
  await logIn(page, "/sprava/nastaveni");
  const schedule = page.getByRole("form", { name: "Pracovní doba" });
  await schedule.getByRole("group", { name: "Středa" }).getByLabel("Od").fill("10:00");
  await schedule.getByRole("button", { name: "Uložit", exact: true }).click();

  const warning = schedule.getByRole("alert").filter({ hasText: "mimo pracovní dobu" });
  await expect(warning).toContainText(name);
  await expect(warning).toContainText("777 000 321");
  await expect(schedule.getByRole("group", { name: "Středa" }).getByLabel("Od")).toHaveValue("10:00");
  expect((await scheduleRows())[2]).toMatchObject({ opens: "09:00" });

  await schedule.getByRole("button", { name: "Přesto uložit" }).click();
  await expect(schedule.getByRole("status")).toContainText("Uloženo.");
  expect((await scheduleRows())[2]).toMatchObject({ opens: "10:00" });
  expect((await pool.query("select status from bookings where customer_name = $1", [name])).rows).toEqual([{ status: "pending" }]);
});

const scheduleRows = async () =>
  (await pool.query("select weekday, closed, to_char(opens_at, 'HH24:MI') as opens, to_char(closes_at, 'HH24:MI') as closes from weekly_schedule order by weekday")).rows;

test("M-8/AK7 a refused schedule keeps what was sent, also an unchecked Zavřeno, and says what is wrong at each day", async ({ page }) => {
  await logIn(page, "/sprava/nastaveni");
  const before = await scheduleRows();
  const schedule = page.getByRole("form", { name: "Pracovní doba" });
  const wednesday = schedule.getByRole("group", { name: "Středa" });
  const thursday = schedule.getByRole("group", { name: "Čtvrtek" });
  const saturday = schedule.getByRole("group", { name: "Sobota" });

  // Tomáš's case from step 11: a closed day opened with only one time, next to valid changes.
  await wednesday.getByLabel("Od").fill("10:00");
  await thursday.getByLabel("Od").fill("18:00");
  await thursday.getByLabel("Do").fill("10:00");
  await saturday.getByLabel("Zavřeno").uncheck();
  await saturday.getByLabel("Do").fill("14:00");
  await schedule.getByRole("button", { name: "Uložit" }).click();

  await expect(schedule.getByRole("alert")).toContainText("Pracovní doba se neuložila. Opravte prosím dny označené níže.");
  await expect(saturday).toContainText("Sobota: vyplňte čas od a do, nebo zaškrtněte Zavřeno.");
  await expect(thursday).toContainText("Čtvrtek: pracovní doba musí začínat dřív, než končí.");
  await expect(schedule.getByTestId("day-error")).toHaveCount(2);
  await expect(saturday.getByLabel("Zavřeno")).not.toBeChecked();
  await expect(saturday.getByLabel("Od")).toHaveValue("");
  await expect(saturday.getByLabel("Do")).toHaveValue("14:00");
  await expect(saturday.getByLabel("Do")).toHaveAttribute("aria-invalid", "true");
  await expect(thursday.getByLabel("Od")).toHaveValue("18:00");
  await expect(wednesday.getByLabel("Od")).toHaveValue("10:00");
  await expect(wednesday.getByLabel("Od")).not.toHaveAttribute("aria-invalid");
  expect(await scheduleRows()).toEqual(before);

  // Fixing the two days saves everything that was sent.
  await saturday.getByLabel("Od").fill("09:00");
  await thursday.getByLabel("Do").fill("19:00");
  await schedule.getByRole("button", { name: "Uložit" }).click();
  await expect(schedule.getByRole("status")).toContainText("Uloženo.");
  await expect(schedule.getByTestId("day-error")).toHaveCount(0);
  expect((await scheduleRows()).slice(2, 6)).toEqual([
    { weekday: 3, closed: false, opens: "10:00", closes: "17:00" },
    { weekday: 4, closed: false, opens: "18:00", closes: "19:00" },
    { weekday: 5, closed: false, opens: "09:00", closes: "17:00" },
    { weekday: 6, closed: false, opens: "09:00", closes: "14:00" },
  ]);
});

test("M-8/AK6 a closed day keeps its working hours; unchecking Zavřeno brings them back and the offer follows", async ({ page }) => {
  const wednesday = await offeredWednesday(page);
  await logIn(page, "/sprava/nastaveni");
  const schedule = page.getByRole("form", { name: "Pracovní doba" });
  await schedule.getByRole("group", { name: "Středa" }).getByLabel("Od").fill("10:00");
  await schedule.getByRole("group", { name: "Středa" }).getByLabel("Zavřeno").check();
  await schedule.getByRole("button", { name: "Uložit" }).click();
  await expect(schedule.getByRole("status")).toContainText("Uloženo.");
  await page.goto(`/?misto=studio&den=${wednesday}`);
  await expect(page.getByRole("group", { name: "Čas" }).getByRole("radio")).toHaveCount(0);

  await page.goto("/sprava/nastaveni");
  const day = page.getByRole("form", { name: "Pracovní doba" }).getByRole("group", { name: "Středa" });
  await expect(day.getByLabel("Zavřeno")).toBeChecked();
  await expect(day.getByLabel("Od")).toHaveValue("10:00");
  await expect(day.getByLabel("Do")).toHaveValue("17:00");
  await day.getByLabel("Zavřeno").uncheck();
  await page.getByRole("form", { name: "Pracovní doba" }).getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByRole("form", { name: "Pracovní doba" }).getByRole("status")).toContainText("Uloženo.");
  await page.goto(`/?misto=studio&den=${wednesday}`);
  await expect(page.getByRole("group", { name: "Čas" }).getByRole("radio").first()).toHaveAttribute("value", "10:00");
});

test("M-8/AK7 refused rules keep what was sent, also the chosen interval and cutoff", async ({ page }) => {
  await logIn(page, "/sprava/nastaveni");
  const rules = page.getByRole("form", { name: "Pravidla rezervací" });
  await rules.getByLabel("Pauza na přesun").fill("61");
  await rules.getByLabel("Masáž může začínat každých").selectOption("15");
  await rules.getByLabel("Uzávěrka").selectOption("12");
  await rules.getByLabel("Nejdál dopředu").fill("100");
  await rules.getByRole("button", { name: "Uložit" }).click();
  await expect(rules.getByRole("alert")).toContainText("mimo povolený rozsah");
  await expect(rules.getByLabel("Pauza na přesun")).toHaveValue("61");
  await expect(rules.getByLabel("Masáž může začínat každých")).toHaveValue("15");
  await expect(rules.getByLabel("Uzávěrka")).toHaveValue("12");
  await expect(rules.getByLabel("Nejdál dopředu")).toHaveValue("100");
  expect((await pool.query("select travel_pause_minutes, slot_interval_minutes, cutoff_hour, max_days_ahead from booking_rules")).rows).toEqual([
    { travel_pause_minutes: 30, slot_interval_minutes: 30, cutoff_hour: 18, max_days_ahead: 90 },
  ]);
});

test("M-7/AK5 a refused service edit keeps what was sent, not the saved values", async ({ page }) => {
  const name = `E2E Služba ${randomUUID().slice(0, 8)}`;
  await pool.query("insert into services (name, description, duration_minutes, price_czk) values ($1, 'Popis z testu.', 60, 500)", [name]);
  await logIn(page, "/sprava/sluzby");
  const card = page.getByRole("region", { name });
  await card.getByLabel("Popis").fill("Nový popis.");
  await card.getByLabel("Délka v minutách").fill("17");
  await card.getByLabel("Cena v Kč").fill("999");
  await card.getByRole("button", { name: "Uložit změny" }).click();
  await expect(card.getByRole("alert")).toContainText("mimo povolený rozsah");
  await expect(card.getByLabel("Popis")).toHaveValue("Nový popis.");
  await expect(card.getByLabel("Délka v minutách")).toHaveValue("17");
  await expect(card.getByLabel("Cena v Kč")).toHaveValue("999");
  expect(await servicesNamed(name)).toEqual([{ name, price_czk: 500, active: true }]);
});

test("M-8/AK4 a changed contact phone shows on the booking confirmation", async ({ page }) => {
  await logIn(page, "/sprava/nastaveni");
  const contact = page.getByRole("form", { name: "Kontakt pro klienty" });
  await contact.getByLabel("Telefon pro zrušení nebo změnu termínu").fill("12345");
  await contact.getByRole("button", { name: "Uložit" }).click();
  await expect(contact.getByRole("alert")).toContainText("mimo povolený rozsah");
  await expect(contact.getByLabel("Telefon pro zrušení nebo změnu termínu"), "M-8/AK7 keeps what was sent").toHaveValue("12345");
  await contact.getByLabel("Telefon pro zrušení nebo změnu termínu").fill("777 888 999");
  await contact.getByRole("button", { name: "Uložit" }).click();
  await expect(contact.getByRole("status")).toContainText("Uloženo.");

  const wednesday = await offeredWednesday(page);
  await page.goto(`/?misto=studio&den=${wednesday}`);
  await page.getByRole("group", { name: "Čas" }).getByRole("radio").last().check();
  await page.getByLabel("Jméno a příjmení").fill(`E2E Nastavení ${randomUUID().slice(0, 8)}`);
  // Own phone per run: the limit per phone (R-06) counts the bookings of earlier runs in the test database.
  await page.getByLabel("Telefon").fill(String(randomInt(700_000_000, 800_000_000)));
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByTestId("confirmation").getByRole("link", { name: "777 888 999" })).toBeVisible(SUBMITTED);
});

test("M-7/AK3 without a login the services and settings pages show only the login form", async ({ page }) => {
  for (const path of ["/sprava/sluzby", "/sprava/nastaveni"]) {
    await page.goto(path);
    await expect(page.getByLabel("Heslo"), path).toBeVisible();
    await expect(page.getByRole("button", { name: /Přidat službu|Uložit/ }), path).toHaveCount(0);
  }
});

test("M-7/AK3 Z-2 a wrong schedule sent after the login expired says only that the login expired, nothing about the days", async ({ page, context }) => {
  await logIn(page, "/sprava/nastaveni");
  const schedule = page.getByRole("form", { name: "Pracovní doba" });
  await schedule.getByRole("group", { name: "Středa" }).getByLabel("Do").fill("");
  await context.clearCookies();
  await schedule.getByRole("button", { name: "Uložit" }).click();
  await expect(schedule.getByRole("alert")).toContainText("Přihlášení vypršelo.");
  await expect(schedule.getByTestId("day-error")).toHaveCount(0);
});

// Foreign Origin, Origin "null" and no Origin at all (spec Z-3/AK1, M-7/AK3); same technique as booking-flow.spec.ts.
const FOREIGN_ORIGINS = ["https://evil.example", "null", undefined];
async function submitWithOrigin(page: Page, click: () => Promise<void>, origin: string | undefined) {
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.continue();
    const headers = { ...(await request.allHeaders()) };
    delete headers.origin;
    if (origin) headers.origin = origin;
    const response = await route.fetch({ headers });
    return route.fulfill({ response });
  });
  const answered = page.waitForResponse((response) => response.request().method() === "POST");
  await click();
  await answered;
  await page.unroute("**/*");
}

test("M-7/AK3 Z-3/AK1 service and settings forms sent from another site, with Origin null or without Origin change nothing", async ({ page }) => {
  await logIn(page, "/sprava/sluzby");
  for (const origin of FOREIGN_ORIGINS) {
    const name = `E2E Služba ${randomUUID().slice(0, 8)}`;
    await page.goto("/sprava/sluzby");
    const newForm = page.getByRole("region", { name: "Nová služba" });
    await newForm.getByLabel("Název").fill(name);
    await newForm.getByLabel("Popis").fill("Podvržený požadavek.");
    await newForm.getByLabel("Délka v minutách").fill("30");
    await newForm.getByLabel("Cena v Kč").fill("100");
    await submitWithOrigin(page, () => newForm.getByRole("button", { name: "Přidat službu" }).click(), origin);
    expect(await servicesNamed(name), String(origin)).toEqual([]);

    await page.goto("/sprava/nastaveni");
    const contact = page.getByRole("form", { name: "Kontakt pro klienty" });
    await contact.getByLabel("Telefon pro zrušení nebo změnu termínu").fill("777 888 999");
    await submitWithOrigin(page, () => contact.getByRole("button", { name: "Uložit" }).click(), origin);
    expect((await pool.query("select phone from contact")).rows, String(origin)).toEqual([{ phone: "+420 123 456 789" }]);
  }
});
