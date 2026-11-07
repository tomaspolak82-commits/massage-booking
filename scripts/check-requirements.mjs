// Requirements matrix (spec.md, chapter 5 "Čísla a testy"). Prints which tests cover which requirement
// and exits with code 1 when:
// - a test title starts with a requirement number that does not exist,
// - a requirement of a closed phase (or of the phase given by --phase N) has no passing test,
//   or, when it has acceptance criteria (R-05/AK2), one of its criteria has no passing test,
// - a requirement table row is malformed (duplicate number, criterion without its requirement, bad phase).
// Inputs: requirement tables in docs/spec.md and docs/architecture.md, the Vitest JSON report written
// by `npm run test:unit` and the Playwright test list (`playwright test --list`, nothing is run).
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const ID = String.raw`[A-Z]-\d+(?:/AK\d+)?`;
const SPEC_ROW = new RegExp(String.raw`^\| (${ID}) \| .* \| (\S*) \|$`);
const ARCHITECTURE_ROW = /^\| ([A-Z]-\d+) \| .* \| (.+) \|$/;
const TITLE_IDS = new RegExp(String.raw`^(${ID}(?:[ ,]+${ID})*)(?:\s|$)`);
const SPEC_PREFIXES = ["R", "F", "M", "L", "Z", "N"];

// Requirement rows of spec.md (with phase) and architecture.md (checked by tools, no phase).
export function parseRequirements(specText, architectureText) {
  const requirements = new Map();
  const errors = [];
  for (const line of specText.split(/\r?\n/)) {
    const match = SPEC_ROW.exec(line);
    if (!match) continue;
    const [, id, phaseCell] = match;
    if (!SPEC_PREFIXES.includes(id[0])) errors.push(`${id}: unknown prefix in spec.md (allowed: ${SPEC_PREFIXES.join(", ")})`);
    if (requirements.has(id)) errors.push(`${id}: listed twice`);
    const phase = Number(phaseCell);
    if (!/^[1-9]$/.test(phaseCell)) errors.push(`${id}: phase must be a number 1-9, found "${phaseCell}"`);
    const parent = id.includes("/") ? id.split("/")[0] : undefined;
    if (parent && !requirements.has(parent)) errors.push(`${id}: criterion must follow its requirement ${parent}`);
    requirements.set(id, { id, phase, parent, source: "spec" });
  }
  for (const line of architectureText.split(/\r?\n/)) {
    const match = ARCHITECTURE_ROW.exec(line);
    if (!match) continue;
    const [, id, checkedBy] = match;
    if (requirements.has(id)) errors.push(`${id}: listed twice`);
    requirements.set(id, { id, phase: undefined, parent: undefined, source: "architecture", checkedBy });
  }
  return { requirements, errors };
}

// "Uzavřené fáze: 1, 2." in spec.md chapter 14; "žádná" means none.
export function parseClosedPhases(specText) {
  const match = /^Uzavřené fáze[^:]*: (.*)$/m.exec(specText);
  if (!match) return { phases: [], error: 'spec.md: line "Uzavřené fáze: …" is missing (chapter 14)' };
  return { phases: [...match[1].matchAll(/\d+/g)].map((m) => Number(m[0])), error: undefined };
}

export function idsInTitle(title) {
  const match = TITLE_IDS.exec(title);
  return match ? match[1].split(/[ ,]+/) : [];
}

// tests: [{ title, location, passed }]; checkedPhases: phases whose requirements must be covered.
export function evaluate(requirements, tests, checkedPhases) {
  const errors = [];
  const coveredBy = new Map([...requirements.keys()].map((id) => [id, []]));
  for (const test of tests) {
    for (const id of idsInTitle(test.title)) {
      if (!requirements.has(id)) errors.push(`unknown requirement ${id} in test "${test.title}" (${test.location})`);
      else if (test.passed) coveredBy.get(id).push(test);
    }
  }
  const criteriaOf = (id) => [...requirements.values()].filter((r) => r.parent === id);
  const rows = [];
  for (const requirement of requirements.values()) {
    if (requirement.source !== "spec" || requirement.parent) continue;
    const criteria = criteriaOf(requirement.id);
    const missing = criteria.length > 0
      ? criteria.filter((c) => coveredBy.get(c.id).length === 0).map((c) => c.id)
      : coveredBy.get(requirement.id).length === 0 ? [requirement.id] : [];
    const tests = [requirement, ...criteria].flatMap((r) => coveredBy.get(r.id));
    rows.push({ id: requirement.id, phase: requirement.phase, tests, missing });
    // A criterion counts in the phase on its own row (e.g. R-05/AK5 about changing a setting belongs to phase 4).
    const due = missing.filter((id) => checkedPhases.includes(requirements.get(id).phase));
    if (due.length > 0) {
      errors.push(`${requirement.id} (phase ${requirement.phase}) has no passing test for: ${due.join(", ")}`);
    }
  }
  return { rows, coveredBy, errors };
}

function vitestTests(reportPath) {
  if (!existsSync(reportPath)) throw new Error(`${reportPath} is missing: run npm run test:unit first`);
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  return report.testResults.flatMap((file) =>
    file.assertionResults.map((t) => ({
      title: t.title,
      location: `${file.name.replace(/\\/g, "/").replace(/^.*?\/(src|tests)\//, "$1/")}`,
      passed: t.status === "passed",
    })),
  );
}

// Playwright tests are only listed here (they run in CI after the build); a listed test counts as present.
function playwrightTests() {
  // Fixed command without any input from outside, so running it through the shell is safe (needed for npx on Windows)
  const output = execSync("npx playwright test --list --reporter=json", {
    encoding: "utf8",
    env: { ...process.env, BASE_URL: process.env.BASE_URL ?? "http://localhost:3100" },
  });
  const walk = (suite) => [
    ...(suite.specs ?? []).map((s) => ({ title: s.title, location: `tests/e2e/${s.file}:${s.line}`, passed: true })),
    ...(suite.suites ?? []).flatMap(walk),
  ];
  return JSON.parse(output).suites.flatMap(walk);
}

function main() {
  const root = process.cwd();
  const specText = readFileSync(join(root, "docs/spec.md"), "utf8");
  const { requirements, errors: parseErrors } = parseRequirements(specText, readFileSync(join(root, "docs/architecture.md"), "utf8"));
  const closed = parseClosedPhases(specText);
  const phaseArg = process.argv.indexOf("--phase");
  const extraPhase = phaseArg > 0 ? Number(process.argv[phaseArg + 1]) : undefined;
  const checkedPhases = [...closed.phases, ...(extraPhase ? [extraPhase] : [])];
  const tests = [...vitestTests(join(root, ".reports/vitest.json")), ...playwrightTests()];
  const { rows, coveredBy, errors } = evaluate(requirements, tests, checkedPhases);

  console.log("Requirement  Phase  Status    Tests");
  for (const row of rows) {
    const status = row.missing.length === 0 ? "ok" : checkedPhases.includes(row.phase) ? "MISSING" : "open";
    const detail = row.missing.length > 0 && row.tests.length > 0 ? ` (missing ${row.missing.join(", ")})` : "";
    console.log(`${row.id.padEnd(12)} ${String(row.phase).padEnd(6)} ${status.padEnd(9)} ${row.tests.length}${detail}`);
  }
  const architecture = [...requirements.values()].filter((r) => r.source === "architecture");
  const architectureTested = architecture.filter((r) => coveredBy.get(r.id).length > 0).length;
  console.log(`Architecture rules: ${architecture.length}, ${architectureTested} named in a passing test, all checked by tools (docs/architecture.md).`);
  console.log(`Checked phases: ${checkedPhases.length > 0 ? checkedPhases.join(", ") : "none closed yet"}.`);

  const allErrors = [...parseErrors, ...(closed.error ? [closed.error] : []), ...errors];
  if (allErrors.length > 0) {
    console.error(allErrors.join("\n"));
    console.error(`\nx ${allErrors.length} requirements problem(s). See docs/spec.md, chapter 5.`);
    process.exit(1);
  }
  console.log("✔ requirements ok");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
