import { describe, expect, it } from "bun:test";
import { join } from "node:path";

import ts from "typescript";

import * as root from "../src/index";
import * as testSupport from "../src/test-support";
import { projectRoot } from "./wyw-transform";

/**
 * Keeps `dx-styles/test-support` a drop-in replacement for the root entry:
 * every value the root exports exists in `test-support` under the same name and
 * of the same kind, every type of the root is there too, and the APIs that both
 * entries implement behave alike.
 */

type Entry = typeof root | typeof testSupport;

const entries: readonly (readonly [string, Entry])[] = [
  ["dx-styles", root],
  ["dx-styles/test-support", testSupport],
];

describe("test-support parity", () => {
  it("exports every value export of the root under the same name and kind", () => {
    const rootExports = Object.keys(root);
    expect(rootExports.length).toBeGreaterThan(0);

    const missing = rootExports.filter(
      (name) =>
        !Object.hasOwn(testSupport, name) ||
        typeof Reflect.get(testSupport, name) !== typeof Reflect.get(root, name),
    );

    expect(missing).toEqual([]);
  });

  // `paths` of a TypeScript config can put the types of this entry in place of those of the root.
  it("exports every type of the root", () => {
    const files = ["index.ts", "test-support.ts"].map((name) =>
      join(projectRoot, "src", name),
    );
    const program = ts.createProgram(files, {
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      noEmit: true,
      target: ts.ScriptTarget.ES2022,
    });
    const checker = program.getTypeChecker();
    const [rootTypes, testSupportTypes] = files.map((file) => {
      const entry = checker.getSymbolAtLocation(program.getSourceFile(file)!)!;
      return checker.getExportsOfModule(entry).map(({ name }) => name);
    });

    expect(rootTypes).toContain("StyleObject");
    expect(
      rootTypes.filter((name) => !testSupportTypes.includes(name)),
    ).toEqual([]);
  });
});

/**
 * A selection resolves the same way in both entries (design of recipe variants,
 * "Selections at run time"): `undefined` or a missing key takes the default, a
 * declared value its class, a string the axis does not declare and `null` select
 * nothing and no default, and a finite number selects the class of its string
 * but matches no compound variant. A list and an object select nothing and no
 * default either, whatever their text.
 */
const recipeStyles = {
  base: { display: "flex" },
  sizeSm: { padding: 1 },
  size2: { padding: 2 },
  toneBrand: { color: "red" },
  compoundSmBrand: { fontWeight: 600 },
  compound2Brand: { fontWeight: 700 },
} as const;

type RecipeEntryName = keyof typeof recipeStyles;

const selectionCases: readonly {
  readonly entries: readonly RecipeEntryName[];
  readonly name: string;
  readonly selection?: Record<string, unknown>;
}[] = [
  { entries: ["base", "sizeSm"], name: "no selection" },
  { entries: ["base", "sizeSm"], name: "an empty selection", selection: {} },
  {
    entries: ["base", "sizeSm", "toneBrand", "compoundSmBrand"],
    name: "an undefined value",
    selection: { size: undefined, tone: "brand" },
  },
  {
    entries: ["base", "size2", "toneBrand", "compound2Brand"],
    name: "declared values",
    selection: { size: "2", tone: "brand" },
  },
  { entries: ["base"], name: "an undeclared string", selection: { size: "xl" } },
  {
    entries: ["base", "size2", "toneBrand"],
    name: "a finite number",
    selection: { size: 2, tone: "brand" },
  },
  { entries: ["base"], name: "null", selection: { size: null } },
  { entries: ["base"], name: "a list of one declared value", selection: { size: ["2"] } },
  {
    entries: ["base", "toneBrand"],
    name: "an object with the text of a declared value",
    selection: { size: { toString: () => "2" }, tone: "brand" },
  },
];

function createParityRecipe(entry: Entry) {
  return entry.recipe({
    base: recipeStyles.base,
    variants: {
      size: { sm: recipeStyles.sizeSm, "2": recipeStyles.size2 },
      tone: { brand: recipeStyles.toneBrand },
    },
    defaultVariants: { size: "sm" },
    compoundVariants: [
      { size: "sm", tone: "brand", css: recipeStyles.compoundSmBrand },
      { size: "2", tone: "brand", css: recipeStyles.compound2Brand },
    ],
  });
}

function createParitySlotRecipe(entry: Entry) {
  return entry.slotRecipe({
    slots: ["root", "label"],
    base: { root: recipeStyles.base, label: {} },
    variants: {
      size: {
        sm: { root: recipeStyles.sizeSm, label: {} },
        "2": { root: recipeStyles.size2, label: {} },
      },
      tone: { brand: { root: recipeStyles.toneBrand, label: {} } },
    },
    defaultVariants: { size: "sm" },
    compoundVariants: [
      { size: "sm", tone: "brand", css: { root: recipeStyles.compoundSmBrand } },
      { size: "2", tone: "brand", css: { root: recipeStyles.compound2Brand } },
    ],
  });
}

function expectedClassNames(entry: Entry, names: readonly RecipeEntryName[]): string {
  return names.map((name) => entry.css(recipeStyles[name])).join(" ");
}

describe("recipe selections", () => {
  for (const [entryName, entry] of entries) {
    const recipe = createParityRecipe(entry) as (selection?: Record<string, unknown>) => string;
    const slotRecipe = createParitySlotRecipe(entry) as (
      selection?: Record<string, unknown>,
    ) => Record<"label" | "root", string>;

    for (const selectionCase of selectionCases) {
      it(`select the same entries for ${selectionCase.name} in ${entryName}`, () => {
        const expected = expectedClassNames(entry, selectionCase.entries);

        expect(recipe(selectionCase.selection)).toBe(expected);
        expect(slotRecipe(selectionCase.selection).root).toBe(expected);
      });
    }
  }

  it("give the same class names in both entries", () => {
    const rootRecipe = createParityRecipe(root) as (selection?: Record<string, unknown>) => string;
    const testRecipe = createParityRecipe(testSupport) as (
      selection?: Record<string, unknown>,
    ) => string;

    for (const selectionCase of selectionCases) {
      expect(testRecipe(selectionCase.selection), selectionCase.name).toBe(
        rootRecipe(selectionCase.selection),
      );
    }
  });
});

describe("a variant with the name null", () => {
  for (const [entryName, entry] of entries) {
    it(`is selected by null and not by a list in ${entryName}`, () => {
      const recipe = entry.recipe({ variants: { align: { null: { color: "red" } } } }) as (
        selection: Record<string, unknown>,
      ) => string;

      expect(recipe({ align: null })).toBe(entry.css({ color: "red" }));
      expect(recipe({ align: ["null"] })).toBe("");
      expect(recipe({ align: ["start"] })).toBe("");
    });
  }
});

describe("private variables", () => {
  for (const [entryName, entry] of entries) {
    it(`declare and read a handle in ${entryName}`, () => {
      const handle = entry.createVar();

      expect(handle).toMatch(/^var\(--[a-z0-9-]+\)$/u);
      expect(entry.setVar(handle, "1px")).toEqual({ [entry.varName(handle)]: "1px" });
      expect(entry.setVar("var(--a)", "1px")).toEqual({ "--a": "1px" });
      expect(entry.varName("var(--a)")).toBe("--a");
      expect(entry.varName("var(--a, 4px)")).toBe("--a");
      expect(() => entry.varName("--a")).toThrow(
        'dx-styles varName() argument is "--a", which is not one var() reference.',
      );
    });
  }

  it("never give one name to handles of the two entries", () => {
    expect(root.createVar()).not.toBe(testSupport.createVar());
  });
});

describe("the classes of style handles", () => {
  for (const [entryName, entry] of entries) {
    it(`stay in css() and in recipes of ${entryName}, before the hashed class`, () => {
      const handle = entry.createStyleHandle("acme-chip");
      const red = entry.css(handle, { color: "red" });
      const chip = entry.recipe({
        base: red,
        variants: { tone: { red: entry.createStyleHandle("acme-chip-red") } },
        compoundVariants: [{ tone: "red", css: entry.createStyleHandle("acme-chip-both") }],
      });
      const chips = entry.slotRecipe({ slots: ["root"], base: { root: red } });

      expect(String(red)).toBe("acme-chip dxs_v5o77g");
      expect(String(entry.css(handle))).toBe("acme-chip");
      expect(entry.css(red, { color: "blue" })).toBe(entry.css(handle, { color: "blue" }));
      expect(chip({ tone: "red" })).toBe("acme-chip dxs_v5o77g acme-chip-red acme-chip-both");
      expect(chips().root).toBe("acme-chip dxs_v5o77g");
    });
  }

  it("give their styles to resolveStyle()", () => {
    const { createRecipeStyleHandles, createStyleHandle, css, recipe, resolveStyle } = testSupport;
    const named = createStyleHandle("acme-chip");
    const { root } = createRecipeStyleHandles(recipe({ base: { color: "red" } }));

    expect(resolveStyle(css(named))).toEqual({});
    expect(resolveStyle(css(named, { gap: "4px" }))).toEqual({ gap: "4px" });
    expect(resolveStyle(css(root, { gap: "4px" }))).toEqual({ color: "red", gap: "4px" });
  });

  it("resolveStyle() names a class that is not theirs", () => {
    const { createTheme, css, resolveStyle, slotRecipe } = testSupport;
    const card = css({ color: "red" });
    const field = slotRecipe({ slots: ["label", "root"], base: { root: { color: "red" } } });
    const message = (className: string) =>
      `dx-styles resolveStyle() does not know the class ${JSON.stringify(className)}. It reads the classes that css(), recipe() and slotRecipe() return without the plugin. Take out every other class, such as that of a theme.`;
    const theme = createTheme({ bg: "var(--acme-bg)" }, { bg: "white" });

    for (const [classNames, unknown] of [
      ["acme-dark", "acme-dark"],
      [theme, theme],
      [`${card} acme-layout`, "acme-layout"],
      [`  acme-layout\n${card} acme-other`, "acme-layout"],
    ]) {
      expect(() => resolveStyle(classNames)).toThrow(message(unknown));
    }
    expect(() => resolveStyle(field().label)).toThrow(
      "dx-styles resolveStyle() got no class. recipe() and slotRecipe() return an empty string where no style applies.",
    );
    expect(resolveStyle(`  ${card}\n`)).toEqual({ color: "red" });
  });
});
