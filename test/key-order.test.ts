import { describe, expect, it } from "bun:test";
import { join } from "node:path";

import { type ChildNode, type Container, parse } from "postcss";

import { generateRtlStyles } from "./rtl-styles.ts";
import {
  projectRoot,
  type StyleTransformOptions,
  transformStyles,
} from "./wyw-transform.ts";

/**
 * A nested key wins over a declaration of its level, wherever the two stand in the
 * style: stylis writes the declarations first, and so does the text that dx-styles
 * gives to a build without stylis.
 *
 * Needs the compiled processors: run `bun run build:wyw` first.
 */

const cascade = { layer: "acme", preprocessor: "none" };
/** The builds that write the text of dx-styles as it is. */
const builds: Readonly<Record<string, StyleTransformOptions>> = {
  "a function as the preprocessor": {
    preprocessor: (selector, cssText) => `${selector}{${cssText}}`,
  },
  "preprocessor none": { preprocessor: "none" },
  "preprocessor none, under cascade": {
    dxStyles: { cascade },
    preprocessor: "none",
  },
};

const build = async (body: string, options?: StyleTransformOptions) =>
  (
    await transformStyles(
      `import { createGlobalTheme, createTheme, createTokenContract, css, recipe, slotRecipe } from "dx-styles";\n${body}`,
      join(projectRoot, "test/fixtures/key-order/styles.ts"),
      options,
    )
  ).cssText;

/** The declarations that stand after a rule or an at-rule of the same block. */
function readLateDeclarations(container: Container): string[] {
  const nodes = container.nodes as readonly ChildNode[];
  const firstBlock = nodes.findIndex((node) => "nodes" in node);

  return nodes.flatMap((node, index) => {
    if (node.type === "decl") {
      return firstBlock !== -1 && index > firstBlock
        ? [`${node.prop}: ${node.value}`]
        : [];
    }

    return "nodes" in node ? readLateDeclarations(node as Container) : [];
  });
}

const nested = '{ color: "blue", "&:hover": { zIndex: 1 }, opacity: 1 }';
const style = `{ "@media print": ${nested}, "&:hover": ${nested}, "@layer reset": { "& > *": ${nested} }, color: "red" }`;
const theme =
  '{ gap: "1px" }, { extra: { "@media print": { "@supports (gap: 1px)": { "--x": "1" }, "--y": "2" }, "--z": "3" } }';
const contract =
  'const tokens = createTokenContract({ gap: null }, { prefix: "acme" });\n';

/** Each has a declaration after a nested key, and `count` declarations in all. */
const bodies: Readonly<Record<string, readonly [body: string, count: number]>> =
  {
    "css()": [`export const root = css(${style});`, 10],
    "css() with a composed style": [
      'const base = css({ "@media print": { color: "blue" } });\nexport const root = css(base, { color: "red" });',
      3,
    ],
    'css() with a ":global()" block': [
      `export const root = css({ ":global()": { ".k": ${nested}, ".l": { "& .m": { top: 1 }, top: 2 } }, color: "red" });`,
      6,
    ],
    "css() with $rtl": [
      `export const root = css({ $rtl: true, "@media print": { "&:dir(rtl)": { left: 1 }, left: 2, padding: 1, paddingRight: 3, paddingTop: 4 }, left: 5 });`,
      6,
    ],
    "css() with $rtl below & :global()": [
      `export const root = css({ $rtl: true, "& :global(.d)": { "@media print": { left: 1, "&:dir(rtl)": { left: 2 }, right: 3 }, left: 4 }, left: 5 });`,
      5,
    ],
    "recipe()": [
      `export const root = recipe({ base: ${nested}, variants: { size: { sm: ${nested} } }, compoundVariants: [{ size: "sm", css: ${nested} }] });`,
      9,
    ],
    "slotRecipe()": [
      `export const root = slotRecipe({ slots: ["a"], base: { a: ${nested} }, variants: { size: { sm: { a: ${nested} } } }, compoundVariants: [{ size: "sm", css: { a: ${nested} } }] });`,
      9,
    ],
    "createTheme()": [
      `${contract}export const root = createTheme(tokens, ${theme});`,
      4,
    ],
    "createGlobalTheme()": [
      `${contract}createGlobalTheme(":root", tokens, ${theme});`,
      4,
    ],
  };

describe("the declarations of a style stand before its nested keys", () => {
  for (const [buildName, options] of Object.entries(builds)) {
    for (const [name, [body, count]] of Object.entries(bodies)) {
      it(`${name}, ${buildName}`, async () => {
        const root = parse(await build(body, options));
        let found = 0;
        root.walkDecls(() => {
          found += 1;
        });

        expect(readLateDeclarations(root)).toEqual([]);
        expect(found).toBe(count);
      });
    }
  }

  it("in 200 random styles, with $rtl and without", async () => {
    for (const [index, random] of generateRtlStyles(20261225, 200).entries()) {
      const body = `export const root = css(${JSON.stringify(index % 2 === 0 ? random : { $rtl: true, ...random })});`;

      expect(
        readLateDeclarations(
          parse(await build(body, { preprocessor: "none" })),
        ),
        body,
      ).toEqual([]);
    }
  });
});
