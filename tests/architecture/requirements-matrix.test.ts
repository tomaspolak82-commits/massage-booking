import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { evaluate, idsInTitle, parseClosedPhases, parseRequirements } from "../../scripts/check-requirements.mjs";

// Permanent test of the requirements matrix check (spec.md, chapter 5): each case is a small spec
// plus test titles, and the check must report exactly the expected problems.
const SPEC = [
  "| ID | Pravidlo | Fáze |",
  "|---|---|---|",
  "| R-01 | Rule without criteria. | 1 |",
  "| R-02 | Rule with criteria. | 1 |",
  "| R-02/AK1 | First criterion. | 1 |",
  "| R-02/AK2 | Second criterion. | 1 |",
  "| F-1 | Later phase. | 3 |",
].join("\n");
const ARCHITECTURE = "| A-1 | Pages do not touch the database. | dependency-cruiser |";
const { requirements } = parseRequirements(SPEC, ARCHITECTURE);
const passed = (title: string) => ({ title, location: "tests/x.test.ts", passed: true });
const failed = (title: string) => ({ title, location: "tests/x.test.ts", passed: false });
const ALL_COVERED = [passed("R-01 a"), passed("R-02/AK1 b"), passed("R-02/AK2 c")];

describe("requirements matrix", () => {
  test("covered closed phase passes", () => {
    expect(evaluate(requirements, ALL_COVERED, [1]).errors).toEqual([]);
  });

  test("unknown number in a test title fails", () => {
    expect(evaluate(requirements, [...ALL_COVERED, passed("R-99 typo")], [1]).errors).toEqual([
      'unknown requirement R-99 in test "R-99 typo" (tests/x.test.ts)',
    ]);
  });

  test("requirement of a closed phase without a test fails", () => {
    expect(evaluate(requirements, ALL_COVERED.slice(1), [1]).errors).toEqual(["R-01 (phase 1) has no passing test for: R-01"]);
  });

  test("a failing test does not cover its requirement", () => {
    expect(evaluate(requirements, [failed("R-01 a"), ...ALL_COVERED.slice(1)], [1]).errors).toEqual([
      "R-01 (phase 1) has no passing test for: R-01",
    ]);
  });

  test("every criterion needs its own test; a test of the parent alone is not enough", () => {
    expect(evaluate(requirements, [passed("R-01 a"), passed("R-02 parent"), passed("R-02/AK1 b")], [1]).errors).toEqual([
      "R-02 (phase 1) has no passing test for: R-02/AK2",
    ]);
  });

  test("a criterion counts in the phase on its own row, not in the phase of its requirement", () => {
    const later = parseRequirements(
      [...SPEC.split("\n"), "| R-03 | Rule. | 1 |", "| R-03/AK1 | Now. | 1 |", "| R-03/AK2 | Setting changed later. | 2 |"].join("\n"),
      "",
    ).requirements;
    const covered = [...ALL_COVERED, passed("R-03/AK1 d")];
    expect(evaluate(later, covered, [1]).errors).toEqual([]);
    expect(evaluate(later, covered, [1, 2]).errors).toEqual(["R-03 (phase 1) has no passing test for: R-03/AK2"]);
  });

  test("open phases are listed but do not fail", () => {
    const { errors, rows } = evaluate(requirements, ALL_COVERED, [1]);
    expect(errors).toEqual([]);
    expect(rows.find((r) => r.id === "F-1")?.missing).toEqual(["F-1"]);
  });

  test("--phase N checks a phase that is not closed yet", () => {
    expect(evaluate(requirements, ALL_COVERED, [1, 3]).errors).toEqual(["F-1 (phase 3) has no passing test for: F-1"]);
  });

  test("architecture rules are valid numbers but have no phase", () => {
    expect(evaluate(requirements, [...ALL_COVERED, passed("A-1 page imports db")], [1, 3]).errors).toEqual([
      "F-1 (phase 3) has no passing test for: F-1",
    ]);
  });

  test("numbers count only at the start of the title, several allowed", () => {
    expect(idsInTitle("R-03 R-04/AK2 offers start times")).toEqual(["R-03", "R-04/AK2"]);
    expect(idsInTitle("R-03, R-04 offers")).toEqual(["R-03", "R-04"]);
    expect(idsInTitle("runs only against a test database (spec R-20)")).toEqual([]);
    expect(idsInTitle("R-0x not a number")).toEqual([]);
  });

  test("malformed requirement tables fail", () => {
    const bad = [
      "| R-01 | Twice. | 1 |",
      "| R-01 | Twice. | 1 |",
      "| R-03/AK1 | Criterion without its requirement. | 1 |",
      "| R-04 | Missing phase. | - |",
      "| X-1 | Unknown prefix. | 1 |",
    ].join("\n");
    expect(parseRequirements(bad, "").errors).toEqual([
      "R-01: listed twice",
      "R-03/AK1: criterion must follow its requirement R-03",
      'R-04: phase must be a number 1-9, found "-"',
      "X-1: unknown prefix in spec.md (allowed: R, F, M, L, Z, N)",
    ]);
  });

  test("closed phases line", () => {
    expect(parseClosedPhases("Uzavřené fáze (poznámka): žádná.").phases).toEqual([]);
    expect(parseClosedPhases("Uzavřené fáze: 1, 2.").phases).toEqual([1, 2]);
    expect(parseClosedPhases("nothing here").error).toMatch(/missing/);
  });

  test("the real spec.md and architecture.md parse without problems", () => {
    const spec = readFileSync("docs/spec.md", "utf8");
    const parsed = parseRequirements(spec, readFileSync("docs/architecture.md", "utf8"));
    expect(parsed.errors).toEqual([]);
    expect(parsed.requirements.size).toBeGreaterThan(100);
    expect(parseClosedPhases(spec).error).toBeUndefined();
  });
});
