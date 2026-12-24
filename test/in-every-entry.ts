import { expect, it } from "bun:test";
import { join } from "node:path";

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
  "createTheme",
  "createTokenContract",
  "createVar",
  "css",
  "defineParts",
  "emptyValue",
  "fallbackVar",
  "keyframes",
  "recipe",
  "setVar",
  "slotRecipe",
] as const;

export const runtimeEntries = [
  ["dx-styles", root],
  ["dx-styles/test-support", testSupport],
] as const;

/** A contract that an expression may name: a build of `createGlobalTheme()` takes no other expression. */
const contract = 'const contract = { bg: "var(--acme-bg)", space: { 2: "var(--acme-space-2)" } };';

let fileIndex = 0;

/** Builds a module that exports the expression as `value`. */
export function buildExpression(expression: string, options: StyleTransformOptions = {}) {
  fileIndex += 1;
  const used = names.filter((name) => expression.includes(name));

  return transformStyles(
    [
      `import { ${used.join(", ")} } from "dx-styles";`,
      ...(/\bcontract\b/u.test(expression) ? [contract] : []),
      `export const value = ${expression};`,
    ].join("\n"),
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
  const evaluate = new Function(...names, `${contract} return ${expression};`) as (
    ...values: readonly unknown[]
  ) => unknown;
  return evaluate(...names.map((name) => entry[name]));
}

/** Declares that an expression fails with a message, in a build of each output and without the plugin. */
export function itFails(expression: string, message: string): void {
  it(`${expression} fails`, async () => {
    for (const output of ["semantic", "atomic"] as const) {
      expect(
        await errorOf(() => buildExpression(expression, { dxStyles: { output } })),
        output,
      ).toContain(message);
    }

    for (const [entryName, entry] of runtimeEntries) {
      expect(() => runExpression(expression, entry), entryName).toThrow(message);
    }
  });
}
