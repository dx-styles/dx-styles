import { describe, expect, it } from "bun:test";

import * as root from "../src/index";
import * as testSupport from "../src/test-support";

/**
 * Keeps `dx-styles/test-support` a drop-in replacement for the root entry:
 * every value the root exports exists in `test-support` under the same name and
 * of the same kind, and the APIs that both entries implement behave alike.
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
});

/**
 * A selection resolves the same way in both entries (design of recipe variants,
 * "Selections at run time"): `undefined` or a missing key takes the default, a
 * declared value its class, a string the axis does not declare and `null` select
 * nothing and no default, and a finite number selects the class of its string
 * but matches no compound variant.
 */
const recipeStyles = {
  base: { display: "flex" },
  sizeSm: { padding: 1 },
  size2: { padding: 2 },
  toneAccent: { color: "red" },
  compoundSmAccent: { fontWeight: 600 },
  compound2Accent: { fontWeight: 700 },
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
    entries: ["base", "sizeSm", "toneAccent", "compoundSmAccent"],
    name: "an undefined value",
    selection: { size: undefined, tone: "accent" },
  },
  {
    entries: ["base", "size2", "toneAccent", "compound2Accent"],
    name: "declared values",
    selection: { size: "2", tone: "accent" },
  },
  { entries: ["base"], name: "an undeclared string", selection: { size: "xl" } },
  {
    entries: ["base", "size2", "toneAccent"],
    name: "a finite number",
    selection: { size: 2, tone: "accent" },
  },
  { entries: ["base"], name: "null", selection: { size: null } },
];

function createParityRecipe(entry: Entry) {
  return entry.recipe({
    base: recipeStyles.base,
    variants: {
      size: { sm: recipeStyles.sizeSm, "2": recipeStyles.size2 },
      tone: { accent: recipeStyles.toneAccent },
    },
    defaultVariants: { size: "sm" },
    compoundVariants: [
      { size: "sm", tone: "accent", css: recipeStyles.compoundSmAccent },
      { size: "2", tone: "accent", css: recipeStyles.compound2Accent },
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
      tone: { accent: { root: recipeStyles.toneAccent, label: {} } },
    },
    defaultVariants: { size: "sm" },
    compoundVariants: [
      { size: "sm", tone: "accent", css: { root: recipeStyles.compoundSmAccent } },
      { size: "2", tone: "accent", css: { root: recipeStyles.compound2Accent } },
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

describe("private variables", () => {
  for (const [entryName, entry] of entries) {
    it(`declare and read a handle in ${entryName}`, () => {
      const handle = entry.createVar();

      expect(handle).toMatch(/^var\(--[a-z0-9-]+\)$/u);
      expect(entry.setVar(handle, "1px")).toEqual({ [entry.varName(handle)]: "1px" });
      expect(entry.setVar("var(--a)", "1px")).toEqual({ "--a": "1px" });
      expect(entry.varName("var(--a)")).toBe("--a");
      expect(() => entry.varName("var(--a, 4px)")).toThrow(
        'dx-styles varName() expects a createVar() handle, received "var(--a, 4px)".',
      );
    });
  }

  it("never give one name to handles of the two entries", () => {
    expect(root.createVar()).not.toBe(testSupport.createVar());
  });
});
