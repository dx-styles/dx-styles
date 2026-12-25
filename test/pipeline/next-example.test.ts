import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { readCssFiles } from "./builds";
import { directionForm, hasClass, readRules, sideForm } from "./css-rows";
import { readManifest, type NextExampleVariant } from "./matrix";

// A copy of the Next.js example with a route that imports a kit's prebuilt CSS (built with `:dir()`
// kept) and styles of the application's own, built by Next.js 16.5.1 with Turbopack, and with
// webpack in the variant of that name. Expected forms: the same builds.
// Each build once without cascade and once with the kit's CSS and the application's styles built
// with the fixture's cascade.
describe.each([
  ["", false],
  [" with cascade", true],
] as const)("the Next.js example%s", (_label, withCascade) => {
const nextCss = async (variant: NextExampleVariant) =>
  readCssFiles(
    join(
      (withCascade ? readManifest().nextExampleCascade : readManifest().nextExample)[variant],
      ".next",
      "static",
    ),
  );

describe.each([
  "next-default-targets",
  "browserslist-120",
  "dir-selector-excluded",
  "webpack",
] as const)("the Next.js example's production build, %s", (variant) => {
  test("emits CSS that holds the classes of the application's own styles", async () => {
    const files = await nextCss(variant);
    expect(files.length).toBeGreaterThan(0);
    const rules = readRules(files);
    expect(
      rules.some((rule) =>
        rule.selectors.some((selector) => hasClass(selector, "appButton_")),
      ),
    ).toBe(true);
  });

  test("keeps the logical name of a $rtl side, in a kit's CSS and in the application's own", async () => {
    const rules = readRules(await nextCss(variant));
    expect(sideForm(rules, "inlineStart_")).toBe("logical");
    expect(sideForm(rules, "appInlineStart_")).toBe("logical");
  });

  // The minimizer of the webpack build writes `padding` and `padding-top` as one shorthand.
  test("keeps a $rtl side behind the shorthand of its style, which a padding-top follows", async () => {
    const [declarations] = readRules(await nextCss(variant))
      .filter((rule) =>
        rule.selectors.some((selector) => hasClass(selector, "appPadded_")),
      )
      .map((rule) => [...rule.declarations.keys()]);
    const shorthand = declarations.indexOf("padding");
    expect(shorthand).not.toBe(-1);
    expect(declarations.indexOf("padding-inline-start")).toBeGreaterThan(shorthand);
  });

  // `prefixer: false` in the options for Turbopack and in those for webpack.
  test("holds no prefix of WyW's own, such as -ms-grid", async () => {
    expect((await nextCss(variant)).join("\n")).not.toContain("-ms-");
  });

  test("keeps :dir(rtl) in the application's own WyW output", async () => {
    expect(
      directionForm(readRules(await nextCss(variant)), "appRightToLeft_"),
    ).toBe("kept");
  });
});

describe("a kit's prebuilt CSS with :dir(rtl) in the Next.js build", () => {
  test("is rewritten to :is(:lang(…)) at Next.js's default targets", async () => {
    expect(
      directionForm(
        readRules(await nextCss("next-default-targets")),
        "rightToLeft_",
      ),
    ).toBe("rewritten");
  });

  test("is kept with a browserslist at Chrome and Edge 120", async () => {
    expect(
      directionForm(
        readRules(await nextCss("browserslist-120")),
        "rightToLeft_",
      ),
    ).toBe("kept");
  });

  test('is kept with experimental.lightningCssFeatures: { exclude: ["dir-selector"] }', async () => {
    expect(
      directionForm(
        readRules(await nextCss("dir-selector-excluded")),
        "rightToLeft_",
      ),
    ).toBe("kept");
  });
});
});
