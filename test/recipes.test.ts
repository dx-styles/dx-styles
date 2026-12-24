import { describe, expect, it } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { buildExpression, itFails, runExpression, runtimeEntries } from "./in-every-entry";
import { errorOf, projectRoot, transformStyles } from "./wyw-transform";

/**
 * The keys of the configs of `recipe()` and `slotRecipe()`: an unknown one gives
 * one message in every entry.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

const unknownKey = (call: string, key: string, known: string) =>
  `dx-styles ${call} has an unknown key "${key}". Known keys: ${known}. Remove or correct the key.`;

describe("the config of recipe()", () => {
  const known = "part, base, variants, compoundVariants, defaultVariants, variantAttributes";

  itFails(
    'recipe({ base: { color: "red" }, defaultVariant: {} })',
    unknownKey("recipe()", "defaultVariant", known),
  );
  itFails(
    "recipe({ base: {}, defaultVariant: undefined })",
    unknownKey("recipe()", "defaultVariant", known),
  );
  itFails('recipe({ slots: ["root"], base: {} })', unknownKey("recipe()", "slots", known));
  itFails("recipe({ __base: {} })", unknownKey("recipe()", "__base", known));
});

describe("the config of slotRecipe()", () => {
  const known = "parts, slots, base, variants, compoundVariants, defaultVariants, variantAttributes";

  itFails(
    'slotRecipe({ slots: ["root"], compoundVariant: [] })',
    unknownKey("slotRecipe()", "compoundVariant", known),
  );
  itFails(
    'slotRecipe({ slots: ["root"], compoundVariant: undefined })',
    unknownKey("slotRecipe()", "compoundVariant", known),
  );
  itFails(
    'slotRecipe({ slot: ["root"], base: { root: {} } })',
    unknownKey("slotRecipe()", "slot", known),
  );
});

describe("a known key that is undefined, and the mark of a compiled module", () => {
  const rest =
    "base: undefined, variants: undefined, compoundVariants: undefined, defaultVariants: undefined";

  for (const [expression, classes] of [
    [`recipe({ ${rest} })`, ""],
    [`slotRecipe({ slots: ["root"], ${rest} })`, { root: "" }],
    // The loose mode of Babel makes this key one that a spread copies.
    ["recipe({ __esModule: true })", ""],
    ['slotRecipe({ __esModule: true, slots: ["root"] })', { root: "" }],
  ] as const) {
    it(`${expression} builds and runs`, async () => {
      expect((await buildExpression(expression)).code).toContain("createRuntime");

      for (const [entryName, entry] of runtimeEntries) {
        const select = runExpression(expression, entry) as () => unknown;
        expect(select(), entryName).toEqual(classes);
      }
    });
  }
});

describe("a config that is a whole module", () => {
  /** Builds a recipe over a module that calls `css()`, to which WyW adds the export `__wywPreval`. */
  async function build(call: "recipe" | "slotRecipe", styles: string, config: string) {
    const root = join(projectRoot, ".tmp", "recipes");
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, `${call}-styles.js`), `import { css } from "dx-styles";\n${styles}`);

    const { code, cssText } = await transformStyles(
      [
        `import { ${call} } from "dx-styles";`,
        `import * as config from "./${call}-styles.js";`,
        `export const value = ${call}(${config});`,
      ].join("\n"),
      join(root, `${call}.ts`),
      { root },
    );
    return { code, cssText };
  }

  for (const [call, styles, picked] of [
    [
      "recipe",
      'export const base = css({ color: "red" });\nexport const variants = { size: { sm: { gap: 1 } } };',
      "{ base: config.base, variants: config.variants }",
    ],
    [
      "slotRecipe",
      'export const slots = ["root"];\nexport const base = { root: css({ color: "red" }) };',
      "{ slots: config.slots, base: config.base }",
    ],
  ] as const) {
    it(`builds in ${call}() as its exports do`, async () => {
      const expected = await build(call, styles, picked);
      expect(expected.cssText).toContain("color:red");

      for (const config of ["config", "{ ...config }"]) {
        expect(await build(call, styles, config), config).toEqual(expected);
      }
    });

    it(`fails in ${call}() with an unknown export`, async () => {
      const wrong = `${styles}\nexport const defaultVariant = {};`;

      expect(await errorOf(() => build(call, wrong, "config"))).toContain(
        `dx-styles ${call}() has an unknown key "defaultVariant".`,
      );
    });
  }
});
