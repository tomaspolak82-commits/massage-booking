import { expect, test } from "@playwright/test";

// Read-only: safe to run against the deployed demo (spec R-20). No form is sent, no login is tried.
const PAGES = ["/", "/sprava", "/stranka-ktera-neexistuje"];

test("F-1/AK1 home page shows the active service: name, description, duration and price", async ({ page }) => {
  await page.goto("/");
  // The owner may add other services (M-7, also on the deployed demo, Tomáš 2026-11-11): the first service of the
  // demo is looked up by its name, and it is there exactly once.
  const service = page.getByTestId("service").filter({ has: page.getByRole("heading", { name: "Klasická masáž zad" }) });
  await expect(service).toHaveCount(1);
  await expect(service.getByRole("heading", { name: "Klasická masáž zad" })).toBeVisible();
  await expect(service).toContainText("Uvolňující masáž zad a šíje.");
  await expect(service).toContainText("60 min · 700 Kč");
});

test("R-19 every page shows the demo notice in its footer", async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("contentinfo"), path).toHaveText("Ukázkový projekt – rezervace nejsou skutečné.");
  }
});

test("N-4 pages are in Czech", async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.locator("html"), path).toHaveAttribute("lang", "cs");
  }
  await page.goto("/");
  // Shown on every day, also when the first offered day is closed (then the booking form itself is not there).
  await expect(page.getByRole("button", { name: "Zobrazit volné časy" })).toBeVisible();
});

test("Z-2/AK1 the admin page without login shows only the login form, no bookings", async ({ page }) => {
  await page.goto("/sprava");
  await expect(page.getByLabel("Heslo")).toBeVisible();
  await expect(page.getByTestId("booking-row")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Odhlásit" })).toHaveCount(0);
});

test("N-5/AK1 N-5/AK2 the home page has a band with a photo, heading and subtitle and a described photo of the service, all from its own address", async ({ page, baseURL }) => {
  await page.goto("/");
  const band = page.getByRole("banner");
  await expect(band.getByRole("heading", { level: 1, name: "Rezervace masáží" })).toBeVisible();
  await expect(band).toContainText("Vyberte si službu, termín a rezervujte si masáž jednoduše online.");
  // The band's photo is decoration: empty alt, so a screen reader skips it.
  const bandPhoto = band.locator("img");
  await expect(bandPhoto).toHaveCount(1);
  await expect(bandPhoto).toHaveAttribute("alt", "");
  await expect(page.getByRole("img", { name: "Masáž ramen a šíje na masážním lehátku." })).toBeVisible();
  // Every photo has loaded and comes from the app itself (next/image serves it under /_next/image).
  const loaded = () =>
    page.locator("img").evaluateAll((images) => images.every((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0));
  await expect.poll(loaded).toBe(true);
  const photos = await page.locator("img").evaluateAll((images) =>
    images.map((image) => ({ src: (image as HTMLImageElement).currentSrc, width: (image as HTMLImageElement).naturalWidth })),
  );
  expect(photos).toHaveLength(2);
  for (const photo of photos) {
    expect(new URL(photo.src).origin).toBe(new URL(baseURL ?? "").origin);
    expect(photo.width).toBeGreaterThan(0);
  }
});

test("N-4 an unknown address shows a Czech page with status 404 and a way back to booking", async ({ page }) => {
  const response = await page.goto("/stranka-ktera-neexistuje");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Stránka nenalezena" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Tuto stránku jsme nenašli.");
  await expect(page.getByText("This page could not be found")).toHaveCount(0);
  await expect(page).toHaveTitle("Stránka nenalezena – Rezervace masáží");
  await page.getByRole("link", { name: "Zpět na rezervaci" }).click();
  await expect(page).toHaveURL(/\/$/);
});
