import { describe, expect, it } from "bun:test";
import { join } from "node:path";

import { transform as lightningcss } from "lightningcss";
import type * as stylis from "stylis";

import { layerOfDeclaration, layerStatements } from "./cascade-css.ts";
import { emptyValue } from "../src/index.ts";
import { createStylis43Preprocessor, type StylisCopy, stylisVersion } from "./stylis-4.3-preprocessor.ts";
import { projectRoot, transformStyles } from "./wyw-transform.ts";

// Every case runs through WyW's real transform on both stylis versions that
// WyW allows (`^4.3.0`): the copy that the lock gives WyW (4.4.0), and WyW's
// own stylis preprocessor pointed at stylis 4.3.6. Both meet one expectation.
const header = `import { createGlobalTheme, createTheme, createTokenContract, css, recipe, slotRecipe } from "dx-styles";\n`;
const statement = "@layer acme.tokens,acme.themes,acme.components;";

const copies = [
  { name: "stylis 4.4.0", preprocessor: () => Promise.resolve(undefined) },
  { name: "stylis 4.3.6", preprocessor: (filename: string) => createStylis43Preprocessor(filename) },
] as const;

async function buildOn(copy: (typeof copies)[number], body: string, name: string) {
  const filename = join(projectRoot, "test/fixtures/cascade-stylis", `${name}.styles.ts`);
  const preprocessor = await copy.preprocessor(filename);

  return transformStyles(`${header}${body}`, filename, {
    dxStyles: { cascade: { layer: "acme" } },
    ...(preprocessor === undefined ? {} : { preprocessor }),
  });
}

describe("the stylis copies", () => {
  it("are 4.4.0 and 4.3.6", async () => {
    expect(await stylisVersion("stylis")).toBe("4.4.0");
    expect(await stylisVersion("stylis-4.3")).toBe("4.3.6");
  });

  // A known difference between the two versions, used here to show which copy each route runs:
  // 4.4.0 keeps a custom property whose value is white space, 4.3.6 drops it.
  it("are the ones each route runs", async () => {
    const body = `export const blank = css({ "--acme-off": " ", color: "red" });\n`;
    const [newer, older] = await Promise.all(copies.map((copy) => buildOn(copy, body, `which-copy-${copy.name.replace(/\W+/gu, "-")}`)));

    expect(newer.cssText).toContain("--acme-off:");
    expect(older.cssText).toContain("color:red;");
    expect(older.cssText).not.toContain("--acme-off");
  });
});

// Why `emptyValue` is a reference: the other forms of an empty custom property do not come out of
// every stylis that WyW allows.
describe("an empty custom property", () => {
  const forms = { comment: "/**/", emptyValue, space: "" };

  const written = async (name: "stylis" | StylisCopy) => {
    const { compile, serialize, stringify } = (await import(name)) as typeof stylis;
    return Object.fromEntries(
      Object.entries(forms).map(([form, value]) => [
        form,
        serialize(compile(`.x{--on: ${value};color:red;}`), stringify),
      ]),
    );
  };

  const dropped = ".x{color:red;}";
  const kept = ".x{--on:var(--dx-styles-empty,);color:red;}";

  it("comes out of stylis itself only as emptyValue in every version", async () => {
    expect(await written("stylis-4.3.0")).toEqual({ comment: dropped, emptyValue: kept, space: dropped });
    expect(await written("stylis-4.3")).toEqual({
      comment: ".x{--on: ;color:red;}",
      emptyValue: kept,
      space: dropped,
    });
    expect(await written("stylis")).toEqual({
      comment: ".x{--on: ;color:red;}",
      emptyValue: kept,
      space: ".x{--on:;color:red;}",
    });
  });

  it("comes out of Lightning CSS in every form", () => {
    for (const value of Object.values(forms)) {
      const { code } = lightningcss({
        code: Buffer.from(`.x{--on: ${value};color:red}`),
        filename: "x.css",
        minify: true,
      });
      expect(code.toString()).toMatch(/^\.x\{--on:(?: |var\(--dx-styles-empty,\))?;color:red\}$/u);
    }
  });
});

for (const copy of copies) {
  describe(`cascade on ${copy.name}`, () => {
    it("precedes every layered rule of every call kind with the statement", async () => {
      const { cssText } = await buildOn(
        copy,
        `const tokens = createTokenContract({ color: { fg: null } }, { prefix: "acme" });
createGlobalTheme(":root", tokens, { color: { fg: "gray" } });
export const theme = createTheme(tokens, { color: { fg: "red" } });
export const root = css({ color: "blue", "&:hover": { color: "navy" }, "@layer reset": { "& > *": { margin: 0 } } });
export const button = recipe({ base: { color: "green" }, variants: { tone: { brand: { color: "teal" } } } });
export const field = slotRecipe({ slots: ["root"], base: { root: { color: "olive" } } });
`,
        "every-call",
      );
      const blocks = [...cssText.matchAll(/@layer acme\.(?:tokens|themes|components)\{/gu)];

      expect(blocks.length).toBe(6);
      for (const block of blocks) {
        expect(cssText.slice(0, block.index)).toEndWith(statement);
      }
      expect(layerStatements(cssText)[0]).toEqual(["acme.tokens", "acme.themes", "acme.components"]);
      // Its rule key ends in a comment, which each stylis takes out.
      expect(cssText).toContain("@layer acme.tokens{:root{--acme-color-fg:gray;}}");
      expect(layerOfDeclaration(cssText, "--acme-color-fg", "red")).toBe("acme.themes");
      expect(layerOfDeclaration(cssText, "color", "navy")).toBe("acme.components");
      expect(layerOfDeclaration(cssText, "margin", "0")).toBe("acme.components.reset");
    });

    it("keeps an @media <ident> key unchanged inside the components wrapper", async () => {
      const { cssText } = await buildOn(
        copy,
        `export const root = css({ color: "blue", "@media print": { color: "black" } });\n`,
        "media-ident",
      );

      expect(cssText).toMatch(
        /@layer acme\.components\{\.root_[\w-]+\{color:blue;\}@media print\{\.root_[\w-]+\{color:black;\}\}\}/u,
      );
    });

    it("keeps @starting-style directly, around :popover-open and [open], and with ::backdrop", async () => {
      const { cssText } = await buildOn(
        copy,
        `export const popover = css({
  opacity: 1,
  transition: "opacity 1s",
  "@starting-style": { opacity: 0 },
  "&:popover-open": { opacity: 1, "@starting-style": { opacity: 0.25 } },
  "&[open]": { opacity: 1, "@starting-style": { opacity: 0.5 } },
  "&::backdrop": { backgroundColor: "rgb(0 0 0 / 50%)", transition: "background-color 1s", "@starting-style": { backgroundColor: "transparent" } },
});
`,
        "starting-style",
      );

      expect(cssText).toMatch(/@starting-style\{\.popover_[\w-]+\{opacity:0;\}\}/u);
      expect(cssText).toMatch(/@starting-style\{\.popover_[\w-]+:popover-open\{opacity:0\.25;\}\}/u);
      expect(cssText).toMatch(/@starting-style\{\.popover_[\w-]+\[open\]\{opacity:0\.5;\}\}/u);
      expect(cssText).toMatch(/@starting-style\{\.popover_[\w-]+::backdrop\{background-color:transparent;\}\}/u);
      expect(layerOfDeclaration(cssText, "opacity", "0.25")).toBe("acme.components");
    });

    it("keeps anchor names, position-area, anchor(), anchor-size(), position-try and anchor-scope as written", async () => {
      const { cssText } = await buildOn(
        copy,
        `export const anchor = css({ anchorName: "--acme-Anchor-A", anchorScope: "--acme-Anchor-A" });
export const floating = css({
  position: "absolute",
  positionAnchor: "--acme-Anchor-A",
  positionArea: "block-end span-inline-end",
  top: "anchor(--acme-Anchor-A bottom)",
  width: "anchor-size(--acme-Anchor-A width)",
  positionTry: "--acme-Flip-Up",
  "@position-try --acme-Flip-Up": { top: "auto", bottom: "anchor(--acme-Anchor-A top)" },
});
`,
        "anchors",
      );

      for (const text of [
        "anchor-name:--acme-Anchor-A;",
        "anchor-scope:--acme-Anchor-A;",
        "position-anchor:--acme-Anchor-A;",
        "position-area:block-end span-inline-end;",
        "top:anchor(--acme-Anchor-A bottom);",
        "width:anchor-size(--acme-Anchor-A width);",
        "position-try:--acme-Flip-Up;",
        "@position-try --acme-Flip-Up{",
      ]) {
        expect(cssText).toContain(text);
      }
      expect(layerOfDeclaration(cssText, "bottom", "anchor(--acme-Anchor-A top)")).toBe("acme.components");
    });

    it("passes view-transition-name with a :global(::view-transition-group()) rule", async () => {
      const { cssText } = await buildOn(
        copy,
        `export const card = css({
  viewTransitionName: "acme-card",
  ":global(::view-transition-group(acme-card))": { animationDuration: "1s" },
});
`,
        "view-transition",
      );

      expect(cssText).toContain("view-transition-name:acme-card;");
      expect(cssText).toMatch(/::view-transition-group\(acme-card\) ?\{(?:-webkit-animation-duration:1s;)?animation-duration:1s;\}/u);
      expect(layerOfDeclaration(cssText, "animation-duration", "1s")).toBe("acme.components");
    });
  });
}
