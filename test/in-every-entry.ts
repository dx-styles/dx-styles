import { expect, it } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import * as root from "../src/index";
import * as testSupport from "../src/test-support";
import { errorOf, projectRoot, type StyleTransformOptions, transformStyles } from "./wyw-transform";

/**
 * Runs one expression, such as `createTheme(contract, values)`, in a build and
 * without the plugin in `dx-styles` and `dx-styles/test-support`, for calls that
 * must give one result or one message everywhere.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

const names = [
  "assignVars",
  "createGlobalTheme",
  "createStyleHandle",
  "createTheme",
  "createTokenContract",
  "createVar",
  "css",
  "defineParts",
  "emptyValue",
  "extendParts",
  "fallbackVar",
  "keyframes",
  "recipe",
  "setVar",
  "slotRecipe",
  "variantAttributes",
] as const;

export const runtimeEntries = [
  ["dx-styles", root],
  ["dx-styles/test-support", testSupport],
] as const;

/** Constants that an expression may name: a build of some calls takes no other expression in their place. */
const constants = {
  acmeSelect: `defineParts("acme-select", {
    root: {},
    trigger: { states: ["open"], localStates: { size: ["small", "large"] } },
    note: { localStates: { side: ["start", "end"] } },
    label: { className: "AcmeLabel" },
  }, {
    states: {
      busy: { attribute: "aria-busy", value: "true" },
      constructor: true,
      open: { attribute: "data-state", value: "open" },
      side: ["top", "bottom"],
    },
  })`,
  contract: '{ bg: "var(--acme-bg)", space: { 2: "var(--acme-space-2)" } }',
};

/** The declarations of the constants that an expression names. */
const declareConstants = (expression: string) =>
  Object.entries(constants)
    .filter(([name]) => new RegExp(`\\b${name}\\b`, "u").test(expression))
    .map(([name, constant]) => `const ${name} = ${constant};\n`)
    .join("");

let fileIndex = 0;

/** Builds a module that exports the expression as `value`. */
export function buildExpression(expression: string, options: StyleTransformOptions = {}) {
  fileIndex += 1;
  const body = `${declareConstants(expression)}export const value = ${expression};`;
  // A key of a config may have the name of a call.
  const used = names.filter((name) => new RegExp(`\\b${name}\\b(?!:)`, "u").test(body));

  return transformStyles(
    `import { ${used.join(", ")} } from "dx-styles";\n${body}`,
    join(projectRoot, ".tmp", "in-every-entry", `case-${fileIndex}.ts`),
    options,
  );
}

/** Evaluates the expression with the calls of an entry, without the plugin. */
export function runExpression(
  expression: string,
  entry: typeof root | typeof testSupport,
): unknown {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- one source for the build and the run
  const evaluate = new Function(
    ...names,
    `${declareConstants(expression)}return ${expression};`,
  ) as (...values: readonly unknown[]) => unknown;
  return evaluate(...names.map((name) => entry[name]));
}

/** The value of the `export const value` that the build wrote. */
export function readLiteral(code: string): unknown {
  const literal = /(?:^|\n)export const value = (?<text>[^]*?);?\s*$/u.exec(code)?.groups?.text;
  expect(literal, code).toBeDefined();
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the build wrote this literal
  return (new Function(`return ${literal};`) as () => unknown)();
}

/** The definition of the recipe that is the last statement of a built module. */
export function readDefinition<TDefinition = Readonly<Record<string, unknown>>>(
  code: string,
): TDefinition {
  const text = /createRuntime(?:Slot)?Recipe\((?<text>\{[^]*\})\);?\s*$/u.exec(code)?.groups?.text;
  expect(text, code).toBeDefined();
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the build wrote this literal
  return (new Function(`return ${text};`) as () => TDefinition)();
}

/** The value of an expression of parts, which is the same literal in a build and in every entry. */
export async function valueOf(expression: string): Promise<unknown> {
  const { code, cssText } = await buildExpression(expression);
  const value = readLiteral(code);

  expect(cssText).toBe("");
  // A build under `eval.strategy: "static"` reads neither.
  expect(code).not.toMatch(/undefined|Object\./u);

  for (const [entryName, entry] of runtimeEntries) {
    expect(runExpression(expression, entry), entryName).toStrictEqual(value);
  }

  return value;
}

let packageIndex = 0;

/**
 * Builds a module in a folder of its own. `files` holds what it imports by the path in
 * `node_modules`: of a package `acme/index.js`, of a module beside it `../parts.ts`.
 */
export function buildModule(
  source: string,
  strategy: "hybrid" | "static",
  files: Readonly<Record<string, string>> = {},
  options: StyleTransformOptions = {},
) {
  packageIndex += 1;
  const root = join(projectRoot, ".tmp", "modules", `case-${packageIndex}`);
  // An evaluation in Node starts in this folder.
  mkdirSync(root, { recursive: true });

  for (const [path, text] of Object.entries(files)) {
    const file = join(root, "node_modules", path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }

  return transformStyles(source, join(root, "module.ts"), {
    ...options,
    pluginOptions: { eval: { strategy } },
    root,
  });
}

/**
 * Declares that an expression fails with a message, in a build of each output and without the
 * plugin. Only a build knows the name of a style, and `complete-styles.test.ts` covers it.
 */
export function itFails(expression: string, message: string): void {
  it(`${expression} fails`, async () => {
    for (const output of ["semantic", "atomic"] as const) {
      const error = await errorOf(() => buildExpression(expression, { dxStyles: { output } }));
      expect(error.replace(/(css|ecipe)\(\) "value"/u, "$1()"), output).toContain(message);
    }

    for (const [entryName, entry] of runtimeEntries) {
      expect(() => runExpression(expression, entry), entryName).toThrow(message);
    }
  });
}
