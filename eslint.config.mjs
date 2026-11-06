import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Architecture rules S-4..S-9, see docs/architecture.md.
// ESLint replaces rule options per matching block, so every block lists BASE + its own selectors.
const CZECH_LETTERS = "/[áčďéěíňóřšťúůýž]/i";
const BASE = [
  { selector: "ExportAllDeclaration", message: "Use explicit exports in modules (S-4)." },
  { selector: "ImportExpression", message: "Dynamic import() is not allowed in modules (S-4)." },
  {
    selector: `Literal[value=${CZECH_LETTERS}], TemplateElement[value.raw=${CZECH_LETTERS}]`,
    message: "User-facing texts belong to src/texts/cs.ts; modules return codes (S-8).",
  },
];
const INDEX_ONLY_REEXPORTS = {
  selector: "Program > :not(ExportNamedDeclaration[source.value=/^\\.\\/(api|contracts)$/])",
  message: 'index.ts may only contain `export { … } from "./api" | "./contracts"` (S-5).',
};
const CONTRACTS_NO_LOGIC = {
  selector: "FunctionDeclaration, FunctionExpression, ArrowFunctionExpression, ClassDeclaration",
  message: "contracts.ts may contain only schemas, constants and types (S-6).",
};
const DOMAIN_DETERMINISTIC = [
  {
    selector:
      "CallExpression[callee.object.name='Date'][callee.property.name='now'], NewExpression[callee.name='Date'][arguments.length=0], CallExpression[callee.object.name='Math'][callee.property.name='random']",
    message: "Domain must not read the clock or randomness; pass them as inputs (S-7).",
  },
  {
    selector: "Program > VariableDeclaration[kind='let'], Program > VariableDeclaration[kind='var']",
    message: "Domain must not keep module-level mutable state (S-7).",
  },
];
const API_SERVER_ONLY = {
  selector: "Program:not(:has(ImportDeclaration[source.value='server-only']))",
  message: 'api.ts must contain `import "server-only"` (S-9).',
};
const NO_REEXPORTS = {
  selector: "ExportNamedDeclaration[source]",
  message: "api.ts and db/repository.ts define their own operations, they must not re-export other files (S-9).",
};

const restrict = (files, extra, ignores) => ({
  files,
  ...(ignores ? { ignores } : {}),
  rules: { "no-restricted-syntax": ["error", ...BASE, ...extra] },
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  restrict(["src/modules/**/*.ts"], []),
  // S-11: eslint-disable comments must not switch the rules above off inside modules.
  { files: ["src/modules/**/*.ts"], linterOptions: { noInlineConfig: true } },
  restrict(["src/modules/*/index.ts"], [INDEX_ONLY_REEXPORTS]),
  restrict(["src/modules/*/contracts.ts"], [CONTRACTS_NO_LOGIC]),
  restrict(["src/modules/*/domain/**/*.ts"], DOMAIN_DETERMINISTIC, ["src/modules/*/domain/**/*.test.ts"]),
  restrict(["src/modules/*/api.ts"], [API_SERVER_ONLY, NO_REEXPORTS]),
  restrict(["src/modules/*/db/repository.ts"], [NO_REEXPORTS]),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Sandboxes of tests/architecture (intentional violations, exist only during the test run):
    ".arch-sandbox/**",
  ]),
]);

export default eslintConfig;
