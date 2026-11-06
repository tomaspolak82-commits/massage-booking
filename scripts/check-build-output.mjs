// Rule P-4 (build part), see docs/architecture.md. Run after `npm run build`; exits with code 1 on any finding.
// Everything Next.js can serve comes from .next/ (static pages, RSC payloads, scripts). The scan looks for
// the real database password and connection strings with credentials, and for published source maps.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = process.cwd();
const NEXT = join(ROOT, ".next");
try {
  process.loadEnvFile(".env.local"); // local runs; CI provides DATABASE_URL directly
} catch {
  // no .env.local
}

if (!existsSync(NEXT)) {
  console.error("P-4 .next/ is missing: run npm run build first");
  process.exit(1);
}
let password;
try {
  password = decodeURIComponent(new URL(process.env.DATABASE_URL ?? "").password) || undefined;
} catch {
  password = undefined;
}
if (!password) {
  console.error("P-4 DATABASE_URL with a password is needed, otherwise the scan cannot look for the real value");
  process.exit(1);
}

const CREDENTIALS_IN_URL = /postgres(ql)?:\/\/[^\s"'/:@]+:[^\s"'/@]+@/i;
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === "cache" && dir === NEXT ? [] : walk(full);
    return [full];
  });
}

const findings = [];
let scanned = 0;
for (const file of walk(NEXT)) {
  const rel = relative(ROOT, file).split(sep).join("/");
  if (rel.startsWith(".next/static/") && rel.endsWith(".map")) findings.push(`P-4 source map would be public: ${rel}`);
  const content = readFileSync(file, "latin1");
  scanned += 1;
  if (content.includes(password)) findings.push(`P-4 database password in build output: ${rel}`);
  if (CREDENTIALS_IN_URL.test(content)) findings.push(`P-4 connection string with credentials in build output: ${rel}`);
}

if (findings.length > 0) {
  console.error(findings.join("\n"));
  console.error(`\nx ${findings.length} finding(s) in ${scanned} files. See docs/architecture.md, rule P-4.`);
  process.exit(1);
}
console.log(`✔ build output ok (${scanned} files, no password, no connection string, no public source maps)`);
