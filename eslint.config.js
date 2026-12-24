import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

const typedTypeScriptConfigs = tseslint.configs.recommendedTypeChecked.map((config) => ({
  ...config,
  files: ["**/*.{ts,tsx}"],
}));

export default defineConfig([
  globalIgnores([
    ".changeset",
    ".git",
    ".tmp",
    "apps/site/dist",
    "dist",
    "examples",
    "node_modules",
    "coverage",
    "preeval-runtime.d.ts",
    "preeval-runtime.js",
    "processors/*.d.ts",
    "processors/*.js",
    "src/contract-core.d.ts",
    "src/contract-core.js",
    "src/parts-core.d.ts",
    "src/parts-core.js",
    "src/style-handle-contract.d.ts",
    "src/style-handle-contract.js",
    "src/theme-core.d.ts",
    "src/theme-core.js",
    "style-primitives.d.ts",
    "style-primitives.js",
    // Applications with their own toolchain: the pipeline suite builds them.
    "test/fixtures/next-app",
    "test/fixtures/next-example-route",
    "test/fixtures/vite-ssr",
    // Fixtures of the consumer harness: the harness builds, type-checks and runs
    // them with the tools of each consumer setup.
    "test/consumer-harness/",
    // Sources that the cases copy into folders of their own and compile there:
    // the libraries and applications of the framework fixtures, the applications
    // of the host rows, the cells of the contract and cross-copy types, and the
    // kits of the default salt.
    "test/frameworks/*/*/",
    "test/hosts/.tmp",
    "test/hosts/apps",
    "test/hosts/node_modules",
    "test/fixtures/contract-library",
    "test/fixtures/contract-types",
    "test/fixtures/cross-copy-types",
    "test/fixtures/salt-kits",
  ]),
  js.configs.recommended,
  ...typedTypeScriptConfigs,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      parser: tseslint.parser,
      ecmaVersion: 2023,
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parserOptions: {
        project: ["./tsconfig.eslint.json"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      "@typescript-eslint": tseslint.plugin,
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/no-unnecessary-type-assertion": "warn",
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        {
          allowBoolean: true,
          allowNumber: true,
        },
      ],
    },
  },
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.node,
    },
  },
]);
