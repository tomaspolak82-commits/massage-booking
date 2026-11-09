// Permanent proof that the architecture checks still catch every known violation (docs/architecture.md).
// Each case is written into its own sandbox folder together with copies of the real rule files,
// then the same three tools as `npm run check` run there: dependency-cruiser, check-structure, ESLint.
import { execFile } from "node:child_process";
import { cpSync, mkdirSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, test } from "vitest";
import { BASELINE, CASES } from "./cases";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
// Inside the project so the sandboxes find node_modules; ignored by Git, ESLint and TypeScript.
// One folder per run, so parallel runs (watch mode + npm run check) never delete each other's files.
const RUN_DIR = join(ROOT, ".arch-sandbox", `${process.pid}-${Date.now()}`);
const RULE_FILES = [
  ".dependency-cruiser.cjs",
  "tsconfig.json",
  "eslint.config.mjs",
  "scripts/check-structure.mjs",
  "scripts/check-public-config.mjs",
];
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
  for (const [path, content] of Object.entries({ ...BASELINE, ...files })) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

const relativePath = (dir: string, file: string) =>
  file.replaceAll("\\", "/").replace(dir.replaceAll("\\", "/") + "/", "");

// Returns "<rule ID> <file>" for every blocking violation. Only errors count: a rule downgraded
// to a warning no longer blocks `npm run check`, so here it must look like a missing rule.
// Anything reported without a rule ID is returned as-is, so an unexpected problem
// (other ESLint rule, parse error, crash) fails the case instead of hiding.
async function firedRules(dir: string): Promise<string[]> {
  const [arch, structure, publicConfig, lint] = await Promise.all([
    run(dir, [DEPCRUISE, "src", "tests", "--config", ".dependency-cruiser.cjs", "--output-type", "json"]),
    run(dir, ["scripts/check-structure.mjs"]),
    run(dir, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "scripts/check-public-config.mjs"]),
    run(dir, [ESLINT, "src", "--format", "json"]),
  ]);
  const fired: string[] = [];

  try {
    type Violation = { from: string; rule: { name: string; severity: string } };
    const result = JSON.parse(arch.stdout) as { summary: { violations: Violation[] } };
    for (const v of result.summary.violations.filter((v) => v.rule.severity === "error")) {
      fired.push(`${v.rule.name.match(/^A-\d+/)?.[0] ?? `depcruise:${v.rule.name}`} ${v.from}`);
    }
  } catch {
    fired.push(`depcruise crashed (exit ${arch.code}): ${arch.stderr.slice(0, 500)}`);
  }

  for (const [tool, result, prefix] of [
    ["check-structure", structure, "S"],
    ["check-public-config", publicConfig, "P"],
  ] as const) {
    if (result.code === 0) continue;
    const lines = result.stderr.match(new RegExp(`^${prefix}-\\d+ .*$`, "gm"));
    if (!lines) fired.push(`${tool} crashed (exit ${result.code}): ${result.stderr.slice(0, 500)}`);
    // the offending path is the last project path in the message
    const path = /(src|tests|public)\/[^\s()]*|vercel\.\w+|next\.config\.\w+/g;
    for (const line of lines ?? []) fired.push(`${line.split(" ")[0]} ${line.match(path)?.at(-1)}`);
  }

  try {
    type Message = { ruleId: string | null; message: string; severity: number };
    const results = JSON.parse(lint.stdout) as { filePath: string; messages: Message[] }[];
    for (const r of results) {
      for (const m of r.messages.filter((m) => m.severity === 2)) {
        const id = m.ruleId === "no-restricted-syntax" ? m.message.match(/\((S-\d+)\)/)?.[1] : undefined;
        fired.push(`${id ?? `eslint:${m.ruleId ?? "fatal"}: ${m.message}`} ${relativePath(dir, r.filePath)}`);
      }
    }
  } catch {
    fired.push(`eslint crashed (exit ${lint.code}): ${lint.stderr.slice(0, 500)}`);
  }

  return [...new Set(fired)].sort();
}

afterAll(() => {
  // Passed cases remove their own folder; folders of failed cases stay for inspection.
  try {
    rmdirSync(RUN_DIR);
    rmdirSync(dirname(RUN_DIR));
  } catch {
    // not empty: a failed case left its sandbox, or another run is in progress
  }
});

describe.concurrent("architecture rules catch every known violation", () => {
  CASES.forEach((c, index) => {
    test(c.name, { timeout: 120_000 }, async ({ expect }) => {
      const dir = join(RUN_DIR, String(index).padStart(2, "0"));
      prepare(dir, c.files);
      expect(await firedRules(dir)).toEqual([...c.expect].sort());
      rmSync(dir, { recursive: true, force: true });
    });
  });
});
