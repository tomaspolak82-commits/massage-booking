import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import pg from "pg";

// The booking form computes ALTCHA before it sends: 0.6–3.3 s measured, longer on a busy computer (decisions.md
// 2026-11-11, spec N-6/AK1). The first check after sending waits for the final result up to 30 s; the others keep 5 s.
const SUBMITTED = { timeout: 30_000 };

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
  // The limit of 10 bookings per address in an hour (R-18/AK3) would refuse the keyboard booking after other files.
  await pool.query("delete from booking_submissions where client_key not like 'test-%'");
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
  await pool.query("delete from bookings where id = $1 or customer_name like 'E2E Přístupnost %'", [bookingId]);
  await pool.query("delete from client_notes where client_id = $1", [clientId]);
  // Also the cards made by confirming on a phone (test N-1/AK2 below).
  await pool.query("delete from clients where id = $1 or name like 'E2E Přístupnost Mobil %'", [clientId]);
  await pool.end();
});

// The violations as readable lines (rule, impact, element), so a failing test says what to fix.
async function violations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return result.violations.flatMap((v) => v.nodes.map((node) => `${v.id} (${v.impact}): ${node.target.join(" ")} – ${v.help}`));
}

// Opens a page and waits until its content has streamed in: axe must check the content, not "Načítám…".
// Up to 10 s: the first page after the start took over 5 s once in four runs (2026-12-21). Longer is a failure.
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByText("Načítám…"), `${path} still shows "Načítám…" after 10 s`).toHaveCount(0, { timeout: 10_000 });
}

async function logIn(page: Page) {
  await page.goto("/sprava");
  await page.getByLabel("Heslo").fill(PASSWORD);
  await page.getByRole("button", { name: "Přihlásit" }).click();
  await expect(page.getByRole("button", { name: "Odhlásit" })).toBeVisible();
}

// Opens the first offered day that still has a free time, so the booking form with its times is on the page.
async function openDayWithFreeTime(page: Page): Promise<string> {
  await page.goto("/");
  const days = await page.getByLabel("Den").locator("option").evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
  for (const day of days.slice(0, 10)) {
    await page.goto(`/?misto=studio&den=${day}`);
    const firstTime = page.getByRole("group", { name: "Čas" }).getByRole("radio").first();
    await expect(firstTime.or(page.getByText("V tento den není volný termín."))).toBeVisible();
    if (await firstTime.isVisible()) return day;
  }
  throw new Error("no free time in the first 10 days");
}

// N-1/AK1: the page itself never scrolls sideways; a wide table scrolls only inside its own box.
const scrollsSideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

// axe violations and a page that scrolls sideways (N-1/AK1), as readable lines.
async function problems(page: Page, where: string): Promise<string[]> {
  const found = (await violations(page)).map((line) => `${where} ${line}`);
  if (await scrollsSideways(page)) found.push(`${where} scrolls sideways`);
  return found;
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

    test(`N-1/AK1 N-2/AK1 the client pages and the login: no axe violation, no sideways scrolling at ${width} px`, async ({ page }) => {
      const found: string[] = [];
      for (const path of CLIENT_PAGES) {
        await open(page, path);
        found.push(...(await problems(page, path)));
      }
      const day = await openDayWithFreeTime(page);
      found.push(...(await problems(page, "booking form at our place")));
      await open(page, `/?misto=client_home&den=${day}`);
      await expect(page.getByLabel("Adresa")).toBeVisible();
      found.push(...(await problems(page, "booking form at the client's place")));
      expect(found).toEqual([]);
    });

    test(`N-1/AK1 N-2/AK1 a refused login: no axe violation, no sideways scrolling at ${width} px`, async ({ page }) => {
      await page.goto("/sprava");
      await page.getByLabel("Heslo").fill("wrong password");
      await page.getByRole("button", { name: "Přihlásit" }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      expect(await problems(page, "refused login")).toEqual([]);
      await pool.query("delete from login_attempts");
    });

    test(`N-1/AK1 N-2/AK1 the owner's pages: no axe violation, no sideways scrolling at ${width} px`, async ({ page }) => {
      test.setTimeout(120_000);
      await logIn(page);
      const found: string[] = [];
      for (const path of OWNER_PAGES()) {
        await open(page, path);
        found.push(...(await problems(page, path)));
      }
      expect(found).toEqual([]);
    });
  });
}

// Presses Tab until the element has the focus; fails when it is not reachable by keyboard within 40 steps.
async function tabTo(page: Page, target: Locator) {
  for (let step = 0; step < 40; step++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`not reachable by Tab: ${target}`);
}

test("N-1/AK2 N-2/AK3 the client books only with the keyboard, on a phone width", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const day = await openDayWithFreeTime(page);
  // Start without a place, as the client does; everything from here is keys only.
  await open(page, `/?den=${day}`);
  await tabTo(page, page.getByRole("radio", { name: "U nás" }));
  await page.keyboard.press("Space");
  await tabTo(page, page.getByRole("button", { name: "Zobrazit volné časy" }));
  await page.keyboard.press("Enter");
  const firstTime = page.getByRole("group", { name: "Čas" }).getByRole("radio").first();
  await expect(firstTime).toBeVisible();
  const time = await firstTime.getAttribute("value");
  await tabTo(page, firstTime);
  await page.keyboard.press("Space");
  await expect(firstTime).toBeChecked();
  const name = `E2E Přístupnost Klávesnice ${randomInt(100_000)}`;
  await tabTo(page, page.getByRole("textbox", { name: "Jméno a příjmení" }));
  await page.keyboard.type(name);
  await tabTo(page, page.getByRole("textbox", { name: "Telefon" }));
  await page.keyboard.type(String(randomInt(700_000_000, 800_000_000)));
  await tabTo(page, page.getByRole("button", { name: "Odeslat rezervaci" }));
  await page.keyboard.press("Enter");
  const confirmation = page.getByTestId("confirmation");
  await expect(confirmation.getByRole("heading", { name: "Děkujeme, rezervaci jsme přijali" })).toBeVisible(SUBMITTED);
  await expect(confirmation).toContainText(name);
  await expect(confirmation).toContainText(time ?? "no time");
  expect((await pool.query("select status from bookings where customer_name = $1", [name])).rows).toEqual([{ status: "pending" }]);
});

// Tabs through the whole page and returns every focused element whose focus outline is missing or thinner than 2 px.
async function withoutVisibleFocus(page: Page): Promise<string[]> {
  const missing: string[] = [];
  const seen = new Set<string>();
  for (let step = 0; step < 80; step++) {
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      if (!element || element === document.body) return undefined;
      const style = getComputedStyle(element);
      const text = (element.getAttribute("aria-label") ?? element.textContent ?? element.getAttribute("name") ?? "").trim().slice(0, 40);
      const label = `${element.tagName.toLowerCase()} "${text}"`;
      return { label, key: `${label}#${[...document.querySelectorAll("*")].indexOf(element)}`, style: style.outlineStyle, width: parseFloat(style.outlineWidth), colour: style.outlineColor };
    });
    if (!focused) continue;
    if (seen.has(focused.key)) break; // back at the start: every element had its turn
    seen.add(focused.key);
    // A transparent outline is as good as none (rgba with alpha 0 or the keyword).
    const invisible = focused.colour === "transparent" || /rgba\(.*,\s*0\)$/.test(focused.colour);
    if (focused.style === "none" || focused.width < 2 || invisible) missing.push(`${focused.label}: outline ${focused.style} ${focused.width}px ${focused.colour}`);
  }
  expect(seen.size).toBeGreaterThan(3);
  return missing;
}

test("N-2/AK3 every control of the booking form and of every owner's page shows a visible focus outline", async ({ page }) => {
  test.setTimeout(180_000);
  await openDayWithFreeTime(page);
  const found = await withoutVisibleFocus(page);
  await logIn(page);
  for (const path of OWNER_PAGES()) {
    await open(page, path);
    found.push(...(await withoutVisibleFocus(page)).map((line) => `${path} ${line}`));
  }
  expect(found).toEqual([]);
});

// N-1/AK1: every control on every page is a touch target of at least 24 × 24 px (WCAG 2.2, 2.5.8), on a phone.
// Links inside running text are exempt in WCAG and are not counted (found by the Codex review 2026-11-11).
test("N-1/AK1 on a phone width every control of the client's and the owner's pages is at least 24 × 24 px", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 360, height: 800 });
  const day = await openDayWithFreeTime(page);
  const small: string[] = [];
  const measure = async (path: string) => {
    await open(page, path);
    const sizes = await page
      .locator("button, select, textarea, input:not([type=hidden]), nav a, li > a, td > a")
      .evaluateAll((elements) =>
        elements
          .filter((element) => (element as HTMLElement).offsetParent !== null)
          .map((element) => {
            const box = element.getBoundingClientRect();
            return { what: `${element.tagName.toLowerCase()} "${(element.textContent || element.getAttribute("name") || "").trim().slice(0, 30)}"`, width: box.width, height: box.height };
          }),
      );
    small.push(...sizes.filter((size) => size.width < 24 || size.height < 24).map((size) => `${path} ${size.what}: ${size.width} × ${size.height} px`));
  };
  for (const path of [`/?misto=studio&den=${day}`, `/?misto=client_home&den=${day}`, "/sprava", "/stranka-ktera-neexistuje"]) await measure(path);
  await logIn(page);
  for (const path of OWNER_PAGES()) await measure(path);
  expect(small).toEqual([]);
});

// N-2/AK1 in the state with an error message of the booking form: a phone the server refuses.
test("N-2/AK1 the booking form with its error message has no axe violation", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await openDayWithFreeTime(page);
  await page.getByRole("group", { name: "Čas" }).getByRole("radio").first().check();
  await page.getByLabel("Jméno a příjmení").fill("E2E Přístupnost Chyba");
  await page.getByLabel("Telefon").fill("12 345");
  await page.getByRole("button", { name: "Odeslat rezervaci" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Telefon napište jako 9 číslic" })).toBeVisible(SUBMITTED);
  expect(await problems(page, "booking form with an error")).toEqual([]);
});

test("N-2/AK5 M-2/AK3 the states of a booking differ in text, colour and border, never in colour alone", async ({ page }) => {
  const phone = String(randomInt(700_000_000, 800_000_000)).replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
  for (const [hour, status] of [
    ["12", "pending"],
    ["13", "confirmed"],
    ["14", "cancelled"],
  ] as const) {
    await pool.query(
      `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, status, form_token, cancelled_by)
       select id, name, 60, 700, ('2031-04-15 ' || $1 || ':00 Europe/Prague')::timestamptz, ('2031-04-15 ' || $1 || ':55 Europe/Prague')::timestamptz,
              'E2E Přístupnost Stav', $2, $3, gen_random_uuid(), case when $3 = 'cancelled' then 'owner' end
       from services where id = '6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f'`,
      [hour, phone, status],
    );
  }
  await logIn(page);
  await open(page, "/sprava?pohled=den&den=2031-04-15");
  const states = await page
    .getByTestId("booking-row")
    .filter({ hasText: "E2E Přístupnost Stav" })
    .getByTestId("booking-status")
    .evaluateAll((spans) =>
      spans.map((span) => {
        const style = getComputedStyle(span);
        return { text: span.textContent, colour: style.backgroundColor, border: style.borderTopStyle };
      }),
    );
  expect(states).toHaveLength(3);
  for (const key of ["text", "colour", "border"] as const) expect(new Set(states.map((state) => state[key])).size).toBe(3);
});

test("N-1/AK1 on a phone width every button, field and choice of the booking form is at least 44 px high", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const day = await openDayWithFreeTime(page);
  const low: string[] = [];
  for (const path of [`/?misto=studio&den=${day}`, `/?misto=client_home&den=${day}`]) {
    await open(page, path);
    const heights = await page
      .locator("main")
      .locator("button, select, input:not([type=hidden], [type=radio], [type=checkbox]), textarea, fieldset > label")
      .evaluateAll((elements) =>
        elements
          .filter((element) => (element as HTMLElement).offsetParent !== null)
          .map((element) => ({ what: `${element.tagName.toLowerCase()} "${(element.textContent || element.getAttribute("name") || "").trim().slice(0, 30)}"`, height: element.getBoundingClientRect().height })),
      );
    expect(heights.length).toBeGreaterThan(5);
    low.push(...heights.filter((item) => item.height < 44).map((item) => `${path} ${item.what}: ${item.height}px`));
  }
  expect(low).toEqual([]);
});

test("N-1/AK2 on a phone width the owner opens a pending booking from the bar and confirms it there", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const name = `E2E Přístupnost Mobil ${randomInt(100_000)}`;
  const phone = String(randomInt(700_000_000, 800_000_000)).replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
  await pool.query(
    `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, status, form_token)
     select id, name, 60, 700, '2031-04-16 10:00 Europe/Prague'::timestamptz, '2031-04-16 11:00 Europe/Prague'::timestamptz, $1, $2, 'pending', gen_random_uuid()
     from services where id = '6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f'`,
    [name, phone],
  );
  await logIn(page);
  const row = page.getByRole("region", { name: "Čeká na potvrzení" }).getByTestId("pending-row").filter({ hasText: name });
  await row.getByRole("link", { name: `Detail: ${name}` }).click();
  await expect(page).toHaveURL(/\/sprava\/rezervace\//);
  await expect(page.getByText(name).first()).toBeVisible();
  await open(page, "/sprava");
  await row.getByRole("button", { name: `Potvrdit: ${name}` }).click();
  await expect(row).toHaveCount(0);
  expect((await pool.query("select status from bookings where customer_name = $1", [name])).rows).toEqual([{ status: "confirmed" }]);
  expect(await scrollsSideways(page)).toBe(false);
});

// Labels, buttons and links whose content is wider than their own box: the text runs out of it and over its
// neighbour, which a check of the page width alone does not see (N-2/AK4, found by the Codex review 2026-11-11).
const overflowing = (page: Page) =>
  page
    .locator("main label, main button, main a")
    .evaluateAll((elements) =>
      elements
        .filter((element) => (element as HTMLElement).offsetParent !== null && element.scrollWidth > element.clientWidth + 1)
        .map((element) => `${element.tagName.toLowerCase()} "${(element.textContent ?? "").trim().slice(0, 30)}": ${element.scrollWidth} > ${element.clientWidth} px`),
    );

test("N-2/AK4 the base text is at least 18 px and text enlarged to 200 % never makes the page scroll sideways nor runs out of a control", async ({ page }) => {
  await openDayWithFreeTime(page);
  const size = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  expect(size).toBeGreaterThanOrEqual(18);
  // 200 % of the user's text size: the root size doubled, on a phone width.
  await page.setViewportSize({ width: 360, height: 800 });
  await page.evaluate(() => (document.documentElement.style.fontSize = "225%"));
  expect(await scrollsSideways(page)).toBe(false);
  const found = (await overflowing(page)).map((line) => `booking form ${line}`);
  await logIn(page);
  for (const path of OWNER_PAGES()) {
    await open(page, path);
    await page.evaluate(() => (document.documentElement.style.fontSize = "225%"));
    if (await scrollsSideways(page)) found.push(`${path} scrolls sideways`);
    found.push(...(await overflowing(page)).map((line) => `${path} ${line}`));
  }
  expect(found).toEqual([]);
});
