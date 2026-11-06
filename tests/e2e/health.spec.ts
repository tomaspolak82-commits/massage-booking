import { expect, test } from "@playwright/test";

// Read-only: safe to run against the deployed demo (spec R-20).
test("health endpoint reports app and database ok", async ({ request }) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ app: "ok", database: "ok" });
});
