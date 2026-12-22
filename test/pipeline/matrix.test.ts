import { describe, expect, test } from "vitest";

import {
  hasPickerRuleInSupports,
  pseudoElementProblems,
  readRules,
  recipeOrderProblems,
} from "./css-rows";
import { declaredLayerOrder } from "../cascade-css";
import { fixtureCascade } from "./builds";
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

const declaredSublayers = fixtureCascade.sublayers.map(
  (sublayer) => `${fixtureCascade.layer}.${sublayer}`,
);

describe.each(
  matrixCases()
    .filter((matrixCase) => matrixCase.cascade)
    .map((matrixCase) => [matrixCase.name, matrixCase] as const),
)("%s", (_name, matrixCase) => {
  test("emits the statement before the first layered rule, with the sublayers in declared order", async () => {
    // The order in which a file first declares the full names, by its
    // statements and blocks, as a browser reads it: minifiers rewrite the
    // statement's text.
    const layeredFiles = (await readCase(matrixCase)).filter((css) =>
      declaredLayerOrder(css).some((name) => name.startsWith(`${fixtureCascade.layer}.`)),
    );
    expect(layeredFiles.length).toBeGreaterThan(0);
    for (const css of layeredFiles) {
      expect(
        declaredLayerOrder(css).filter((name) =>
          (declaredSublayers as readonly string[]).includes(name),
        ),
      ).toEqual(declaredSublayers);
    }
  });

  test("puts every style rule outside keyframes and atoms in a layer of the library, in every emitted file", async () => {
    const unlayered = readRules(await readCase(matrixCase))
      .filter((rule) => !rule.atRules.some((atRule) => /^@(?:-\w+-)?keyframes/u.test(atRule)))
      .filter((rule) => !rule.selectors.some((selector) => selector.includes(".dx-")))
      .filter((rule) => {
        const layer = rule.atRules
          .filter((atRule) => atRule.startsWith("@layer"))
          .map((atRule) => atRule.slice("@layer".length))
          .join(".");
        return !layer.startsWith(`${fixtureCascade.layer}.`);
      })
      .map((rule) => rule.selectors.join(", "));

    expect(unlayered).toEqual([]);
  });
});
