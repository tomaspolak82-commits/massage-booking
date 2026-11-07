import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";

// Spec Z-4: gitleaks scans every commit of the repository (untracked files such as .env.local are not part of it).
// A missing gitleaks fails the test on purpose: CI installs a pinned, checksum-verified version (check.yml),
// locally it is installed with winget (README). --redact keeps any found secret out of the log.
test("Z-4 repository history contains no passwords or keys (gitleaks)", () => {
  let result = "no leaks";
  try {
    execFileSync("gitleaks", ["git", "--redact", "--no-banner", "--log-level", "warn", "."], { encoding: "utf8", stdio: "pipe" });
  } catch (error) {
    const { stdout = "", stderr = "", message } = error as { stdout?: string; stderr?: string; message: string };
    result = `${message}\n${stdout}${stderr}`;
  }
  expect(result).toBe("no leaks");
}, 60_000);
