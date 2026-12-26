import { describe, expect, it } from "bun:test";
import { join } from "node:path";

import { cx } from "../src/index.ts";
import { generateRtlStyles } from "./rtl-styles.ts";
import { isWywAtLeast } from "./wyw-version.ts";
import { errorOf, projectRoot, type StyleTransformOptions, transformStyles } from "./wyw-transform.ts";

const filename = join(projectRoot, "test/fixtures/rtl-vectors/styles.ts");
const atomic: StyleTransformOptions = { dxStyles: { minifyClassNames: true, output: "atomic" } };

const build = (source: string, options?: StyleTransformOptions) =>
  transformStyles(`import { css, recipe, slotRecipe } from "dx-styles";\n${source}`, filename, options);

/** The CSS without vendor prefixes, with the style's own class, or the class of an atom, written `.x`. */
const readRules = (cssText: string) =>
  cssText
    .replace(/(?<=[{;])-(?:webkit|moz|ms)-[^;]*;/gu, "")
    .replace(/\.root_[\w-]+/gu, ".x")
    .replace(/(\.dx-[a-z0-9]+_[a-z0-9]+)\1*/gu, ".x")
    .replace(/\n/gu, "")
    .replace(/ \{/gu, "{")
    .trim();

const buildStyle = async (style: string, options?: StyleTransformOptions) =>
  readRules((await build(`export const root = css(${style});`, options)).cssText);

const errorOfStyle = (style: string, options?: StyleTransformOptions) =>
  errorOf(() => build(`export const root = css(${style});`, options));

/** What WyW 2.9 and later make of a `:global()` key, or what the versions before it do. */
const since29 = (css: string, before: string) => (isWywAtLeast("2.9.0") ? css : before);

/** A style with `$rtl: true` and its CSS. A second text is the one of the atomic output. */
const vectors: Readonly<Record<string, readonly [style: string, semantic: string, atomic?: string]>> = {
  "every side and textAlign": [
    `{ $rtl: true, left: 1, right: 2, marginLeft: 3, marginRight: 4, paddingLeft: 5, paddingRight: 6, textAlign: "left" }`,
    ".x{inset-inline-start:1px;inset-inline-end:2px;margin-inline-start:3px;margin-inline-end:4px;padding-inline-start:5px;padding-inline-end:6px;text-align:start;}",
    ".x{inset-inline-start:1px;}.x{inset-inline-end:2px;}.x{margin-inline-start:3px;}.x{margin-inline-end:4px;}.x{padding-inline-start:5px;}.x{padding-inline-end:6px;}.x{text-align:start;}",
  ],
  "textAlign right": [`{ $rtl: true, textAlign: "right" }`, ".x{text-align:end;}"],
  "what is no side": [
    `{ $rtl: true, textAlign: "center", top: 1, borderLeft: 0, float: "left" }`,
    ".x{text-align:center;top:1px;border-left:0;float:left;}",
    ".x{text-align:center;}.x{top:1px;}.x{border-left:0;}.x{float:left;}",
  ],
  "values as they are written": [
    `{ $rtl: true, left: "1px !important", marginLeft: "var(--x)", paddingLeft: ["4px", "max(4px, 1cqi)"], textAlign: ["left", "match-parent"] }`,
    ".x{inset-inline-start:1px!important;margin-inline-start:var(--x);padding-inline-start:4px;padding-inline-start:max(4px, 1cqi);text-align:start;text-align:match-parent;}",
    ".x{inset-inline-start:1px!important;}.x{margin-inline-start:var(--x);}.x{padding-inline-start:4px;padding-inline-start:max(4px, 1cqi);}.x{text-align:start;text-align:match-parent;}",
  ],
  "textAlign with !important": [
    `{ $rtl: true, textAlign: "left !important" }`,
    ".x{text-align:start!important;}",
  ],
  "textAlign with a comment, in capitals": [
    `{ $rtl: true, textAlign: ["/* it's */ left", "LEFT /* a */ ! important"] }`,
    ".x{text-align:start;text-align:start!important;}",
  ],
  "a shorthand before a side": [
    `{ $rtl: true, margin: 0, marginLeft: 8 }`,
    ".x{margin:0;margin-inline-start:8px;}",
    ".x{margin:0;}.x{margin-inline-start:8px;}",
  ],
  "a top or bottom after a side, which a minifier would join with the shorthand above": [
    `{ $rtl: true, padding: 8, paddingLeft: 32, color: "red", "&:hover": { paddingLeft: 3 }, paddingTop: 12, paddingBottom: 1 }`,
    ".x{padding:8px;padding-top:12px;padding-bottom:1px;padding-inline-start:32px;color:red;}.x:hover{padding-inline-start:3px;}",
    ".x{padding:8px;}.x{padding-inline-start:32px;}.x{color:red;}.x{padding-top:12px;}.x{padding-bottom:1px;}.x:hover{padding-inline-start:3px;}",
  ],
  "a hyphenated top after a side": [
    `{ $rtl: true, padding: 8, paddingLeft: 32, "padding-top": 12 }`,
    ".x{padding:8px;padding-top:12px;padding-inline-start:32px;}",
    ".x{padding:8px;}.x{padding-inline-start:32px;}.x{padding-top:12px;}",
  ],
  "nested keys": [
    `{ $rtl: true, "& .c": { left: 3 }, "&:hover": { left: 1 }, "&::before": { left: 2 }, "@media (min-width: 1px)": { left: 5 } }`,
    ".x .c{inset-inline-start:3px;}.x:hover{inset-inline-start:1px;}.x::before{inset-inline-start:2px;}@media (min-width: 1px){.x{inset-inline-start:5px;}}",
  ],
  "a key for an ancestor": [`{ $rtl: true, ".d &": { left: 4 } }`, ".d .x{inset-inline-start:4px;}"],
  "$rtl in a nested key": [
    `{ left: 1, "&:hover": { $rtl: true, left: 2 } }`,
    ".x{left:1px;}.x:hover{inset-inline-start:2px;}",
  ],
  "$noflip in a nested key": [
    `{ $rtl: true, left: 1, "&:hover": { $noflip: true, left: 2, "&:focus": { left: 3 } } }`,
    ".x{inset-inline-start:1px;}.x:hover{left:2px;}.x:hover:focus{left:3px;}",
  ],
  "$noflip above $rtl": [`{ $noflip: true, "&:hover": { $rtl: true, left: 2 } }`, ".x:hover{left:2px;}"],
  "authored right-to-left keys": [
    `{ $rtl: true, "&:dir(rtl)": { left: 1 }, ":dir(rtl) &": { right: 2, "&:hover": { right: 3 } }, "&:dir(rtl)::before": { left: 4 } }`,
    ".x:dir(rtl){left:1px;}:dir(rtl) .x{right:2px;}:dir(rtl) .x:hover{right:3px;}.x:dir(rtl)::before{left:4px;}",
  ],
  "a list of authored right-to-left keys": [
    `{ $rtl: true, "&:dir(rtl)::before, &:dir(rtl)::after": { left: 4 } }`,
    ".x:dir(rtl)::before,.x:dir(rtl)::after{left:4px;}",
  ],
  "an authored right-to-left key before a pseudo-element with one colon": [
    `{ $rtl: true, "&:dir(rtl):before": { left: 4 } }`,
    ".x:dir(rtl):before{left:4px;}",
  ],
  "authored right-to-left keys with a comment, white space and capitals": [
    `{ $rtl: true, "/* a, b */ &:dir(rtl)": { left: 1 }, "&:dir( rtl )::before, &:DIR(RTL)::after /* c */": { left: 2 }, ":dir(rtl) /* d */ &": { right: 3 } }`,
    ".x:dir(rtl){left:1px;}.x:dir( rtl )::before,.x:DIR(RTL)::after{left:2px;}:dir(rtl) .x{right:3px;}",
  ],
  "keys that hold a direction in another place": [
    `{ $rtl: true, '[dir="rtl"] &': { left: 1 }, "&:hover:dir(rtl)": { left: 2 }, "&:dir(rtl), &:hover": { left: 3 } }`,
    `[dir="rtl"] .x{inset-inline-start:1px;}.x:hover:dir(rtl){inset-inline-start:2px;}.x:dir(rtl),.x:hover{inset-inline-start:3px;}`,
  ],
  "keys that hold a direction beside another condition or before another element": [
    `{ $rtl: true, ".d &:dir(rtl)": { left: 1 }, "&:dir(rtl):hover": { left: 2 }, "&:dir(rtl) .c": { left: 3 } }`,
    ".d .x:dir(rtl){inset-inline-start:1px;}.x:dir(rtl):hover{inset-inline-start:2px;}.x:dir(rtl) .c{inset-inline-start:3px;}",
  ],
  'a ":global()" block, where ":dir(rtl) &" is read as "&:dir(rtl)"': [
    `{ $rtl: true, ":global()": { ".k": { left: 1, ":dir(rtl) &": { left: 2 }, "&:dir(rtl)": { top: 3 } } } }`,
    ".k{inset-inline-start:1px;}.k:dir(rtl){left:2px;}.k:dir(rtl){top:3px;}",
  ],
  'right-to-left keys with a comment in a ":global()" block': [
    `{ $rtl: true, ":global()": { ".k": { left: 1, ":dir(rtl) /* a */ &": { left: 2 }, "/* b */ &:dir(rtl)": { top: 3 } } } }`,
    ".k{inset-inline-start:1px;}.k:dir(rtl){left:2px;}.k:dir(rtl){top:3px;}",
  ],
  'a ":global()" block with a top padding after a side, which goes before it in the atomic output too': [
    `{ $rtl: true, ":global()": { ".k": { padding: 8, paddingLeft: 32, paddingTop: 12 } } }`,
    ".k{padding:8px;padding-top:12px;padding-inline-start:32px;}",
    ".k{padding:8px;padding-top:12px;padding-inline-start:32px;}",
  ],
  'a ":global()" block under $noflip': [
    `{ $rtl: true, ":global()": { ".k": { $noflip: true, left: 1, "&:dir(rtl)": { left: 2 } } } }`,
    ".k{left:1px;}.k:dir(rtl){left:2px;}",
  ],
  'a ":global()" block with ":dir(rtl) &" and white space round the key': [
    `{ $rtl: true, " :global() ": { ".k": { left: 1, ":dir(rtl) &": { left: 2 } } } }`,
    ".k{inset-inline-start:1px;}.k:dir(rtl){left:2px;}",
  ],
  'a ":global()" block without $rtl, where ":dir(rtl) &" stays what WyW makes of it': [
    `{ ":global()": { ".k": { left: 1, ":dir(rtl) &": { left: 2 } } } }`,
    since29(".k{left:1px;}:dir(rtl) .k{left:2px;}", ".k{left:1px;}.k{left:2px;}"),
  ],
  "a key that is :global(<selector>)": [
    `{ $rtl: true, ":global(.k)": { left: 1 }, "& :global(.d)": { left: 2 } }`,
    ".k{inset-inline-start:1px;}.d .x{inset-inline-start:2px;}",
  ],
  "&:dir(rtl) below & :global(<selector>), at its place among the keys": [
    `{ "& :global(.d)": { $rtl: true, left: 1, "@media print": { left: 2, "&:dir(rtl)": { left: 3 }, right: 4 }, right: 5, "@media screen": { left: 6 } } }`,
    ".d .x{inset-inline-start:1px;inset-inline-end:5px;}@media print{.d .x{inset-inline-start:2px;inset-inline-end:4px;}}@media print{.d .x:dir(rtl){left:3px;}}@media screen{.d .x{inset-inline-start:6px;}}",
  ],
  "&:dir(rtl) below & :global(<selector>), between an at-rule and a declaration that it overrides": [
    `{ $rtl: true, "& :global(.d)": { "@media print": { left: 2 }, "&:DIR(rtl)": { top: 1 }, left: 3 } }`,
    ".d .x{inset-inline-start:3px;}@media print{.d .x{inset-inline-start:2px;}}.d .x:dir(rtl){top:1px;}",
  ],
  "&:dir(rtl) below & :global(<selector>) under $noflip": [
    `{ $rtl: true, "& :global(.d)": { $noflip: true, left: 1, "&:dir(rtl)": { left: 2 }, "@media print": { left: 3 } } }`,
    ".d .x{left:1px;}.d .x:dir(rtl){left:2px;}@media print{.d .x{left:3px;}}",
  ],
  "&:dir(rtl) below & :global(<selector>) under $noflip at the top": [
    `{ $noflip: true, "& :global(.d)": { left: 1, "&:dir(rtl)": { left: 2 } } }`,
    ".d .x{left:1px;}.d .x:dir(rtl){left:2px;}",
  ],
  "&:dir(rtl) below & :global(<selector>) with $rtl in an at-rule": [
    `{ "& :global(.d)": { left: 1, "@media print": { $rtl: true, left: 2, "&:dir(rtl)": { left: 3 } } } }`,
    ".d .x{left:1px;}@media print{.d .x{inset-inline-start:2px;}}@media print{.d .x:dir(rtl){left:3px;}}",
  ],
  "&:dir(rtl) below a key that WyW before 2.9 drops below & :global(<selector>)": [
    `{ $rtl: true, "& :global(.d)": { left: 1, "&:hover": { left: 2, "&:dir(rtl)": { left: 3 } } } }`,
    since29(
      ".d .x{inset-inline-start:1px;}.d .x:hover{inset-inline-start:2px;}.d .x:dir(rtl):hover{left:3px;}",
      ".d .x{inset-inline-start:1px;}.d .x{inset-inline-start:2px;}.d .x:dir(rtl){left:3px;}",
    ),
  ],
  "&:dir(rtl) below & :global(<selector>) without $rtl, which stays what WyW makes of it": [
    `{ "& :global(.d)": { left: 1, "&:dir(rtl)": { left: 2 }, "@media print": { left: 3 } } }`,
    since29(
      ".d .x{left:1px;}.d .x:dir(rtl){left:2px;}@media print{.d .x{left:3px;}}",
      ".d .x{left:1px;}.d .x{left:2px;}@media print{.d .x{left:3px;}}",
    ),
  ],
  "an at-rule below & :global(<selector>) with no &:dir(rtl) in it, which stays one": [
    `{ "& :global(.d)": { "@media print": { left: 1, "&:hover": { left: 2 }, "&:focus": { left: 3 } } } }`,
    since29(
      "@media print{.d .x{left:1px;}.d .x:hover{left:2px;}.d .x:focus{left:3px;}}",
      "@media print{.d .x{left:1px;}.d .x{left:2px;}.d .x{left:3px;}}",
    ),
  ],
  "&:dir(rtl) below & :global(<selector>) with a comment": [
    `{ $rtl: true, "& /* a */ :global(.d)": { "&:dir(rtl)": { left: 2 } } }`,
    ".d .x:dir(rtl){left:2px;}",
  ],
  "&:dir(rtl) below & :global(<selector>) and what WyW before 2.9 drops after it": [
    `{ $rtl: true, "& :global(.d):hover": { left: 1, "&:dir(rtl)": { left: 2 } } }`,
    since29(
      ".d .x:hover{inset-inline-start:1px;}.d .x:dir(rtl):hover{left:2px;}",
      ".d .x{inset-inline-start:1px;}.d .x:dir(rtl){left:2px;}",
    ),
  ],
  "&:dir(rtl) below another ancestor and :global(<selector>)": [
    `{ $rtl: true, ".e & :global(.d)": { left: 1, "&:dir(rtl)": { left: 2 } } }`,
    ".d .e .x{inset-inline-start:1px;}.d .e .x:dir(rtl){left:2px;}",
  ],
  "&:dir(rtl) below :global() <selector>": [
    `{ $rtl: true, ":global() .k": { left: 1, "&:dir(rtl)": { left: 2 } } }`,
    ".k{inset-inline-start:1px;}.k:dir(rtl){left:2px;}",
  ],
  "&:dir(rtl) below a list with & :global(<selector>), for the element of each item": [
    `{ $rtl: true, "& :global(.d), &.on, & .c": { left: 1, "&:dir(rtl)": { left: 2 } } }`,
    ".d .x,.x.on,.x .c{inset-inline-start:1px;}.d .x:dir(rtl){left:2px;}.x.on:dir(rtl){left:2px;}.x .c:dir(rtl){left:2px;}",
  ],
};

describe("$rtl writes a side under its flow-relative name", () => {
  for (const [name, [style, semantic, atoms]] of Object.entries(vectors)) {
    it(`${name}, semantic`, async () => {
      expect(await buildStyle(style)).toBe(semantic);
    });

    if (atoms !== undefined || !/global|direction/u.test(name)) {
      it(`${name}, atomic`, async () => {
        expect(await buildStyle(style, atomic)).toBe(atoms ?? semantic);
      });
    }
  }

  // The descriptors of these at-rules and the frames of an animation style no element of the page.
  for (const key of ["@keyframes acme-in", "@position-try --acme-up", "@page", "@starting-style"]) {
    it(`${key === "@starting-style" ? "writes" : "leaves"} the sides of ${key}`, async () => {
      const inner = key.startsWith("@keyframes") ? `{ from: { left: 1 } }` : `{ left: 1 }`;
      const cssText = await buildStyle(`{ $rtl: true, "${key}": ${inner} }`);
      expect(cssText).toContain(key === "@starting-style" ? "inset-inline-start:1px" : "left:1px");
    });
  }

  it("reads the marker in each part of a recipe", async () => {
    const { cssText } = await build(`export const button = recipe({
      base: { $rtl: true, paddingLeft: 1 },
      variants: { size: { sm: { $rtl: true, textAlign: "right" }, lg: { left: 2 } } },
    });`);
    expect(readRules(cssText).replace(/\.button_[\w-]+/gu, ".x")).toBe(
      ".x{padding-inline-start:1px;}.x{text-align:end;}.x{left:2px;}",
    );
  });
});

/** The CSS of a style under `$rtl` is the CSS of the style without it, with other names. */
const LOGICAL_NAMES: readonly (readonly [RegExp, string])[] = [
  [/(?<=[{;])left:/gu, "inset-inline-start:"],
  [/(?<=[{;])right:/gu, "inset-inline-end:"],
  [/(margin|padding)-left:/gu, "$1-inline-start:"],
  [/(margin|padding)-right:/gu, "$1-inline-end:"],
  [/text-align:left/gu, "text-align:start"],
  [/text-align:right/gu, "text-align:end"],
];
const rename = (cssText: string) =>
  LOGICAL_NAMES.reduce((text, [pattern, name]) => text.replace(pattern, name), cssText);

const INLINE = /(?:margin|padding)-(?:inline|left|right)[\w-]*:[^;]*;/gu;
const TOP_OR_BOTTOM = /(?:margin|padding)-(?:bottom|top):[^;]*;/gu;
const withoutDeclarations = (cssText: string, pattern: RegExp) =>
  cssText.replace(pattern, "").replace(/[^{}]+\{\}/gu, "").replace(/[^{}]+\{\}/gu, "");

/** Only a top or a bottom may stand elsewhere, and only on the other side of declarations for the left or the right. */
const expectSameOrder = (marked: null | string, plain: string) => {
  for (const pattern of [INLINE, TOP_OR_BOTTOM]) {
    expect(withoutDeclarations(marked ?? "", pattern)).toBe(withoutDeclarations(rename(plain), pattern));
  }
};

describe("$rtl adds no rule and moves only a top or a bottom before a side", () => {
  const styles = generateRtlStyles(20261223, 300);

  it("in 300 random styles, semantic", async () => {
    let moved = 0;

    for (const style of styles) {
      const plain = await buildStyle(JSON.stringify(style));
      const marked = await buildStyle(JSON.stringify({ $rtl: true, ...style }));
      expectSameOrder(marked, plain);
      moved += marked === rename(plain) ? 0 : 1;
    }

    expect(moved).toBeGreaterThan(3);
  });

  it("leaves a top or a bottom behind what sets it too", async () => {
    for (const style of [
      `{ $rtl: true, marginLeft: 1, margin: 2, marginTop: 3 }`,
      `{ $rtl: true, margin: 1, marginLeft: 2, marginBlock: 3, marginTop: 4 }`,
      `{ $rtl: true, margin: 1, marginLeft: 2, "@media print": { margin: 3 }, marginTop: 4 }`,
      `{ $rtl: true, margin: 1, marginLeft: 2, "@media print": { marginTop: 3 }, marginTop: 4 }`,
      `{ $rtl: true, margin: 1, marginLeft: 2, WebkitMarginBefore: 3, marginTop: 4 }`,
      `{ $rtl: true, margin: 1, marginLeft: 2, all: "unset", marginTop: 4 }`,
      `{ $rtl: true, margin: 1, paddingLeft: 2, marginTop: 4 }`,
      `{ margin: 1, marginLeft: 2, marginTop: 4 }`,
    ]) {
      for (const preprocessor of ["stylis", "none"] as const) {
        const cssText = await buildStyle(style, { preprocessor });
        expect(cssText.indexOf("margin-top:")).toBeGreaterThan(cssText.search(/(?:margin|padding)-(?:inline-start|left):/u));
      }
    }
  });

  it("in 300 random styles, atomic, and builds every style that builds without it", async () => {
    // A side and its flow-relative twin have no order as atoms; under $rtl two such sides are one.
    let built = 0;

    for (const style of styles) {
      const plain = await buildStyle(JSON.stringify(style), atomic).catch(() => null);
      const marked = await buildStyle(JSON.stringify({ $rtl: true, ...style }), atomic).catch(() => null);

      if (plain !== null) {
        built += 1;
        expect(marked).not.toBeNull();
        expectSameOrder(marked, plain);
      }
    }

    expect(built).toBeGreaterThan(60);
  });
});

describe("$rtl and the flow of the text", () => {
  const file = "test/fixtures/rtl-vectors/styles.ts";
  const message = (place: string, mode: string, side: string, logical: string) =>
    `${file}: ${place} sets "writing-mode: ${mode}", and $rtl writes ${side} as "${logical}", which is the top or the bottom in vertical writing. To keep the physical side, put it under $noflip: true, and the side for right-to-left, with a reset of this one, under "&:dir(rtl)"; to follow the text, write "${logical}" yourself`;
  const directionMessage = (direction: string, side: string, logical: string) =>
    `${file}: css() "root" sets "direction: ${direction}", and $rtl writes "${side}" as "${logical}", which follows that direction, not the one of the page. To keep the physical side, put it under $noflip: true, and the side for right-to-left, with a reset of this one, under "&:dir(rtl)"; to follow the text, write "${logical}" yourself.`;

  const refused: Readonly<Record<string, readonly [string, string]>> = {
    "on one level": [
      `{ $rtl: true, writingMode: "vertical-rl", paddingLeft: 4 }`,
      message('css() "root"', "vertical-rl", '"paddingLeft"', "paddingInlineStart"),
    ],
    "in capitals, and names the first side": [
      `{ $rtl: true, writingMode: "VERTICAL-RL", left: 1, paddingLeft: 4 }`,
      message('css() "root"', "VERTICAL-RL", '"left"', "insetInlineStart"),
    ],
    "in two keys, with the hyphenated name": [
      `{ $rtl: true, "&:hover": { right: 4 }, "@media print": { "writing-mode": "sideways-lr" } }`,
      message('css() "root"', "sideways-lr", '"right"', "insetInlineEnd"),
    ],
    "as one of a list of fallback values": [
      `{ $rtl: true, writingMode: ["tb-rl", "vertical-rl"], marginLeft: 4 }`,
      message('css() "root"', "tb-rl", '"marginLeft"', "marginInlineStart"),
    ],
    "with a vendor prefix": [
      `{ $rtl: true, WebkitWritingMode: "vertical-rl", marginLeft: 4 }`,
      message('css() "root"', "vertical-rl", '"marginLeft"', "marginInlineStart"),
    ],
    "as the direction property": [
      `{ $rtl: true, direction: "rtl", textAlign: "left", paddingLeft: 24 }`,
      directionMessage("rtl", "paddingLeft", "paddingInlineStart"),
    ],
    "as the direction property in a key, beside textAlign": [
      `{ $rtl: true, textAlign: "right", "&.number": { direction: "ltr !important" } }`,
      directionMessage("ltr !important", "textAlign: right", "textAlign: end"),
    ],
    "as the direction property, in capitals and beside textAlign with spaces": [
      `{ $rtl: true, direction: "RTL", textAlign: " left " }`,
      directionMessage("RTL", "textAlign:  left ", "textAlign: start"),
    ],
    "as a variable, whose value the build does not know": [
      `{ $rtl: true, writingMode: "var(--acme-mode)", marginLeft: 4 }`,
      message('css() "root"', "var(--acme-mode)", '"marginLeft"', "marginInlineStart"),
    ],
    "as a variable for the direction": [
      `{ $rtl: true, direction: "var(--acme-flow)", paddingLeft: 24 }`,
      directionMessage("var(--acme-flow)", "paddingLeft", "paddingInlineStart"),
    ],
    "as the initial direction, which is left-to-right": [
      `{ $rtl: true, direction: "initial", paddingLeft: 24 }`,
      directionMessage("initial", "paddingLeft", "paddingInlineStart"),
    ],
  };

  for (const [name, [style, expected]] of Object.entries(refused)) {
    for (const [output, options] of [["semantic", {}], ["atomic", atomic]] as const) {
      it(`fails when a style sets both ${name}, ${output}`, async () => {
        expect(await errorOfStyle(style, options)).toContain(expected);
      });
    }
  }

  const allowed: Readonly<Record<string, string>> = {
    "$noflip beside the side": `{ $rtl: true, $noflip: true, writingMode: "vertical-rl", paddingLeft: 4 }`,
    "$noflip in the key of the side": `{ $rtl: true, writingMode: "vertical-rl", "&:hover": { $noflip: true, paddingLeft: 4 } }`,
    "the flow-relative property": `{ $rtl: true, writingMode: "vertical-rl", paddingInlineStart: 4 }`,
    "horizontal writing": `{ $rtl: true, writingMode: "horizontal-tb", paddingLeft: 4 }`,
    "textAlign, which is start and end in both": `{ $rtl: true, writingMode: "vertical-rl", textAlign: "left" }`,
    "a side of an authored right-to-left key": `{ $rtl: true, writingMode: "vertical-rl", "&:dir(rtl)": { left: 4 } }`,
    "a side of an at-rule that holds no rules of the element": `{ $rtl: true, writingMode: "vertical-rl", "@position-try --acme-up": { left: 4 } }`,
    "a variable with the name of the property": `{ $rtl: true, writingMode: "horizontal-tb", "--acme-writing-mode": "vertical-rl", paddingLeft: 4 }`,
    "a side without a value": `{ $rtl: true, writingMode: "vertical-rl", paddingLeft: [] }`,
    "no $rtl": `{ writingMode: "vertical-rl", paddingLeft: 4 }`,
    "a direction and no $rtl": `{ writingMode: "horizontal-tb", direction: "rtl", paddingLeft: 4 }`,
    "a direction and $noflip": `{ $rtl: true, writingMode: "horizontal-tb", direction: "rtl", "&.path": { $noflip: true, textAlign: "left" } }`,
    "a comment that names a vertical mode": `{ $rtl: true, writingMode: "horizontal-tb /* not vertical-rl */", direction: "inherit /* rtl */", paddingLeft: 4 }`,
    "an inherited direction": `{ $rtl: true, writingMode: "horizontal-tb", direction: "inherit", flexDirection: "row", paddingLeft: 4 }`,
  };

  for (const [name, style] of Object.entries(allowed)) {
    it(`builds with ${name}`, async () => {
      expect(await buildStyle(style)).toContain("writing-mode");
    });
  }

  it("fails for the token of a contract, also with a default, whatever its name says", async () => {
    const errorOfToken = (declaration: string) =>
      errorOf(() =>
        transformStyles(
          `import { createTokenContract, css } from "dx-styles";
export const tokens = createTokenContract({ flow: null, mode: { $default: "horizontal-tb" } }, { prefix: "acme" });
export const root = css({ $rtl: true, ${declaration}, paddingLeft: 4 });`,
          filename,
        ),
      );

    expect(await errorOfToken("writingMode: tokens.mode")).toContain(
      message('css() "root"', "var(--acme-mode, horizontal-tb)", '"paddingLeft"', "paddingInlineStart"),
    );
    expect(await errorOfToken("direction: tokens.flow")).toContain(
      directionMessage("var(--acme-flow)", "paddingLeft", "paddingInlineStart"),
    );
  });

  it("fails for a padding of ::first-letter, which browsers do not read under its logical name", async () => {
    const expected = `${file}: css() "root" sets "paddingRight" for ::first-letter, and $rtl writes it as "paddingInlineEnd", which Chromium ignores there. Put it under $noflip: true, and the padding for right-to-left, with a reset of this one, under "&:dir(rtl)::first-letter".`;

    for (const key of ["&::first-letter", "&.lead:first-letter", "&::FIRST-LETTER"]) {
      const style = `{ $rtl: true, "${key}": { marginRight: 8, "@media print": { paddingRight: 4 } } }`;
      expect(await errorOfStyle(style)).toContain(expected);
      expect(await errorOfStyle(style, atomic)).toContain(expected);
    }

    const built = await buildStyle(
      `{ $rtl: true, "&::first-letter": { $noflip: true, marginRight: 8, paddingRight: 4 }, "&:dir(rtl)::first-letter": { paddingLeft: 4 } }`,
    );
    expect(built).toBe(".x::first-letter{margin-right:8px;padding-right:4px;}.x:dir(rtl)::first-letter{padding-left:4px;}");
    expect(await buildStyle(`{ $rtl: true, "& /* no ::first-letter */ .c": { paddingRight: 4 } }`)).toBe(".x .c{padding-inline-end:4px;}");
  });

  it("fails for the parts of a recipe that can meet, and only for them", async () => {
    const vertical = `{ writingMode: "vertical-rl" }`;
    const side = `{ $rtl: true, left: 4 }`;
    const errorOfRecipe = (call: string) => errorOf(() => build(`export const root = ${call};`));

    expect(await errorOfRecipe(`recipe({ base: ${side}, variants: { flow: { down: ${vertical} } } })`)).toContain(
      `${message('recipe() "root" variant "flow.down"', "vertical-rl", '"left" of recipe() "root" base', "insetInlineStart")}, or move it into the variants that do not set "writing-mode".`,
    );
    expect(
      await errorOfRecipe(`recipe({ base: ${side}, variants: { text: { path: { direction: "rtl" } } } })`),
    ).toContain('recipe() "root" variant "text.path" sets "direction: rtl"');
    expect(
      await errorOfRecipe(`recipe({ variants: { flow: { down: {}, up: ${side} } }, compoundVariants: [{ flow: "up", css: ${vertical} }] })`),
    ).toContain('recipe() "root" compound variant #0 sets "writing-mode: vertical-rl"');
    expect(
      await errorOfRecipe(`slotRecipe({ slots: ["a", "b"], base: { a: ${side} }, variants: { flow: { down: { a: ${vertical} } } } })`),
    ).toContain('slotRecipe() "root" variant "flow.down" slot "a" sets "writing-mode: vertical-rl"');

    const composed = `export const down = css(${vertical}); export const side = css(${side});`;
    for (const [call, place] of [
      ["recipe({ base: side, variants: { flow: { down } } })", 'recipe() "root" variant "flow.down"'],
      ['slotRecipe({ slots: ["a"], base: { a: down }, variants: { size: { sm: { a: side } } } })', 'slotRecipe() "root" base slot "a"'],
    ]) {
      expect(await errorOf(() => build(`${composed} export const root = ${call};`))).toContain(
        `${place} sets "writing-mode: vertical-rl"`,
      );
    }

    await build(`export const root = recipe({ variants: { flow: { down: ${vertical}, across: ${side} } } });`);
    await build(`export const root = recipe({ variants: { flow: { down: ${vertical}, up: {} } }, compoundVariants: [{ flow: "up", css: ${side} }] });`);
    await build(`export const root = slotRecipe({ slots: ["a", "b"], base: { a: ${side}, b: ${vertical} } });`);
  });
});

describe("$rtl and the order of atoms", () => {
  const built: Readonly<Record<string, string>> = {
    "a side and a block side": `{ $rtl: true, position: "absolute", top: 0, left: 0 }`,
    "a side and a shorthand of the block sides": `{ $rtl: true, paddingBlock: 1, paddingLeft: 2 }`,
    "a side and a shorthand before it": `{ $rtl: true, padding: 1, paddingLeft: 2 }`,
    "an !important side, a shorthand after it and a bottom": `{ $rtl: true, marginLeft: "36px !important", marginInline: 37, marginBottom: 38 }`,
    "a side and an authored right-to-left key": `{ $rtl: true, left: 1, "&:dir(rtl)": { left: 2, right: 3 }, ":dir(rtl) & .c": { left: 4 } }`,
    "a side inside and outside an at-rule key": `{ $rtl: true, left: 1, "@media (min-width: 1px)": { right: 2 } }`,
    "an authored right-to-left key and an at-rule key without right-to-left": `{ $rtl: true, left: 1, "&:dir(rtl)": { left: 2, right: "auto" }, "@media (min-width: 1px)": { "&:not(:dir(rtl))": { left: 3 }, "&:dir(rtl)": { left: "auto", right: 3 } } }`,
    "an authored right-to-left key in width ranges": `{ $rtl: true, left: 1, "@media (width < 40rem)": { "&:dir(rtl)": { left: 2, right: "auto" } }, "@media (width >= 40rem)": { left: 3 } }`,
  };

  for (const [name, style] of Object.entries(built)) {
    it(`builds ${name}`, async () => {
      await build(`export const root = css(${style});`, atomic);
    });
  }

  const variant = (base: string, on: string) => `recipe({ base: ${base}, variants: { on: { yes: ${on} } } })`;
  const refused: Readonly<Record<string, readonly [string, string]>> = {
    "a shorthand after a side": [
      `css({ $rtl: true, paddingLeft: 1, padding: 2 })`,
      `put "&" (padding) before "&" (padding-left)`,
    ],
    "a shorthand between a side and a bottom, which does not move here": [
      `css({ $rtl: true, marginLeft: 8, marginInline: 4, marginBottom: 2 })`,
      `put "&" (margin-inline) before "&" (margin-left)`,
    ],
    "the flow-relative twin of a side under another condition": [
      `css({ $rtl: true, ".d &": { paddingInlineStart: 2 }, "&.h": { paddingLeft: 1 } })`,
      `To fix it, these conditions have no order rule: set the property under one condition,`,
    ],
    "the flow-relative twin of a side": [
      `css({ $rtl: true, paddingLeft: 1, paddingInlineStart: 2 })`,
      `sets "padding-left: 1px" (which $rtl writes as "padding-inline-start") under "&"`,
    ],
    "the flow-relative twin of a side, with what to do": [
      `css({ $rtl: true, paddingLeft: 1, paddingInlineStart: 2 })`,
      `To fix it, set the side once: $rtl writes "padding-left" as "padding-inline-start".`,
    ],
    "an authored right-to-left key before an at-rule key": [
      `css({ $rtl: true, left: 1, "&:dir(rtl)": { left: 2 }, "@media print": { left: 3 } })`,
      `To fix it, make the conditions exclusive (an attribute with different values, :x and :not(:x), different tags, width ranges that do not overlap), or set the property in one declaration: "&:dir(rtl)" is more specific, so the order does not matter.`,
    ],
    "one side with $rtl and without it": [
      variant(`{ $rtl: true, paddingLeft: 1 }`, `{ paddingLeft: 2 }`),
      `In right-to-left these are two sides, and the semantic model sets both, but the atomic model keeps only the later one. To fix it, set $rtl: true in both places (a recipe variant does not take it from its base), with the name "paddingLeft" ($rtl does not read hyphenated names).`,
    ],
    "left with $rtl and without it, which has one name": [
      variant(`{ $rtl: true, left: 1 }`, `{ left: 2 }`),
      "To fix it, set $rtl: true in both places (a recipe variant does not take it from its base).",
    ],
    "one side with $rtl under two names": [
      `css({ $rtl: true, "margin-left": 8, marginLeft: 9 })`,
      `with the name "marginLeft" ($rtl does not read hyphenated names).`,
    ],
    "the other side with a hyphenated name": [
      `css({ $rtl: true, marginRight: 8, "margin-left": 9 })`,
      `To fix it, set $rtl: true where "margin-left" is set too (a recipe variant does not take it from its base), with the name "marginLeft" ($rtl does not read hyphenated names): in right-to-left $rtl puts "margin-right" on the other side, and "margin-left" stays.`,
    ],
    "the other side without $rtl": [
      variant(`{ paddingRight: 1 }`, `{ $rtl: true, paddingLeft: 2 }`),
      `To fix it, set $rtl: true where "padding-right" is set too (a recipe variant does not take it from its base), with the name "paddingRight" ($rtl does not read hyphenated names): in right-to-left $rtl puts "padding-left" on the other side, and "padding-right" stays.`,
    ],
  };

  for (const [name, [call, expected]] of Object.entries(refused)) {
    it(`fails for ${name}`, async () => {
      expect(await errorOf(() => build(`export const root = ${call};`, atomic))).toContain(expected);
    });
  }

  const readClasses = async (styles: readonly string[]) => {
    const { code } = await build(styles.map((style, n) => `export const s${n} = css(${style});`).join("\n"), atomic);
    return [...code.matchAll(/s\d+ = "([^"]+)"/gu)].map(([, className]) => className);
  };

  it("lets the later class of cx set a side, with $rtl in both, in one or in none", async () => {
    const [plain, other, marked, wider] = await readClasses([
      `{ left: 1 }`,
      `{ left: 2 }`,
      `{ $rtl: true, left: 1 }`,
      `{ $rtl: true, left: 2 }`,
    ]);

    expect(new Set([plain, other, marked, wider]).size).toBe(4);
    for (const [first, second] of [[plain, other], [marked, wider], [plain, marked], [marked, plain]]) {
      expect(cx(first, second)).toBe(second);
    }
  });

  it("keeps two sides of two classes", async () => {
    const [left, right] = await readClasses([`{ $rtl: true, left: 1 }`, `{ $rtl: true, right: 2 }`]);
    expect(cx(left, right)).toBe(`${left} ${right}`);
  });

  it("gives atoms without $rtl, and those of an authored right-to-left key, their names of 1.x", async () => {
    const [plain, authored] = await readClasses([`{ left: 1 }`, `{ "&:dir(rtl)": { left: 1 } }`]);
    expect([plain, authored]).toEqual(["dx-6o_ume63lsc", "dx-6of9e986v_ume63lsc"]);
  });
});
