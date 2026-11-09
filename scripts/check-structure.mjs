// Structure rules S-1..S-3 and S-10, see docs/architecture.md. Exits with code 1 on any violation.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");
const TESTS = join(ROOT, "tests");

// S-10: closed list of files in tests/ (unit tests live next to the rules in src/modules/*/domain/)
const TESTS_FILE_PATTERNS = [
  /^e2e\/[a-z0-9-]+\.spec\.ts$/,
  /^integration\/[a-z0-9-]+\.test\.ts$/,
  /^integration\/support\.ts$/,
  /^architecture\/[a-z0-9-]+\.test\.ts$/,
  /^architecture\/cases\.ts$/,
];

// S-1: closed list of top-level folders in src/
const ALLOWED_TOP = ["app", "modules", "db", "texts", "shared"];
// S-1: closed list of files in src/shared/ (Result type and technical log, docs/architecture.md)
const SHARED_FILES = ["result.ts", "log.ts", "log.test.ts"];
// S-2: closed list of modules
const ALLOWED_MODULES = ["bookings", "clients", "services", "settings", "auth", "audit", "protection"];
// S-3: closed list of files inside a module
const MODULE_FILE_PATTERNS = [
  /^index\.ts$/,
  /^api\.ts$/,
  /^contracts\.ts$/,
  /^domain\/[a-z0-9-]+\.ts$/,
  /^domain\/[a-z0-9-]+\.test\.ts$/,
  /^db\/schema\.ts$/,
  /^db\/repository\.ts$/,
];
const TEXTS_FILES = ["cs.ts"];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const violations = [];
for (const file of walk(SRC)) {
  const rel = relative(SRC, file).split(sep).join("/");
  const [top, ...rest] = rel.split("/");
  if (rest.length === 0) {
    violations.push(`S-1 file directly in src/ is not allowed: src/${rel}`);
  } else if (!ALLOWED_TOP.includes(top)) {
    violations.push(`S-1 folder not allowed: src/${top}/ (allowed: ${ALLOWED_TOP.join(", ")})`);
  } else if (top === "modules") {
    const [moduleName, ...inner] = rest;
    if (!ALLOWED_MODULES.includes(moduleName)) {
      violations.push(`S-2 unknown module: src/modules/${moduleName}/ (allowed: ${ALLOWED_MODULES.join(", ")})`);
    } else if (inner.length === 0 || !MODULE_FILE_PATTERNS.some((p) => p.test(inner.join("/")))) {
      violations.push(`S-3 file not allowed in module: src/${rel}`);
    }
  } else if (top === "texts" && !(rest.length === 1 && TEXTS_FILES.includes(rest[0]))) {
    violations.push(`S-1 only ${TEXTS_FILES.join(", ")} allowed in src/texts/: src/${rel}`);
  } else if (top === "shared" && !(rest.length === 1 && SHARED_FILES.includes(rest[0]))) {
    violations.push(`S-1 only ${SHARED_FILES.join(", ")} allowed in src/shared/: src/${rel}`);
  }
}

if (existsSync(TESTS)) {
  for (const file of walk(TESTS)) {
    const rel = relative(TESTS, file).split(sep).join("/");
    if (!TESTS_FILE_PATTERNS.some((p) => p.test(rel))) {
      violations.push(`S-10 file not allowed in tests/: tests/${rel} (allowed: e2e/*.spec.ts, integration/*.test.ts, integration/support.ts, architecture/*.test.ts, architecture/cases.ts)`);
    }
  }
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  console.error(`\nx ${violations.length} structure violation(s). See docs/architecture.md.`);
  process.exit(1);
}
console.log("✔ structure ok");
