// Permanent proof that the architecture checks still catch every known violation (docs/architecture.md).
// Each case is written into its own sandbox folder together with copies of the real rule files,
// then the same three tools as `npm run check` run there: dependency-cruiser, check-structure, ESLint.
import { execFile } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, test } from "vitest";
import { BASELINE, CASES } from "./cases";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
// Inside the project so the sandboxes find node_modules; ignored by Git, ESLint and TypeScript.
const SANDBOX = join(ROOT, ".arch-sandbox");
const RULE_FILES = [".dependency-cruiser.cjs", "tsconfig.json", "eslint.config.mjs", "scripts/check-structure.mjs"];
const DEPCRUISE = join(ROOT, "node_modules/dependency-cruiser/bin/dependency-cruiser.mjs");
const ESLINT = join(ROOT, "node_modules/eslint/bin/eslint.js");

type Run = { code: number; stdout: string; stderr: string };

function run(cwd: string, args: string[]): Promise<Run> {
  return new Promise((resolve) => {
    execFile(process.execPath, args, { cwd, maxBuffer: 32 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr });
    });
  });
}

function prepare(dir: string, files: Record<string, string>) {
  for (const file of RULE_FILES) cpSync(join(ROOT, file), join(dir, file));
  const all = { ...BASELINE, ...files };
  for (const [path, content] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

// Returns the rule IDs that fired. Anything the tools report without a rule ID is returned as-is,
// so an unexpected problem (other ESLint rule, parse error, crash) fails the case instead of hiding.
async function firedRules(dir: string): Promise<string[]> {
  const [arch, structure, lint] = await Promise.all([
    run(dir, [DEPCRUISE, "src", "--config", ".dependency-cruiser.cjs", "--output-type", "json"]),
    run(dir, ["scripts/check-structure.mjs"]),
    run(dir, [ESLINT, "src", "--format", "json"]),
  ]);
  const fired: string[] = [];

  try {
    const result = JSON.parse(arch.stdout) as { summary: { violations: { rule: { name: string } }[] } };
    for (const v of result.summary.violations) fired.push(v.rule.name.match(/^A-\d+/)?.[0] ?? `depcruise:${v.rule.name}`);
  } catch {
    fired.push(`depcruise crashed (exit ${arch.code}): ${arch.stderr.slice(0, 500)}`);
  }

  if (structure.code !== 0) {
    const ids = structure.stderr.match(/^S-\d+/gm);
    fired.push(...(ids ?? [`check-structure crashed (exit ${structure.code}): ${structure.stderr.slice(0, 500)}`]));
  }

  try {
    const results = JSON.parse(lint.stdout) as { messages: { ruleId: string | null; message: string }[] }[];
    for (const message of results.flatMap((r) => r.messages)) {
      const id = message.ruleId === "no-restricted-syntax" ? message.message.match(/\((S-\d+)\)/)?.[1] : undefined;
      fired.push(id ?? `eslint:${message.ruleId ?? "fatal"}: ${message.message}`);
    }
  } catch {
    fired.push(`eslint crashed (exit ${lint.code}): ${lint.stderr.slice(0, 500)}`);
  }

  return [...new Set(fired)].sort();
}

beforeAll(() => rmSync(SANDBOX, { recursive: true, force: true }));
afterAll(() => rmSync(SANDBOX, { recursive: true, force: true }));

describe.concurrent("architecture rules catch every known violation", () => {
  CASES.forEach((c, index) => {
    test(c.name, { timeout: 120_000 }, async ({ expect }) => {
      const dir = join(SANDBOX, String(index).padStart(2, "0"));
      prepare(dir, c.files);
      expect(await firedRules(dir)).toEqual([...c.expect].sort());
    });
  });
});
