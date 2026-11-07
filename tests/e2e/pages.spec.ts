import { expect, test } from "@playwright/test";

// Read-only: safe to run against the deployed demo (spec R-20). No form is sent, no login is tried.
const PAGES = ["/", "/sprava", "/stranka-ktera-neexistuje"];

test("F-1/AK1 home page shows the active service: name, description, duration and price", async ({ page }) => {
  await page.goto("/");
  const service = page.getByTestId("service");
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
