import { describe, expect, test } from "vitest";
import { adminUrlProblem, generatePassword, normalizeAdminUrl, runtimeUrl } from "../../scripts/db/setup-deployed.mjs";

// Checks of the deployed-database setup script that can run without the deployed database.
// The addresses are made up; nothing connects anywhere.
const DIRECT = "postgresql://owner_role:Fake-Passw0rd@ep-made-up-123456.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full";

describe("deployed database setup script", () => {
  test("accepts only a direct, verified connection to a non-test database", () => {
    expect(adminUrlProblem(DIRECT)).toBeUndefined();
    expect(adminUrlProblem(DIRECT.replace("123456.", "123456-pooler."))).toMatch(/pooler/);
    expect(adminUrlProblem(DIRECT.replace("verify-full", "require"))).toMatch(/verify-full/);
    expect(adminUrlProblem(DIRECT.replace("/neondb", "/massage_booking_test"))).toMatch(/test/);
    expect(adminUrlProblem(DIRECT.replace(":Fake-Passw0rd", ""))).toMatch(/password/);
    expect(adminUrlProblem("hello")).toMatch(/connection string/);
  });

  test("the address copied from Neon as it is (pooled, sslmode=require, channel_binding) becomes the direct verified one", () => {
    const copied = "postgresql://owner_role:Fake-Passw0rd@ep-made-up-123456-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require";
    expect(normalizeAdminUrl(copied)).toBe(DIRECT);
    expect(normalizeAdminUrl(`  ${DIRECT}\n`)).toBe(DIRECT);
    expect(adminUrlProblem(normalizeAdminUrl(copied))).toBeUndefined();
    expect(normalizeAdminUrl("hello")).toBe("hello");
  });

  test("the app address goes through the pooler as massage_runtime with verify-full", () => {
    const url = new URL(runtimeUrl(DIRECT, "Gen3rated!pw"));
    expect(url.hostname).toBe("ep-made-up-123456-pooler.eu-central-1.aws.neon.tech");
    expect(url.username).toBe("massage_runtime");
    expect(decodeURIComponent(url.password)).toBe("Gen3rated!pw");
    expect(url.pathname).toBe("/neondb");
    expect(url.searchParams.get("sslmode")).toBe("verify-full");
    expect(url.searchParams.has("channel_binding")).toBe(false);
  });

  test("generated passwords meet Neon's rules: 32 characters, all four kinds, no triple repeats, no quotes", () => {
    const passwords = Array.from({ length: 200 }, () => generatePassword());
    expect(new Set(passwords).size).toBe(200);
    for (const password of passwords) {
      expect(password).toHaveLength(32);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[0-9]/);
      expect(password).toMatch(/[!*\-_.~]/);
      expect(password).not.toMatch(/(.)\1\1|['"\\]/);
    }
  });
});
