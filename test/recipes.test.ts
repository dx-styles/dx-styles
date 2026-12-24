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

describe("a recipe of the package that a call reads during the build", () => {
  const recipes = `const { root } = defineParts("acme-button", { root: {} });
export const button = recipe({ part: root, variants: { size: { sm: { gap: 1 } } }, variantAttributes: true });
export const card = slotRecipe({ slots: ["root"], base: { root: { color: "red" } } });
`;
  const imports =
    "createRecipeStyleHandles, createSlotRecipeStyleHandles, css, defineParts, recipe, slotRecipe, splitRecipeProps, splitSlotRecipeProps, variantAttributes";
  const directory = join(projectRoot, ".tmp", "recipes-during-the-build");
  const noClasses = (call: string) =>
    `dx-styles ${call}() has no classes yet while a build runs the code of its package. Put the call that reads the recipe, such as splitRecipeProps(), into a function, such as the component. To share a style with css(), declare it with css() and pass it to both.`;

  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, "recipes.ts"),
    `import { defineParts, recipe, slotRecipe } from "dx-styles";\n${recipes}`,
  );

  for (const [place, declared] of [
    ["the module that declares it", recipes],
    ["another module", 'import { button, card } from "./recipes.ts";\n'],
  ] as const) {
    const build = (code: string, strategy: "execute" | "hybrid") =>
      transformStyles(
        `import { ${imports} } from "dx-styles";\n${declared}export const plain = css({ color: "red" });\n${code}`,
        join(directory, "uses.ts"),
        { pluginOptions: { eval: { strategy } } },
      );

    for (const [call, declaration] of [
      ['splitRecipeProps(button, { size: "sm" })', "recipe"],
      ["splitSlotRecipeProps(card, {})", "slotRecipe"],
      ['variantAttributes(button, { size: "sm" })', "recipe"],
      ["createRecipeStyleHandles(button)", "recipe"],
      ["createSlotRecipeStyleHandles(card)", "slotRecipe"],
    ] as const) {
      it(`cannot give ${call} in ${place}`, async () => {
        expect(await errorOf(() => build(`export const value = ${call};`, "execute"))).toContain(
          noClasses(declaration),
        );
        // In a function the call runs with the built code.
        await build(`export const read = () => ${call};`, "execute");
      });
    }

    it(`cannot give handles to css() in ${place}`, async () => {
      const wide = "export const wide = css(createRecipeStyleHandles(button).base, { gap: 2 });";

      expect(await errorOf(() => build(wide, "hybrid"))).toContain(noClasses("recipe"));
    });
  }

  it("shares a css() style with css()", async () => {
    const { cssText } = await transformStyles(
      `import { css, recipe } from "dx-styles";
const shared = css({ color: "red" });
export const button = recipe({ base: shared });
export const wide = css(shared, { gap: 2 });`,
      join(directory, "shared.ts"),
      { pluginOptions: { eval: { strategy: "execute" } } },
    );

    expect(cssText).toMatch(/wide[^{]*\{color:red;gap:2px;\}/u);
  });

  it("still names a value that is no recipe", async () => {
    expect(
      await errorOf(() =>
        transformStyles(
          'import { css, splitRecipeProps } from "dx-styles";\nexport const value = splitRecipeProps(css({ color: "red" }), {});',
          join(directory, "no-recipe.ts"),
          { pluginOptions: { eval: { strategy: "execute" } } },
        ),
      ),
    ).toContain("dx-styles splitRecipeProps() requires a dx-styles recipe.");
  });
});
