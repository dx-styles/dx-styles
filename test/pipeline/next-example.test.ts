import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { readCssFiles } from "./builds";
import { directionForm, hasClass, readRules } from "./css-rows";
import { readManifest, type NextExampleVariant } from "./matrix";

// A copy of the Next.js example with a route that imports a kit's prebuilt CSS (built with `:dir()`
// kept) and styles of the application's own, built by Next.js 16.5.1 with Turbopack. Expected forms:
// the same builds.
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

  // `prefixer: false` in the options for Turbopack. Webpack reads the same object as
  // `loaderOptions`, and no test builds the example with it.
  test("holds no prefix of WyW's own, such as -ms-grid", async () => {
    expect((await nextCss(variant)).join("\n")).not.toContain("-ms-");
  });

  test("keeps :dir(rtl) in the application's own WyW output", async () => {
    expect(
      directionForm(readRules(await nextCss(variant)), "appInlineStart_"),
    ).toBe("kept");
  });
});

describe("a kit's prebuilt CSS with :dir(rtl) in the Next.js build", () => {
  test("is rewritten to :is(:lang(…)) at Next.js's default targets", async () => {
    expect(
      directionForm(
        readRules(await nextCss("next-default-targets")),
        "inlineStart_",
      ),
    ).toBe("rewritten");
  });

  test("is kept with a browserslist at Chrome and Edge 120", async () => {
    expect(
      directionForm(
        readRules(await nextCss("browserslist-120")),
        "inlineStart_",
      ),
    ).toBe("kept");
  });

  test('is kept with experimental.lightningCssFeatures: { exclude: ["dir-selector"] }', async () => {
    expect(
      directionForm(
        readRules(await nextCss("dir-selector-excluded")),
        "inlineStart_",
      ),
    ).toBe("kept");
  });
});
});
