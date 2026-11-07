import { expect, test } from "@playwright/test";

// What any visitor can download must not contain connection details or source code.
// Read-only: safe to run against the deployed demo (spec R-20).
// The word "password" alone is not a leak: React itself ships it as an input type.
const SECRET_PATTERNS = [
  /postgres(ql)?:\/\//i,
  /DATABASE_URL/,
  /neon\.tech/i,
  /sslmode/i,
  /:\/\/[^\s"'/:@]+:[^\s"'/@]+@/, // credentials inside any URL: user:password@host
];
// Where the real connection string is known (locally, in CI), its password must not appear anywhere.
const knownPassword = (() => {
  try {
    return decodeURIComponent(new URL(process.env.DATABASE_URL ?? "").password) || undefined;
  } catch {
    return undefined;
  }
})();

function expectNoSecrets(where: string, body: string) {
  for (const pattern of SECRET_PATTERNS) {
    expect(pattern.test(body), `${where} contains ${pattern}`).toBe(false);
  }
  if (knownPassword) expect(body.includes(knownPassword), `${where} contains the database password`).toBe(false);
}

// No browser needed (the project runs Playwright API-only): the scripts are read from the HTML,
// the same way anyone looking for leaked values would do it.
test("pages, API answers and scripts sent to the browser contain no connection details", async ({ request }) => {
  const home = await request.get("/");
  expect(home.status()).toBe(200);
  const html = await home.text();
  expectNoSecrets("home page", html);
  const scripts = new Set([...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]));

  const health = await request.get("/api/health");
  expectNoSecrets("/api/health", await health.text());

  const missing = await request.get("/this-page-does-not-exist");
  expect(missing.status()).toBe(404);
  expectNoSecrets("404 page", await missing.text());

  expect(scripts.size, "home page loads scripts").toBeGreaterThan(0);
  for (const url of scripts) {
    const script = await request.get(url);
    // An error page instead of the script would pass the secret check without checking anything
    expect(script.status(), url).toBe(200);
    const body = await script.text();
    expectNoSecrets(url, body);
    // Production builds must not publish source maps (rules P-2, P-4). The map name can differ
    // from the script name (Turbopack), so follow the sourceMappingURL comment when there is one.
    const mapName = body.match(/sourceMappingURL=(\S+)\s*$/)?.[1];
    const mapUrl = mapName ? new URL(mapName, new URL(url, home.url())).href : `${url}.map`;
    expect((await request.get(mapUrl)).status(), mapUrl).not.toBe(200);
  }
});

test("source code and build logs of the deployment are not public", async ({ request }) => {
  test.skip(!process.env.BASE_URL?.includes("vercel.app"), "only on a Vercel deployment");
  for (const path of ["/_src", "/_logs"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    // Vercel redirects to its login page; anything readable here would be a leak
    expect(response.status(), path).toBeGreaterThanOrEqual(300);
    expect(response.status(), path).toBeLessThan(400);
    expect(response.headers().location ?? "", path).toMatch(/^https:\/\/vercel\.com\//);
  }
});
