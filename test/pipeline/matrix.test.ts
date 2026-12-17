import { describe, expect, test } from "vitest";

import {
  hasPickerRuleInSupports,
  pseudoElementProblems,
  readRules,
  recipeOrderProblems,
} from "./css-rows";
import { matrixCases, readCase } from "./matrix";

const recipeParts = {
  base: "__base",
  axes: ["__size-sm", "__tone-strong"],
  compound: "__compound-0",
} as const;

describe.each(
  matrixCases().map((matrixCase) => [matrixCase.name, matrixCase] as const),
)("%s", (_name, matrixCase) => {
  const rules = async () => readRules(await readCase(matrixCase));

  test("the case has CSS", async () => {
    expect((await readCase(matrixCase)).length).toBeGreaterThan(0);
  });

  test("identical declarations on the engine thumbs stay separate rules, semantic and atomic", async () => {
    const all = await rules();
    expect(pseudoElementProblems(all, "rangeThumb_", "rgb(1, 2, 3)")).toEqual(
      [],
    );
    expect(pseudoElementProblems(all, "dx-", "rgb(4, 5, 6)")).toEqual([]);
    if (matrixCase.build === "next-example") {
      expect(
        pseudoElementProblems(all, "appRangeThumb_", "rgb(11, 12, 13)"),
      ).toEqual([]);
    }
  });

  test("&, &::picker(select) inside @supports (appearance: base-select) survives", async () => {
    const all = await rules();
    expect(hasPickerRuleInSupports(all, "selectPicker_")).toBe(true);
    if (matrixCase.build === "next-example") {
      expect(hasPickerRuleInSupports(all, "appSelectPicker_")).toBe(true);
    }
  });

  test("a recipe's base, axis and compound-variant rules keep their order", async () => {
    const all = await rules();
    expect(recipeOrderProblems(all, "button_", recipeParts)).toEqual([]);
    if (matrixCase.build === "next-example") {
      expect(recipeOrderProblems(all, "appButton_", recipeParts)).toEqual([]);
    }
  });
});
