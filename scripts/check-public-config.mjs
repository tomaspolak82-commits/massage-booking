// Public exposure rules P-1..P-3 and P-5, see docs/architecture.md. Exits with code 1 on any violation.
// Goal: nothing sensitive can reach visitors or become public because of a setting.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const violations = [];

// P-1: Vercel is configured only by vercel.json, which may contain only these keys. Anything else
// (e.g. "public": true, which makes source code and build logs public) is a conscious change of this list.
const VERCEL_KEYS = ["$schema", "regions"];
const VERCEL_REGIONS = ["fra1"];
for (const other of ["vercel.ts", "vercel.js", "vercel.mjs", "vercel.cjs", "vercel.mts"]) {
  if (existsSync(join(ROOT, other))) violations.push(`P-1 only vercel.json may configure Vercel: ${other}`);
}
const vercelPath = join(ROOT, "vercel.json");
if (!existsSync(vercelPath)) {
  violations.push("P-1 vercel.json is missing (function region must be set to fra1)");
} else {
  const vercel = JSON.parse(readFileSync(vercelPath, "utf8"));
  for (const key of Object.keys(vercel).filter((k) => !VERCEL_KEYS.includes(k))) {
    violations.push(`P-1 key not allowed in vercel.json: ${key} (allowed: ${VERCEL_KEYS.join(", ")})`);
  }
  if (JSON.stringify(vercel.regions) !== JSON.stringify(VERCEL_REGIONS)) {
    violations.push(`P-1 vercel.json regions must be ${JSON.stringify(VERCEL_REGIONS)}, found ${JSON.stringify(vercel.regions)}`);
  }
}

// P-2: Next.js is configured only by next.config.ts (other next.config.* files would take precedence),
// its default export is a plain object, and it sets only these options
// (e.g. productionBrowserSourceMaps or env would publish code or values).
const NEXT_CONFIG_KEYS = ["cacheComponents", "partialPrefetching", "poweredByHeader", "turbopack"];
for (const other of ["next.config.js", "next.config.mjs", "next.config.cjs", "next.config.mts", "next.config.cts"]) {
  if (existsSync(join(ROOT, other))) violations.push(`P-2 only next.config.ts may configure Next.js: ${other}`);
}
const nextConfig = (await import(pathToFileURL(join(ROOT, "next.config.ts")).href)).default;
if (typeof nextConfig !== "object" || nextConfig === null || Array.isArray(nextConfig)) {
  violations.push("P-2 next.config.ts must export a plain object, not a function");
} else {
  for (const key of Object.keys(nextConfig).filter((k) => !NEXT_CONFIG_KEYS.includes(k))) {
    violations.push(`P-2 option not allowed in next.config.ts: ${key} (allowed: ${NEXT_CONFIG_KEYS.join(", ")})`);
  }
  if (nextConfig.poweredByHeader !== false) violations.push("P-2 next.config.ts must set poweredByHeader: false");
}

// P-3: only the files below read the environment, each only its own variables (allow-list):
// src/db/client.ts the database address, src/modules/protection/api.ts the ALTCHA key (plan phase 5, T6).
// Everywhere else in src/ the identifiers `process`, `globalThis` and `global` are not allowed at all,
// which catches the usual spellings (process["env"], const { env } = process, globalThis["pro" + "cess"]).
// Heuristic, not proof: a deliberate trick (e.g. eval) can still get around a text check; review covers that.
// NEXT_PUBLIC_* would be copied into the JavaScript sent to every visitor.
const ENV_READERS = {
  "src/db/client.ts": ["DATABASE_URL"],
  "src/modules/protection/api.ts": ["ALTCHA_HMAC_KEY"],
};
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
for (const file of walk(join(ROOT, "src")).filter((f) => /\.[cm]?[jt]sx?$/.test(f))) {
  const rel = relative(ROOT, file).split(sep).join("/");
  const code = readFileSync(file, "utf8");
  if (/NEXT_PUBLIC_/.test(code)) violations.push(`P-3 NEXT_PUBLIC_ variables are not allowed: ${rel}`);
  if (/import\.meta\.env/.test(code)) violations.push(`P-3 import.meta.env is not allowed: ${rel}`);
  if (/\b(globalThis|global)\b/.test(code)) violations.push(`P-3 globalThis and global are not allowed: ${rel}`);
  const allowed = ENV_READERS[rel];
  if (!allowed) {
    if (/\bprocess\b/.test(code)) violations.push(`P-3 only ${Object.keys(ENV_READERS).join(" and ")} may use process: ${rel}`);
    continue;
  }
  const uses = [...code.matchAll(/\bprocess\b(\.env\.(\w+))?/g)];
  for (const use of uses) {
    if (!use[2]) violations.push(`P-3 process must be used only as process.env.NAME: ${rel}`);
    else if (!allowed.includes(use[2])) violations.push(`P-3 environment variable not allowed: ${use[2]} (allowed here: ${allowed.join(", ")}) in ${rel}`);
  }
}

// P-5: public/ is served to everyone as is; it may contain only files on this list.
const PUBLIC_FILES = [];
if (existsSync(join(ROOT, "public"))) {
  for (const file of walk(join(ROOT, "public"))) {
    const rel = relative(ROOT, file).split(sep).join("/");
    if (!PUBLIC_FILES.includes(rel)) violations.push(`P-5 file not allowed in public/: ${rel}`);
  }
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  console.error(`\nx ${violations.length} public exposure violation(s). See docs/architecture.md.`);
  process.exit(1);
}
console.log("✔ public config ok");
