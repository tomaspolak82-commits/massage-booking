// Architecture rules, see docs/architecture.md (rules A-*). Folder and file shape: scripts/check-structure.mjs (rules S-*).
const DB_LIBS = "(^|/)node_modules/(drizzle-orm|drizzle-kit|pg|postgres|@neondatabase|@vercel/functions/db-connections)/";
const FRAMEWORK_LIBS = "(^|/)node_modules/(next|react|react-dom|@next)/";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "A-1-app-uses-module-index-only",
      comment: "src/app may import a module only via src/modules/<name>/index.ts",
      severity: "error",
      from: { path: "^src/app/" },
      to: { path: "^src/modules/[^/]+/", pathNot: "^src/modules/[^/]+/index\\.ts$" },
    },
    {
      name: "A-2-app-does-not-touch-database",
      comment: "src/app must not import the database layer or database libraries",
      severity: "error",
      from: { path: "^src/app/", pathNot: "^src/app/api/health/route\\.ts$" },
      to: { path: ["^src/db/", DB_LIBS] },
    },
    {
      name: "A-16-health-route-uses-db-health-only",
      comment: "the only allowed exception to A-2/A-7: the health route may import src/db/health.ts and nothing else from src/db",
      severity: "error",
      from: { path: "^src/app/api/health/route\\.ts$" },
      to: { path: ["^src/db/", DB_LIBS], pathNot: "^src/db/health\\.ts$" },
    },
    {
      name: "A-3-module-uses-other-modules-index-only",
      comment: "a module may import another module only via its index.ts",
      severity: "error",
      from: { path: "^src/modules/([^/]+)/" },
      to: {
        path: "^src/modules/([^/]+)/",
        pathNot: ["^src/modules/$1/", "^src/modules/[^/]+/index\\.ts$"],
      },
    },
    {
      name: "A-4-domain-imports-own-domain-only",
      comment: "domain code may import only domain code of the same module (allow-list)",
      severity: "error",
      from: { path: "^src/modules/([^/]+)/domain/", pathNot: "\\.test\\.ts$" },
      to: { pathNot: ["^src/modules/$1/domain/", "^src/shared/result\\.ts$"] },
    },
    {
      name: "A-17-domain-tests-import-own-domain-and-vitest-only",
      comment: "tests of business rules need neither the database nor Next.js: own domain code and vitest only (allow-list)",
      severity: "error",
      from: { path: "^src/modules/([^/]+)/domain/.+\\.test\\.ts$" },
      to: { pathNot: ["^src/modules/$1/domain/", "(^|/)node_modules/vitest/"] },
    },
    {
      name: "A-5-modules-do-not-depend-on-framework",
      comment: "modules must not depend on Next.js or React",
      severity: "error",
      from: { path: "^src/modules/" },
      to: { path: FRAMEWORK_LIBS },
    },
    {
      name: "A-6-no-circular",
      comment: "circular dependencies mean module boundaries do not exist",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "A-7-db-only-from-module-db-layer",
      comment:
        "src/db and database libraries may be imported only by src/modules/<name>/db/ (and src/db itself); " +
        "tests and scripts work with the database directly (tests/integration/support.ts may not, A-21)",
      severity: "error",
      from: {
        pathNot: [
          "^src/modules/[^/]+/db/",
          "^src/db/",
          "^src/app/api/health/route\\.ts$",
          "^src/modules/[^/]+/api\\.ts$",
          "^(tests|scripts)/",
        ],
      },
      to: { path: ["^src/db/", DB_LIBS] },
    },
    {
      name: "A-18-api-takes-only-the-tx-type-from-db",
      comment: "api.ts may take nothing from src/db and database libraries except src/db/transaction.ts (to pass a transaction on)",
      severity: "error",
      from: { path: "^src/modules/[^/]+/api\\.ts$" },
      to: { path: ["^src/db/", DB_LIBS], pathNot: "^src/db/transaction\\.ts$" },
    },
    {
      name: "A-18-api-imports-tx-as-type-only",
      comment: "api.ts imports src/db/transaction.ts only as a type (import type { Tx }): it passes a transaction on, never runs queries",
      severity: "error",
      from: { path: "^src/modules/[^/]+/api\\.ts$" },
      to: { path: "^src/db/transaction\\.ts$", dependencyTypesNot: ["type-only"] },
    },
    {
      name: "A-19-shared-is-a-leaf",
      comment: "src/shared (Result type, technical log) imports only src/shared and Node.js built-ins",
      severity: "error",
      from: { path: "^src/shared/", pathNot: "\\.test\\.ts$" },
      to: { pathNot: "^src/shared/", dependencyTypesNot: ["core"] },
    },
    {
      name: "A-19-shared-tests-import-shared-and-vitest-only",
      comment: "tests in src/shared import only src/shared and vitest",
      severity: "error",
      from: { path: "^src/shared/.+\\.test\\.ts$" },
      to: { pathNot: ["^src/shared/", "(^|/)node_modules/vitest/"] },
    },
    {
      name: "A-20-altcha-server-part-only-in-protection-api",
      comment: "in src, the ALTCHA server library (altcha/lib) may be imported only by src/modules/protection/api.ts (plan phase 5, T6; tests may use it, question 60)",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/modules/protection/api\\.ts$" },
      to: { path: "(^|/)node_modules/altcha/dist/lib/" },
    },
    {
      name: "A-20-altcha-widget-only-in-booking-widget",
      comment: "in src, the ALTCHA widget (the rest of the altcha package) may be imported only by src/app/altcha-widget.tsx",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/app/altcha-widget\\.tsx$" },
      to: { path: "(^|/)node_modules/altcha/", pathNot: "(^|/)node_modules/altcha/dist/lib/" },
    },
    {
      name: "A-21-test-support-imports-node-and-altcha-lib-only",
      comment: "tests/integration/support.ts imports only Node.js built-ins and altcha/lib (question 60)",
      severity: "error",
      from: { path: "^tests/integration/support\\.ts$" },
      to: { pathNot: "(^|/)node_modules/altcha/dist/lib/", dependencyTypesNot: ["core"] },
    },
    {
      name: "A-21-test-support-only-for-integration-tests",
      comment: "tests/integration/support.ts may be imported only by tests/integration/*.test.ts (question 60)",
      severity: "error",
      from: { pathNot: "^tests/integration/[^/]+\\.test\\.ts$" },
      to: { path: "^tests/integration/support\\.ts$" },
    },
    {
      name: "A-8-index-reexports-api-and-contracts-only",
      comment: "index.ts may import only ./api.ts and ./contracts.ts of its own module",
      severity: "error",
      from: { path: "^src/modules/([^/]+)/index\\.ts$" },
      to: { pathNot: ["^src/modules/$1/api\\.ts$", "^src/modules/$1/contracts\\.ts$"] },
    },
    {
      name: "A-9-contracts-are-pure",
      comment: "contracts.ts may import only zod",
      severity: "error",
      from: { path: "^src/modules/[^/]+/contracts\\.ts$" },
      to: { pathNot: "(^|/)node_modules/zod/" },
    },
    {
      name: "A-10-modules-return-codes-not-texts",
      comment: "modules return error codes; user-facing texts are resolved in src/app only",
      severity: "error",
      from: { path: "^src/modules/" },
      to: { path: "^src/texts/" },
    },
    {
      name: "A-12-src-imports-only-src-and-packages",
      comment: "code in src may import only src, installed packages and nothing outside (no bridges in the project root)",
      severity: "error",
      from: { path: "^src/" },
      to: { pathNot: ["^src/", "(^|/)node_modules/"], dependencyTypesNot: ["core"] },
    },
    {
      name: "A-13-only-app-imports-app",
      comment: "modules, db and texts must not import src/app (no framework helpers through the back door)",
      severity: "error",
      from: { path: "^src/(modules|db|texts)/" },
      to: { path: "^src/app/" },
    },
    {
      name: "A-14-db-does-not-import-modules-or-texts",
      comment: "src/db is infrastructure: it must not import modules or texts",
      severity: "error",
      from: { path: "^src/db/" },
      to: { path: "^src/(modules|texts)/" },
    },
    {
      name: "A-15-texts-are-a-leaf",
      comment: "src/texts is pure data: it must not import anything",
      severity: "error",
      from: { path: "^src/texts/" },
      to: {},
    },
    {
      name: "A-11-no-unresolvable-imports",
      comment: "every import must resolve, otherwise the rules above cannot see it",
      severity: "error",
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    // Read "exports" of package.json like Node.js and Next.js do; without it "altcha/lib" (an exports subpath)
    // cannot be resolved and A-20 could not see it (dependency-cruiser options reference, via Context7 2026-11-08).
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default"] },
  },
};
