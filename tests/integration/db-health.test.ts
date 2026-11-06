import { beforeEach, describe, expect, it, vi } from "vitest";

describe("checkDatabase", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it("runs only against a test database (spec R-20)", () => {
    expect(new URL(process.env.DATABASE_URL ?? "").pathname).toMatch(/_test$/);
  });

  it("reports ok when the test database is reachable", async () => {
    const { checkDatabase } = await import("@/db/health");

    await expect(checkDatabase()).resolves.toEqual({ ok: true });
  });

  it("returns DATABASE_UNAVAILABLE instead of throwing when the database is unreachable", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://massage_app:wrong@localhost:5432/does_not_exist_test");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { checkDatabase } = await import("@/db/health");

    await expect(checkDatabase()).resolves.toEqual({ ok: false, error: "DATABASE_UNAVAILABLE" });
  });
});
