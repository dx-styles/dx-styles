import { describe, expect, test } from "vitest";

import {
  directionForm,
  hasPickerRuleInSupports,
  pseudoElementProblems,
  readRules,
  recipeOrderProblems,
  sideForm,
} from "./css-rows";

const recipeParts = {
  base: "__base",
  axes: ["__size-sm"],
  compound: "__compound-0",
} as const;

describe("the rows read rules, not text", () => {
  test("separate thumb rules pass, with minified colors and a repeated block", () => {
    const css =
      ".r_1::-webkit-slider-thumb{color:#010203}.r_1::-moz-range-thumb{color:#010203}" +
      ".r_1::-webkit-slider-thumb{color:rgb(1 2 3)}.r_1::-moz-range-thumb{color:rgb(1,2,3)}";
    expect(
      pseudoElementProblems(readRules([css]), "r_", "rgb(1, 2, 3)"),
    ).toEqual([]);
  });

  test("thumbs merged into one selector list fail", () => {
    const css =
      ".r_1::-webkit-slider-thumb,.r_1::-moz-range-thumb{color:#010203}";
    expect(
      pseudoElementProblems(readRules([css]), "r_", "rgb(1, 2, 3)"),
    ).toEqual([
      "one rule holds both thumbs: .r_1::-webkit-slider-thumb, .r_1::-moz-range-thumb",
    ]);
  });

  test("a thumb without its declaration fails", () => {
    const css = ".r_1::-webkit-slider-thumb{color:#010203}";
    expect(
      pseudoElementProblems(readRules([css]), "r_", "rgb(1, 2, 3)"),
    ).toEqual(["no r_ rule for ::-moz-range-thumb with color rgb(1, 2, 3)"]);
  });

  test("a vendor-prefixed declaration is not read", () => {
    const rules = readRules([
      ".a{display:-webkit-box;display:flex;-webkit-user-select:none}",
    ]);
    expect([...rules[0].declarations]).toEqual([["display", "flex"]]);
  });

  test("::picker(select) counts only inside @supports (appearance: base-select)", () => {
    expect(
      hasPickerRuleInSupports(
        readRules([
          "@supports (appearance:base-select){.s_1::picker(select){color:red}}",
        ]),
        "s_",
      ),
    ).toBe(true);
    expect(
      hasPickerRuleInSupports(
        readRules([".s_1::picker(select){color:red}"]),
        "s_",
      ),
    ).toBe(false);
    expect(
      hasPickerRuleInSupports(
        readRules([
          "@supports (display:flex){.s_1::picker(select){color:red}}",
        ]),
        "s_",
      ),
    ).toBe(false);
  });

  test("recipe order holds for a repeated block and fails for a moved rule", () => {
    const block =
      ".b_1__base{color:red}.b_1__size-sm{color:green}.b_1__compound-0{color:blue}";
    expect(
      recipeOrderProblems(readRules([block + block]), "b_", recipeParts),
    ).toEqual([]);
    expect(
      recipeOrderProblems(
        readRules([`.b_1__compound-0{color:blue}${block}`]),
        "b_",
        recipeParts,
      ),
    ).toEqual([
      "first occurrences out of order: base 1, __size-sm 2, compound 0",
    ]);
    expect(
      recipeOrderProblems(
        readRules([".b_1__base{color:red}"]),
        "b_",
        recipeParts,
      ),
    ).toEqual(["no __compound-0 rule", "no __size-sm rule"]);
  });

  test("recipe order reads one recipe where another file has one of the same name", () => {
    const block =
      ".b_1__base{color:red}.b_1__size-sm{color:blue}.b_1__compound-0{color:green}";
    expect(
      recipeOrderProblems(readRules([block, ".b_2__base{color:navy}"]), "b_", recipeParts),
    ).toEqual([]);
  });

  test("the side form tells the logical name and the list of languages apart", () => {
    const form = (css: string) => sideForm(readRules([css]), "d_");
    expect(form(".d_1{padding-inline-start:4px}")).toBe("logical");
    expect(form(".d_1:not(:is(:lang(ar))){padding-left:4px}.d_1:is(:lang(ar)){padding-right:4px}")).toBe("language");
    expect(form(".d_1{padding-left:4px}.d_1:dir(rtl){padding-right:4px}")).toBe("other");
    expect(form(".d_1{padding-inline-start:4px}.d_1:dir(rtl){padding-right:4px}")).toBe("other");
    expect(form(".e_1{padding-inline-start:4px}")).toBe("other");
  });

  test("the direction form tells kept, rewritten and missing apart", () => {
    expect(
      directionForm(readRules([":dir(rtl) .d_1{padding-right:4px}"]), "d_"),
    ).toBe("kept");
    expect(
      directionForm(
        readRules([":is(:lang(ar),:lang(he)) .d_1{padding-right:4px}"]),
        "d_",
      ),
    ).toBe("rewritten");
    expect(directionForm(readRules([".d_1{padding-left:4px}"]), "d_")).toBe(
      "missing",
    );
  });
});
