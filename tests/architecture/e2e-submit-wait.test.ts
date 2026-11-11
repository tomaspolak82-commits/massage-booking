import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// N-6/AK1: after the booking form is sent, the first check waits for the final result with the longer limit
// SUBMITTED (ALTCHA is computed first; decisions.md 2026-11-11). A new test that sends the form and checks with the
// default 5 s would fail at random on a busy computer; this test finds it before that happens. Limit (Codex review of
// phase 9): it knows only the ways the form is sent today (a click on, or Enter after Tab to, "Odeslat rezervaci");
// a new way, e.g. a helper function, has to be added to SEND.
const dir = new URL("../e2e/", import.meta.url);
const SEND = /Odeslat rezervaci" \}\)\)?\.click\(\)|Odeslat rezervaci" \}\)\);\s*\n\s*await page\.keyboard\.press\("Enter"\)/;

describe("N-6 tests do not fail at random", () => {
  test("N-6/AK1 the first check after sending the booking form waits for the final result up to 30 s", () => {
    const files = readdirSync(dir).filter((file) => file.endsWith(".spec.ts"));
    const found: string[] = [];
    let sends = 0;
    for (const file of files) {
      const text = readFileSync(new URL(file, dir), "utf8");
      const lines = text.split("\n");
      lines.forEach((line, index) => {
        const here = line + "\n" + (lines[index + 1] ?? "");
        if (!SEND.test(here) || !/Odeslat rezervaci/.test(line)) return;
        sends++;
        // The "Ověřujeme…" state shows at once and is not the result; the check after it is.
        const next = lines.slice(index + 1).find((later) => /await expect\(|await \(await answered\)/.test(later) && !later.includes("Ověřujeme"));
        if (!next || !(next.includes("SUBMITTED") || next.includes("answered"))) found.push(`${file}:${index + 1}: ${next?.trim() ?? "no check"}`);
      });
      if (text.includes("SUBMITTED")) expect(text, file).toMatch(/const SUBMITTED = \{ timeout: 30_000 \};/);
    }
    expect(sends).toBeGreaterThan(15);
    expect(found).toEqual([]);
  });
});
