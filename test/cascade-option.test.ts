import { describe, expect, it } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { compile, serialize, stringify } from "stylis";

import { dxStylesProcessors } from "dx-styles";
import { dxStylesProcessors as testSupportProcessors } from "dx-styles/test-support";

import { checkSublayerRange } from "../src/theme-core.ts";
import {
  hasStatementInsideStyleRule,
  layerOfDeclaration,
  layerStatements,
  selectorOfDeclaration,
  selectorsOfDeclaration,
} from "./cascade-css.ts";
import { isWywAtLeast } from "./wyw-version.ts";
import { errorOf, projectRoot, transformStyles } from "./wyw-transform.ts";

type Preprocessor = "none" | "stylis";

const fixture = (name: string) => join(projectRoot, "test/fixtures/cascade", `${name}.styles.ts`);

const header = `import { createGlobalTheme, createTheme, createTokenContract, createVar, css, defineParts, extendParts, keyframes, recipe, slotRecipe } from "dx-styles";\n`;

function build(
  body: string,
  name: string,
  dxStyles: Readonly<Record<string, unknown>>,
  preprocessor: Preprocessor = "stylis",
) {
  return transformStyles(`${header}${body}`, fixture(name), { dxStyles, preprocessor });
}

function buildCascade(
  body: string,
  name: string,
  cascade: Readonly<Record<string, unknown>> = { layer: "acme" },
  preprocessor: Preprocessor = "stylis",
) {
  return build(body, name, { cascade: { ...cascade, preprocessor } }, preprocessor);
}

function cascadeError(
  body: string,
  name: string,
  cascade: Readonly<Record<string, unknown>> = { layer: "acme" },
  preprocessor: Preprocessor = "stylis",
) {
  return errorOf(() => buildCascade(body, name, cascade, preprocessor));
}

/**
 * The error of a style key, which names the module file first: the file is
 * checked here and left out of the message that the caller compares.
 */
async function styleKeyError(
  body: string,
  name: string,
  cascade: Readonly<Record<string, unknown>> = { layer: "acme" },
  preprocessor: Preprocessor = "stylis",
) {
  const message = await cascadeError(body, name, cascade, preprocessor);
  const file = `dx-styles: test/fixtures/cascade/${name}.styles.ts: `;

  expect(message.startsWith(file)).toBe(true);
  return `dx-styles: ${message.slice(file.length)}`;
}

const plainStyle = `export const root = css({ color: "red" });\n`;
const roleList = ["tokens", "themes", "components"];
const orderStatement = "@layer acme { @layer tokens, themes, components; }";

describe("dxStylesProcessors()", () => {
  it("returns the options under dxStyles, from the root entry and from test-support", () => {
    const options = { cascade: { after: ["northwind"], layer: "acme" }, minifyClassNames: true };

    expect(dxStylesProcessors(options)).toEqual({ dxStyles: options });
    expect(testSupportProcessors(options)).toEqual({ dxStyles: options });
  });
});

describe("cascade option errors", () => {
  it("refuses a cascade.layer that breaks the name rule of the 1.x layer option", async () => {
    for (const layer of ["", "vendor..acme", "1acme", "acme.revert", "revert-rule", "acme.Revert-Rule", "ac me", 4]) {
      expect(await cascadeError(plainStyle, "layer-name", { layer })).toBe(
        `dx-styles: cascade.layer must be a CSS layer name such as "acme" or "vendor.acme" (CSS identifiers joined by dots, none a CSS-wide keyword), got ${JSON.stringify(layer)}.`,
      );
    }
  });

  it("takes the names of the 1.x layer option, dots included", async () => {
    for (const layer of ["acme", "vendor.acme", "--acme", "_acme-2", "acme.στοιχεία"]) {
      const { cssText } = await buildCascade(plainStyle, "layer-name-ok", { layer });
      expect(layerStatements(cssText)[0]).toEqual(roleList.map((role) => `${layer}.${role}`));
    }
  });

  it("refuses a sublayer name that is empty, dotted, a CSS-wide keyword or not an identifier", async () => {
    for (const name of ["", "con.trast", "inherit", "revert-rule", "1x", "a b"]) {
      expect(
        await cascadeError(plainStyle, "sublayer-name", {
          layer: "acme",
          sublayers: ["tokens", "themes", name, "components"],
        }),
      ).toBe(
        `dx-styles: cascade.sublayers names ${JSON.stringify(name)}, which is not a sublayer name: each sublayer is one CSS identifier without dots and not a CSS-wide keyword, such as "contrast".`,
      );
    }
  });

  it("refuses a sublayer listed twice", async () => {
    expect(
      await cascadeError(plainStyle, "sublayer-twice", {
        layer: "acme",
        sublayers: ["tokens", "themes", "contrast", "contrast", "components"],
      }),
    ).toBe(`dx-styles: cascade.sublayers lists "contrast" twice. List each sublayer once.`);
  });

  it("refuses a list without the three roles", async () => {
    expect(
      await cascadeError(plainStyle, "sublayer-lacks-role", {
        layer: "acme",
        sublayers: ["tokens", "components"],
      }),
    ).toBe(
      `dx-styles: cascade.sublayers ["tokens","components"] lacks the role "themes". cascade always declares the roles "tokens", "themes" and "components", in that order, and extra names may go anywhere around them: add it to the list.`,
    );
  });

  it("refuses the roles out of order", async () => {
    expect(
      await cascadeError(plainStyle, "sublayer-order", {
        layer: "acme",
        sublayers: ["themes", "tokens", "components"],
      }),
    ).toBe(
      `dx-styles: cascade.sublayers ["themes","tokens","components"] lists the roles out of order. cascade always declares the roles "tokens", "themes" and "components", in that order, and extra names may go anywhere around them: list them as ["tokens","themes","components"].`,
    );
  });

  it("refuses an empty sublayers list, naming the role list and the 1.x layer option", async () => {
    expect(
      await cascadeError(plainStyle, "sublayer-empty", { layer: "acme", sublayers: [] }),
    ).toBe(
      `dx-styles: cascade.sublayers is empty. cascade always declares the roles "tokens", "themes" and "components": leave sublayers out for those three, add your own names around them, or use the 1.x layer option for one layer without sublayers.`,
    );
  });

  it("refuses layer and cascade together", async () => {
    expect(
      await errorOf(() => build(plainStyle, "layer-and-cascade", { cascade: { layer: "acme" }, layer: "acme" })),
    ).toBe(
      `dx-styles: processors.dxStyles sets both layer and cascade. cascade.layer takes the name of the 1.x layer option and adds the roles and the order statement: remove layer, or remove cascade to keep the 1.x output.`,
    );
  });

  it("refuses cascade with the atomic output, saying that an atom's name carries no layer", async () => {
    expect(
      await errorOf(() =>
        build(plainStyle, "cascade-atomic", { cascade: { layer: "acme" }, output: "atomic" }),
      ),
    ).toBe(
      `dx-styles: cascade is not available with output: "atomic". An atom's name carries no layer, so a layered build and an unlayered build would share atoms on one page. A library that wants layers ships the semantic output: remove output: "atomic", or remove cascade.`,
    );
  });

  it("refuses a preprocessor other than stylis and none", async () => {
    expect(
      await errorOf(() =>
        build(plainStyle, "preprocessor-value", { cascade: { layer: "acme", preprocessor: "postcss" } }),
      ),
    ).toBe(
      `dx-styles: cascade.preprocessor must be "stylis" or "none", got "postcss". Set "none" when WyW runs with preprocessor: "none" or with a custom preprocessor that leaves nested statements in place; otherwise leave it out.`,
    );
  });

  it("refuses anchors and placement, pointing to checkCascade() and the documented statement", async () => {
    for (const key of ["anchors", "placement"]) {
      expect(await cascadeError(plainStyle, `application-${key}`, { [key]: ["app"], layer: "acme" })).toBe(
        `dx-styles: cascade.${key} is not an option: the library's CSS never names the application's layers. Applications write the statement that orders their layers and yours (see "The application's statement" in the dx-styles docs), and checkCascade({ anchors }) reports a wrong order in development.`,
      );
    }
  });

  it("refuses any other unknown key, listing the known keys", async () => {
    expect(await cascadeError(plainStyle, "cascade-unknown", { final: true, layer: "acme" })).toBe(
      `dx-styles: cascade has an unknown key "final". Known keys: layer, sublayers, after, preprocessor.`,
    );
  });

  it("refuses a cascade that is not an object, and an after that is not a list", async () => {
    expect(await errorOf(() => build(plainStyle, "cascade-string", { cascade: "acme" }))).toBe(
      `dx-styles: processors.dxStyles.cascade must be an object such as { layer: "acme" }, got "acme".`,
    );
    expect(await cascadeError(plainStyle, "after-string", { after: "northwind", layer: "acme" })).toBe(
      `dx-styles: cascade.after must be a list of the layers of the kits this build is built on, such as ["acme"], got "northwind".`,
    );
  });

  it("refuses an after entry that is not a CSS layer name, and one listed twice", async () => {
    expect(await cascadeError(plainStyle, "after-name", { after: ["revert-layer"], layer: "acme" })).toBe(
      `dx-styles: cascade.after of dx-styles names "revert-layer", which is not a CSS layer name.`,
    );
    expect(
      await cascadeError(plainStyle, "after-twice", { after: ["northwind", "northwind"], layer: "acme" }),
    ).toBe(`dx-styles: cascade.after of dx-styles names "northwind" twice.`);
  });
});

describe("the closed processor options", () => {
  const calls: Record<string, string> = {
    createGlobalTheme: `const tokens = createTokenContract({ color: { fg: null } }, { prefix: "acme" });\ncreateGlobalTheme(":root", tokens, { color: { fg: "gray" } });\n`,
    createTheme: `const tokens = createTokenContract({ color: { fg: null } }, { prefix: "acme" });\nexport const theme = createTheme(tokens, { color: { fg: "red" } });\n`,
    createTokenContract: `export const tokens = createTokenContract({ color: { fg: null } }, { prefix: "acme" });\n`,
    createVar: `export const size = createVar();\n`,
    defineParts: `export const box = defineParts("acme-box", { root: {} });\n`,
    extendParts: `const box = defineParts("acme-box", { root: {} });\nexport const more = extendParts(box, {});\n`,
    css: plainStyle,
    keyframes: `export const fade = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });\n`,
    recipe: `export const button = recipe({ base: { color: "red" }, variants: { tone: { brand: { color: "blue" } } } });\n`,
    slotRecipe: `export const field = slotRecipe({ slots: ["root"], base: { root: { color: "red" } } });\n`,
  };

  it("fails a misspelled key under processors.dxStyles with the list of known keys, in every call kind", async () => {
    for (const [kind, body] of Object.entries(calls)) {
      for (const dxStyles of [
        { minifyClassname: true },
        { cascade: { layer: "acme" }, minifyClassname: true },
      ]) {
        expect(await errorOf(() => build(body, `closed-${kind}`, dxStyles))).toBe(
          `dx-styles: processors.dxStyles has an unknown key "minifyClassname". Known keys: minifyClassNames, layer, output, cascade. Remove or correct the key.`,
        );
      }
    }
  });

  it("fails a value of a wrong type, which would otherwise build as if it was not set", async () => {
    for (const dxStyles of [true, "atomic", null, [{ layer: "acme" }]]) {
      expect(await errorOf(() => build(plainStyle, "options-type", dxStyles as never))).toBe(
        `dx-styles: processors.dxStyles must be an object of options such as { output: "atomic" }, got ${JSON.stringify(dxStyles)}.`,
      );
    }

    for (const minifyClassNames of ["true", 1, null]) {
      expect(await errorOf(() => build(plainStyle, "minify-type", { minifyClassNames }))).toBe(
        `dx-styles: processors.dxStyles.minifyClassNames must be true or false, got ${JSON.stringify(minifyClassNames)}.`,
      );
    }
  });

  it("builds with a made-up extra key at the top level of WyW's options", async () => {
    const { cssText } = await transformStyles(`${header}${plainStyle}`, fixture("open-top-level"), {
      pluginOptions: { madeUpPluginKey: { anything: true } },
    });

    expect(cssText).toContain("color:red;");
  });
});

describe("sublayers and routing", () => {
  const everyCall = `const tokens = createTokenContract({ color: { fg: null } }, { prefix: "acme" });
createGlobalTheme(":root", tokens, { color: { fg: "gray" } });
export const theme = createTheme(tokens, { color: { fg: "red" } });
export const root = css({ color: "blue" });
export const button = recipe({ base: { color: "green" }, variants: { tone: { brand: { color: "teal" } } }, compoundVariants: [{ tone: "brand", css: { color: "navy" } }] });
export const field = slotRecipe({ slots: ["root"], base: { root: { color: "olive" } }, variants: { size: { sm: { root: { color: "maroon" } } } }, compoundVariants: [{ size: "sm", css: { root: { color: "purple" } } }] });
export const fade = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
export const inline = css({ animation: "acme-inline 1s", "@keyframes acme-inline": { from: { opacity: 0 } } });
`;

  it("declares the roles by default", async () => {
    const { cssText } = await buildCascade(plainStyle, "default-list");
    expect(cssText.startsWith(`${orderStatement}\n`)).toBe(true);
  });

  for (const sublayers of [
    ["tokens", "themes", "components"],
    ["first", "tokens", "themes", "components"],
    ["tokens", "base", "themes", "components"],
    ["tokens", "themes", "contrast", "components"],
    ["tokens", "themes", "components", "utilities"],
  ]) {
    it(`routes every call by role name with the sublayers ${sublayers.join(", ")}`, async () => {
      const { cssText } = await buildCascade(everyCall, `routing-${sublayers.join("-")}`, {
        layer: "acme",
        sublayers,
      });

      expect(layerStatements(cssText)[0]).toEqual(sublayers.map((name) => `acme.${name}`));
      expect(layerOfDeclaration(cssText, "--acme-color-fg", "gray")).toBe("acme.tokens");
      expect(layerOfDeclaration(cssText, "--acme-color-fg", "red")).toBe("acme.themes");
      for (const color of ["blue", "green", "teal", "navy", "olive", "maroon", "purple"]) {
        expect(layerOfDeclaration(cssText, "color", color)).toBe("acme.components");
      }
      // keyframes() and a top-level @keyframes stay outside layers.
      expect(layerOfDeclaration(cssText, "opacity", "0")).toBeNull();
      expect(cssText).toMatch(/(?:^|\n|\})@keyframes acme-inline-inline_[\w-]+\{/u);

      // Names other than the roles get no call.
      const layered = [...cssText.matchAll(/@layer ([\w.-]+)\{/gu)].map((match) => match[1]);
      expect(new Set(layered)).toEqual(new Set(["acme.tokens", "acme.themes", "acme.components"]));
    });
  }

  it("writes every name of a dotted layer in full, in the statement and in the blocks", async () => {
    const { cssText } = await buildCascade(everyCall, "dotted-layer", { layer: "vendor.acme" });

    expect(layerStatements(cssText)[0]).toEqual([
      "vendor.acme.tokens",
      "vendor.acme.themes",
      "vendor.acme.components",
    ]);
    expect(layerOfDeclaration(cssText, "color", "blue")).toBe("vendor.acme.components");
    expect(cssText).toContain("@layer vendor.acme.components{");
    expect(cssText).not.toMatch(/@layer vendor\{|@layer acme\{/u);
  });

  it("keeps the 1.x output with neither option and with the 1.x layer option", async () => {
    const plain = await build(everyCall, "routing-none", {});
    expect(plain.cssText).not.toContain("@layer");

    const layered = await build(everyCall, "routing-1x", { layer: "dx" });
    expect(layerStatements(layered.cssText)).toEqual([]);
    expect(layerOfDeclaration(layered.cssText, "--acme-color-fg", "red")).toBe("dx");
    expect(layerOfDeclaration(layered.cssText, "color", "blue")).toBe("dx");
    expect(layerOfDeclaration(layered.cssText, "opacity", "0")).toBeNull();
  });
});

describe("the range rule of the theme calls", () => {
  it("lets a global theme name any declared sublayer before components", () => {
    const list = ["first", "tokens", "base", "themes", "components", "utilities"];

    for (const sublayer of ["first", "tokens", "base", "themes"]) {
      expect(() => checkSublayerRange("createGlobalTheme", sublayer, list)).not.toThrow();
    }
    for (const sublayer of ["components", "utilities", "other"]) {
      expect(() => checkSublayerRange("createGlobalTheme", sublayer, list)).toThrow(
        `dx-styles: createGlobalTheme() names the sublayer "${sublayer}", outside its range: a sublayer declared before "components" (here: first, tokens, base, themes).`,
      );
    }
  });

  it("lets a theme class name themes or a declared sublayer between themes and components", () => {
    const list = ["first", "tokens", "base", "themes", "contrast", "components", "utilities"];

    for (const sublayer of ["themes", "contrast"]) {
      expect(() => checkSublayerRange("createTheme", sublayer, list)).not.toThrow();
    }
    for (const sublayer of ["first", "tokens", "base", "components", "utilities", "other"]) {
      expect(() => checkSublayerRange("createTheme", sublayer, list)).toThrow(
        `dx-styles: createTheme() names the sublayer "${sublayer}", outside its range: "themes", or a sublayer declared between "themes" and "components" (here: themes, contrast).`,
      );
    }
  });

  it("checks the roles and the form of a name where the declared list is not known", () => {
    for (const sublayer of ["tokens", "themes", "contrast"]) {
      expect(() => checkSublayerRange("createGlobalTheme", sublayer)).not.toThrow();
    }
    expect(() => checkSublayerRange("createGlobalTheme", "components")).toThrow(
      `dx-styles: createGlobalTheme() names the sublayer "components", outside its range: a sublayer declared before "components".`,
    );
    for (const sublayer of ["tokens", "components", "a.b", "inherit"]) {
      expect(() => checkSublayerRange("createTheme", sublayer)).toThrow(
        `dx-styles: createTheme() names the sublayer "${sublayer}", outside its range: "themes", or a sublayer declared between "themes" and "components".`,
      );
    }
  });
});

describe("the order statement", () => {
  const contract = `export const tokens = createTokenContract({ color: { fg: null } }, { prefix: "acme" });\n`;
  const calls = [
    `createGlobalTheme(":root", tokens, { color: { fg: "gray" } });`,
    `export const theme = createTheme(tokens, { color: { fg: "red" } });`,
    `export const root = css({ color: "blue", "&:hover": { color: "navy" } });`,
    `export const button = recipe({ base: { color: "green" }, variants: { size: { 1: { color: "teal" } } } });`,
    `export const field = slotRecipe({ slots: ["root"], base: { root: { color: "olive" } } });`,
    `export const fade = keyframes({ from: { opacity: 0 } });`,
    `export const empty = css({});`,
  ];
  const layeredCalls = `${contract}${calls.join("\n")}\n`;
  /** Where the statements and the layer blocks of the calls stand in a module's CSS. */
  const orderOf = (cssText: string) => ({
    blocks: [...cssText.matchAll(/@layer acme\.(?:tokens|themes|components)\{/gu)].map(({ index }) => index),
    statements: [...cssText.matchAll(/@layer [^{};]+;/gu)].map(({ index }) => index),
  });

  it("names the declared list in full, with an extra name", async () => {
    const { cssText } = await buildCascade(plainStyle, "statement-extra", {
      layer: "acme",
      sublayers: ["tokens", "themes", "contrast", "components"],
    });

    expect(cssText.startsWith("@layer acme { @layer tokens, themes, contrast, components; }\n")).toBe(true);
  });

  // Every call puts the statement in front of its rules, and WyW prints equal rules once, where the first
  // stands. The order of the sublayers relies on that, with every preprocessor that WyW takes.
  const preprocessors = {
    "a function": ["stylis", (selector: string, text: string) => serialize(compile(`${selector}{${text}}`), stringify)],
    none: ["none", "none"],
    stylis: ["stylis", "stylis"],
  } as const;

  for (const [name, [preprocessor, wywPreprocessor]] of Object.entries(preprocessors)) {
    it(`stands once in a module, before every layer block, whichever call is first, with ${name}`, async () => {
      for (const [index] of calls.entries()) {
        const turned = [...calls.slice(index), ...calls.slice(0, index)];
        const { cssText } = await transformStyles(`${header}${contract}${turned.join("\n")}\n`, fixture("statement-once"), {
          dxStyles: { cascade: { layer: "acme", preprocessor } },
          preprocessor: wywPreprocessor,
        });
        const { blocks, statements } = orderOf(cssText);

        expect(blocks.length).toBe(6);
        expect(statements.length).toBe(1);
        expect(statements[0]).toBeLessThan(Math.min(...blocks));
        expect(layerStatements(cssText)).toEqual([roleList.map((role) => `acme.${role}`)]);
      }
    });
  }

  it("opens a module that uses the styles of another one", async () => {
    const dir = join(projectRoot, ".tmp/cascade-option");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "base.styles.ts"), `${header}${layeredCalls}`);
    const { cssText } = await transformStyles(
      `${header}import { button, fade, root, tokens } from "./base.styles.ts";
export const card = css(root, { animation: \`\${fade} 1s\`, color: tokens.color.fg });
export const link = recipe({ base: { color: "pink" } });
export { button };
`,
      join(dir, "card.styles.ts"),
      { dxStyles: { cascade: { layer: "acme" } } },
    );

    expect(cssText.startsWith(`${orderStatement}\n@layer acme.components{`)).toBe(true);
    expect(orderOf(cssText).statements.length).toBe(1);
  });

  it("is left out of a module whose rules have no text", async () => {
    expect((await buildCascade(`export const empty = css({});\n`, "no-text")).cssText.trim()).toBe("");
  });

  it("puts no statement inside a style rule under none", async () => {
    const { cssText } = await buildCascade(layeredCalls, "carrier-none", { layer: "acme" }, "none");

    expect(cssText.startsWith(`${orderStatement}\n`)).toBe(true);
    expect(hasStatementInsideStyleRule(cssText)).toBe(false);
    expect(layerStatements(cssText)).toEqual([roleList.map((role) => `acme.${role}`)]);
    expect(layerOfDeclaration(cssText, "color", "blue")).toBe("acme.components");
  });

  it("opens the file with the verbatim statement when keyframes() comes before the first layered call", async () => {
    for (const preprocessor of ["stylis", "none"] as const) {
      const { cssText } = await buildCascade(
        `export const fade = keyframes({ from: { opacity: 0 } });\n${plainStyle}`,
        `keyframes-first-${preprocessor}`,
        { layer: "acme" },
        preprocessor,
      );

      expect(cssText.startsWith(`${orderStatement}\n`)).toBe(true);
    }
  });

  it("opens a file whose only call is keyframes() with the statement", async () => {
    const { cssText } = await buildCascade(
      `export const fade = keyframes({ from: { opacity: 0 } });\n`,
      "keyframes-only",
    );

    expect(cssText.startsWith(`${orderStatement}\n`)).toBe(true);
    expect(layerOfDeclaration(cssText, "opacity", "0")).toBeNull();
  });

  it("gives the same statement for after: [] as a build without after", async () => {
    const without = await buildCascade(plainStyle, "after-empty");
    const empty = await buildCascade(plainStyle, "after-empty", { after: [], layer: "acme" });

    expect(empty.cssText).toBe(without.cssText);
  });

  it("maps the statement's line to the style module in the CSS source map", async () => {
    const { cssSourceMapText, cssText } = await buildCascade(
      `\n\n${plainStyle}`,
      "source-map",
    );
    const map = JSON.parse(cssSourceMapText ?? "{}") as {
      readonly mappings: string;
      readonly sources: readonly string[];
    };

    expect(cssText.split("\n")[0]).toBe(orderStatement);
    expect(map.sources).toEqual([fixture("source-map")]);
    // The first segment of the first generated line: column 0 of source 0, at
    // the line of the css() call (the fourth line, 0-based 3, of the module).
    const [firstSegment] = map.mappings.split(";")[0].split(",");
    expect(decodeVlq(firstSegment).slice(0, 3)).toEqual([0, 0, 3]);
  });
});

function decodeVlq(segment: string): number[] {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const values: number[] = [];
  let value = 0;
  let shift = 0;

  for (const char of segment) {
    const digit = alphabet.indexOf(char);
    value += (digit & 31) << shift;

    if ((digit & 32) === 0) {
      values.push(value & 1 ? -(value >> 1) : value >> 1);
      value = 0;
      shift = 0;
    } else {
      shift += 5;
    }
  }

  return values;
}

describe("@layer reset", () => {
  const positions: Record<string, string> = {
    "at the top of a style": `export const root = css({ color: "blue", "@layer reset": { "& > *": { margin: 1 } } });\n`,
    "inside @media": `export const root = css({ color: "blue", "@media (min-width: 1px)": { "@layer reset": { "& > *": { margin: 1 } } } });\n`,
    "inside &:hover": `export const root = css({ color: "blue", "&:hover": { "@layer reset": { "& > *": { margin: 1 } } } });\n`,
  };

  for (const preprocessor of ["stylis", "none"] as const) {
    for (const [position, body] of Object.entries(positions)) {
      it(`lands in <layer>.components.reset ${position} with ${preprocessor}`, async () => {
        const { cssText } = await buildCascade(body, `reset-${preprocessor}`, { layer: "acme" }, preprocessor);

        expect(layerOfDeclaration(cssText, "margin", "1px")).toBe("acme.components.reset");
        expect(layerOfDeclaration(cssText, "color", "blue")).toBe("acme.components");
      });
    }

    it(`lands in vendor.acme.components.reset under a dotted layer with ${preprocessor}`, async () => {
      const { cssText } = await buildCascade(
        positions["at the top of a style"],
        `reset-dotted-${preprocessor}`,
        { layer: "vendor.acme" },
        preprocessor,
      );

      expect(layerOfDeclaration(cssText, "margin", "1px")).toBe("vendor.acme.components.reset");
    });
  }
});

describe("nested layers other than reset", () => {
  const cases: Record<string, readonly [string, string]> = {
    "another name": [`{ "@layer inner": { color: "red" } }`, "another name is not allowed"],
    "a dotted name": [`{ "@layer reset.inner": { color: "red" } }`, "a dotted name or a name list is not allowed"],
    "a name list": [`{ "@layer reset, inner": { color: "red" } }`, "a dotted name or a name list is not allowed"],
    "an anonymous layer": [`{ "@layer": { color: "red" } }`, "an anonymous @layer is not allowed"],
    "a layer inside reset": [`{ "@layer reset": { "@layer reset": { color: "red" } } }`, "a @layer inside reset is not allowed"],
    "a statement in a style": [`{ "@layer a, b": "" , color: "red" }`, "a @layer statement is not allowed in a style"],
    "another name deep inside": [`{ "&:hover": { "@media (min-width: 1px)": { "@layer inner": { color: "red" } } } }`, "another name is not allowed"],
  };

  for (const [name, [style, reason]] of Object.entries(cases)) {
    it(`fails for ${name}, naming reset and the 1.x layer option`, async () => {
      const key = /"(@layer[^"]*)"(?![\s\S]*"@layer)/u.exec(style)?.[1] ?? "";
      for (const preprocessor of ["stylis", "none"] as const) {
        expect(
          await styleKeyError(`export const probe = css(${style});\n`, "nested-layer", { layer: "acme" }, preprocessor),
        ).toBe(
          `dx-styles: css() "probe" uses "${key}". Under cascade a style may open one nested layer, @layer reset { … }, which lands in acme.components.reset and ranks below the component rules; ${reason}. Rename the layer reset if it normalizes the library's own parts, or keep the 1.x layer option, without cascade, for free nested layer names.`,
        );
      }
    });
  }

  const inner = `{ "@layer inner": { color: "red" } }`;
  const callSites: Record<string, readonly [string, string]> = {
    "a recipe base": [`export const b = recipe({ base: ${inner} });`, `recipe() "b" base`],
    "a recipe variant": [`export const b = recipe({ variants: { tone: { brand: ${inner} } } });`, `recipe() "b" variant "tone.brand"`],
    "a recipe compound variant": [
      `export const b = recipe({ variants: { tone: { brand: {} } }, compoundVariants: [{ tone: "brand", css: ${inner} }] });`,
      `recipe() "b" compound variant #0`,
    ],
    "a slotRecipe base slot": [`export const f = slotRecipe({ slots: ["root"], base: { root: ${inner} } });`, `slotRecipe() "f" base slot "root"`],
    "a slotRecipe variant slot": [
      `export const f = slotRecipe({ slots: ["root"], variants: { size: { sm: { root: ${inner} } } } });`,
      `slotRecipe() "f" variant "size.sm" slot "root"`,
    ],
    "a slotRecipe compound slot": [
      `export const f = slotRecipe({ slots: ["root"], variants: { size: { sm: {} } }, compoundVariants: [{ size: "sm", css: { root: ${inner} } }] });`,
      `slotRecipe() "f" compound variant #0 slot "root"`,
    ],
  };

  for (const [site, [body, place]] of Object.entries(callSites)) {
    it(`checks the keys of ${site}, naming its place`, async () => {
      expect(await styleKeyError(`${body}\n`, "nested-layer-call-sites")).toBe(
        `dx-styles: ${place} uses "@layer inner". Under cascade a style may open one nested layer, @layer reset { … }, which lands in acme.components.reset and ranks below the component rules; another name is not allowed. Rename the layer reset if it normalizes the library's own parts, or keep the 1.x layer option, without cascade, for free nested layer names.`,
      );
    });
  }

  it("names a virtual module as it is given, without a leading \\0", async () => {
    for (const filename of ["virtual:acme-theme.ts", "\0virtual:acme-theme.ts"]) {
      const message = await errorOf(() =>
        transformStyles(`${header}export const probe = css(${inner});\n`, filename, {
          dxStyles: { cascade: { layer: "acme", preprocessor: "stylis" } },
        }),
      );

      expect(message.startsWith(`dx-styles: virtual:acme-theme.ts: css() "probe" uses "@layer inner".`)).toBe(true);
    }
  });

  it("keeps free nested names under the 1.x layer option", async () => {
    const { cssText } = await build(`export const probe = css({ "@layer inner": { color: "red" } });\n`, "nested-1x", {
      layer: "dx",
    });

    expect(layerOfDeclaration(cssText, "color", "red")).toBe("dx.inner");
  });
});

describe("the at-rule fixture", () => {
  const noneMessage = (key: string) =>
    `dx-styles: css() "probe" uses "${key}". With cascade.preprocessor "none" the rule stays inside the style rule, where CSS does not allow it, and browsers drop it. Build with WyW's stylis preprocessor, or write the rule in a CSS file inside @layer acme.components { … }.`;
  const noneKeyframes = (key: string) =>
    `dx-styles: css() "probe" uses "${key}". With cascade.preprocessor "none" the rule stays inside the style rule, where CSS does not allow it, and browsers drop it. Use keyframes(), or build with WyW's stylis preprocessor and write the key at the top level of the style.`;
  const noneFileOnly = (key: string) =>
    `dx-styles: css() "probe" uses "${key}". With cascade.preprocessor "none" the rule stays inside the style rule, where CSS does not allow it, and browsers drop it. Write the rule in a CSS file inside @layer acme.components { … }.`;
  const stylisKeyframes = (key: string, parent: string) =>
    `dx-styles: css() "probe" uses "${key}" inside "${parent}". WyW renames a @keyframes rule there but not the animations that use it, so they never run. Write the key at the top level of the style, or use keyframes().`;
  const stylisFeatureValues = (key: string) =>
    `dx-styles: css() "probe" uses "${key}". WyW's stylis preprocessor drops its @styleset, @stylistic and @swash blocks, and the rule when no other block is left. Write it in a CSS file inside @layer acme.components { … }.`;

  const probe = (style: string) => `export const probe = css(${style});\n`;
  const stylisBuild = (style: string, name: string) => buildCascade(probe(style), name);
  const stylisError = (style: string, name: string) => styleKeyError(probe(style), name);
  const noneError = (style: string, name: string) =>
    styleKeyError(probe(style), name, { layer: "acme" }, "none");

  it("a top-level @keyframes goes after the layer block, the animation renamed with it", async () => {
    const style = `{ animation: "acme-fade 1s", "@keyframes acme-fade": { from: { opacity: 0 }, to: { opacity: 1 } } }`;
    const { cssText } = await stylisBuild(style, "keyframes-top");
    const name = /animation:(acme-fade-probe_[\w-]+) 1s;/u.exec(cssText)?.[1];

    expect(name).toBeDefined();
    expect(cssText).toMatch(new RegExp(`\\}\\}(?:@-webkit-keyframes [\\w-]+\\{[^@]*\\}\\})?@keyframes ${name}\\{`, "u"));
    expect(layerOfDeclaration(cssText, "opacity", "0")).toBeNull();
    expect(await noneError(style, "keyframes-top")).toBe(noneKeyframes("@keyframes acme-fade"));
  });

  it("a @keyframes key inside a selector key fails under both", async () => {
    const style = `{ "&.acme-on": { animation: "acme-grow 1s", "@keyframes acme-grow": { from: { opacity: 0 } } } }`;
    expect(await stylisError(style, "keyframes-in-selector")).toBe(stylisKeyframes("@keyframes acme-grow", "&.acme-on"));
    expect(await noneError(style, "keyframes-in-selector")).toBe(noneKeyframes("@keyframes acme-grow"));
  });

  it("a @keyframes key inside each nestable at-rule fails under both, before the nested-layer check", async () => {
    for (const parent of [
      "@media (min-width: 1px)",
      "@supports (display: grid)",
      "@container (min-width: 1px)",
      "@layer inner",
    ]) {
      const style = `{ "${parent}": { animation: "acme-blink 1s", "@keyframes acme-blink": { from: { opacity: 0 } } } }`;
      expect(await stylisError(style, "keyframes-in-at-rule")).toBe(stylisKeyframes("@keyframes acme-blink", parent));
      expect(await noneError(style, "keyframes-in-at-rule")).toBe(noneKeyframes("@keyframes acme-blink"));
    }
  });

  it("a @keyframes key of one style stays local to it", async () => {
    const body = `export const owner = css({ animation: "acme-pulse 1s", "@keyframes acme-pulse": { from: { opacity: 0 } } });
export const other = css({ animation: "acme-pulse 2s" });
`;
    const { cssText } = await buildCascade(body, "keyframes-local");

    expect(cssText).toMatch(/\.other_[\w-]+\{(?:-webkit-animation:acme-pulse 2s;)?animation:acme-pulse 2s;\}/u);
    expect(cssText).not.toMatch(/@keyframes acme-pulse\{/u);
    expect(await styleKeyError(body, "keyframes-local", { layer: "acme" }, "none")).toBe(
      `dx-styles: css() "owner" uses "@keyframes acme-pulse". With cascade.preprocessor "none" the rule stays inside the style rule, where CSS does not allow it, and browsers drop it. Use keyframes(), or build with WyW's stylis preprocessor and write the key at the top level of the style.`,
    );
  });

  const inLayerBlock: Record<string, readonly [string, string, string]> = {
    "font-face": [`{ "@font-face": { fontFamily: "AcmeProbe", src: "url(data:font/woff2;base64,AA==)" } }`, "@font-face", "font-family"],
    "property": [`{ "@property --acme-size": { syntax: '"<length>"', inherits: "false", initialValue: "4px" }, width: "var(--acme-size)" }`, "@property --acme-size", "initial-value"],
    "counter-style": [`{ "@counter-style acme-wide": { system: "cyclic", symbols: '"*"', suffix: '" "' } }`, "@counter-style acme-wide", "system"],
    "page": [`{ "@page": { margin: "1cm" } }`, "@page", "margin"],
    "font-palette-values": [`{ "@font-palette-values --acme-pal": { fontFamily: "AcmeProbe", basePalette: 0 } }`, "@font-palette-values --acme-pal", "base-palette"],
    "position-try": [`{ "@position-try --acme-flip-up": { bottom: "anchor(top)" }, positionTryFallbacks: "--acme-flip-up" }`, "@position-try --acme-flip-up", "bottom"],
  };

  for (const [row, [style, key, property]] of Object.entries(inLayerBlock)) {
    it(`"${key}" lands in the layer block with stylis and fails under none`, async () => {
      const { cssText } = await stylisBuild(style, row);
      const atRule = key.split(" ")[0];

      expect(cssText).toMatch(new RegExp(`@layer acme\\.components\\{[^]*${atRule}[^{]*\\{[^}]*${property}:`, "u"));
      expect(await noneError(style, row)).toBe(noneMessage(key));
    });
  }

  it("@font-feature-values fails under stylis and under none, with a @styleset block and with @ornaments only", async () => {
    for (const block of [`"@styleset": { nice: 1 }`, `"@ornaments": { fancy: 1 }`]) {
      const style = `{ "@font-feature-values AcmeProbe": { ${block} } }`;
      expect(await stylisError(style, "font-feature-values")).toBe(stylisFeatureValues("@font-feature-values AcmeProbe"));
      expect(await noneError(style, "font-feature-values")).toBe(noneFileOnly("@font-feature-values AcmeProbe"));
    }
  });

  it("@scope gives the style's selector inside the scope root with stylis and fails under none", async () => {
    const style = `{ "@scope (.acme-root)": { color: "red" } }`;
    const { cssText } = await stylisBuild(style, "scope");

    expect(cssText).toMatch(/@layer acme\.components\{@scope \(\.acme-root\)\{\.probe_[\w-]+\{color:red;\}\}\}/u);
    expect(await noneError(style, "scope")).toBe(
      `dx-styles: css() "probe" uses "@scope (.acme-root)". With cascade.preprocessor "none" the rule stays nested in the style rule, where it styles matching elements inside the styled element, not the styled element inside a scope root as with stylis. Build with WyW's stylis preprocessor, or write the rule in a CSS file inside @layer acme.components { … }.`,
    );
  });

  it("@view-transition and an unknown at-rule fail under none, the unknown one in its own form", async () => {
    expect(await noneError(`{ "@view-transition": { navigation: "auto" } }`, "view-transition")).toBe(
      noneMessage("@view-transition"),
    );
    expect(await noneError(`{ "@acme-x": { color: "red" } }`, "view-transition")).toBe(noneFileOnly("@acme-x"));
  });

  it("the five nestable at-rules build under both, flattened with stylis and nested under none", async () => {
    const style = `{ "@media (min-width: 1px)": { color: "red" }, "@supports (display: grid)": { color: "green" }, "@container (min-width: 1px)": { color: "blue" }, "@layer reset": { "& > *": { margin: 0 } }, "@starting-style": { opacity: 0 } }`;
    const stylis = await stylisBuild(style, "nestable-at-rules");
    const none = await buildCascade(probe(style), "nestable-at-rules", { layer: "acme" }, "none");

    expect(stylis.cssText).toMatch(/@media \(min-width: 1px\)\{\.probe_[\w-]+\{color:red;\}\}/u);
    expect(stylis.cssText).toMatch(/@starting-style\{\.probe_[\w-]+\{opacity:0;\}\}/u);
    expect(none.cssText).toMatch(/\.probe_[\w-]+ \{@layer acme\.components\{@media \(min-width: 1px\)\{color:red;\}/u);
    expect(none.cssText).toContain("@starting-style{opacity:0;}");
    for (const { cssText } of [stylis, none]) {
      expect(layerOfDeclaration(cssText, "color", "green")).toBe("acme.components");
      expect(layerOfDeclaration(cssText, "margin", "0")).toBe("acme.components.reset");
    }
  });

  it("a :global() keyframes name passes at any depth with stylis and fails under none", async () => {
    const style = `{ "&.acme-on": { animation: "acme-wave 1s", "@keyframes :global(acme-wave)": { from: { opacity: 0 } } }, "@media (min-width: 1px)": { animation: "acme-wave 2s", "@keyframes :global(acme-wave)": { from: { opacity: 0.5 } } } }`;
    const { cssText } = await stylisBuild(style, "global-keyframes");

    expect(cssText).toMatch(/@layer acme\.components\{[^]*@keyframes acme-wave\{from\{opacity:0;\}\}/u);
    expect(cssText).toMatch(/animation:acme-wave 1s;/u);
    expect(await noneError(style, "global-keyframes")).toBe(noneKeyframes("@keyframes :global(acme-wave)"));
  });

  it("keeps the 1.x behaviour for every row under the 1.x layer option and without an option", async () => {
    const styles = [
      `{ "&.acme-on": { animation: "acme-grow 1s", "@keyframes acme-grow": { from: { opacity: 0 } } } }`,
      `{ "@media (min-width: 1px)": { "@keyframes acme-blink": { from: { opacity: 0 } } } }`,
      `{ "@font-feature-values AcmeProbe": { "@styleset": { nice: 1 } } }`,
      `{ "@scope (.acme-root)": { color: "red" } }`,
    ];

    for (const style of styles) {
      for (const dxStyles of [{}, { layer: "dx" }]) {
        for (const preprocessor of ["stylis", "none"] as const) {
          expect((await build(probe(style), "rows-1x", dxStyles, preprocessor)).cssText).not.toBe("");
        }
      }
    }
  });
});

describe("@media <ident> under cascade", () => {
  it("passes unchanged inside the components wrapper", async () => {
    const { cssText } = await buildCascade(
      `export const root = css({ color: "blue", "@media print": { color: "black" } });\n`,
      "media-ident",
    );

    expect(cssText).toMatch(/@layer acme\.components\{\.root_[\w-]+\{color:blue;\}@media print\{\.root_[\w-]+\{color:black;\}\}\}/u);
  });
});

describe(":global() keys under cascade with stylis", () => {
  const outsideBlock = (key: string) =>
    `dx-styles: css() "probe" uses "${key}". Versions of WyW read :global() keys in different ways, so one form builds: the whole key ":global()", at the top level of a style or inside an at-rule key, with selectors of the whole page as its keys ({ ":global()": { ".acme-chip": { … } } }). A rule of this style's element needs no :global(), since class names in a key stay as you write them: ".acme-dark &" (also in place of "& :global(.acme-dark)"), "&.acme-on", "& > .acme-chip".`;
  const belowSelector = (key: string, parent: string) =>
    `dx-styles: css() "probe" uses "${key}" inside "${parent}". WyW can drop the selector around a :global() rule, which then applies without its condition. Write one key without :global(): ".acme-dark &:hover" for an element around this one, "&:hover .acme-chip" for an element inside it.`;
  const insideBlock = (key: string) =>
    `dx-styles: css() "probe" uses "${key}" inside a ":global()" block. The keys of a ":global()" block are already global selectors, and WyW before 2.9 leaves a :global() in them as text, which browsers drop. Write the selector without :global() (".acme-chip" instead of ":global(.acme-chip)").`;
  const topOfBlock = (key: string) =>
    `dx-styles: css() "probe" uses "${key}" directly inside a ":global()" block. The block has no element for & to stand for, so the rule styles nothing or too much. Move a rule of this style's element out of the block ("& > .acme-chip"), and write a rule of the whole page without & (".acme-chip").`;
  const openEnd = (key: string) =>
    `dx-styles: css() "probe" uses "${key}" directly inside a ":global()" block. An item of the selector is empty, or has a combinator with nothing before or after it. Depending on the version of WyW, the rule is lost or applies to more elements. Move a rule of this style's element out of the block ("& > .acme-chip"), and write a rule of the whole page as the whole selector (".acme-list > .acme-chip", or ":scope > .acme-chip" in @scope).`;
  const belowBlock = (key: string, parent: string) =>
    `dx-styles: css() "probe" uses "${key}" inside "${parent}" in a ":global()" block. WyW before 2.9 reads & in the keys of that block only at the start of a selector: it drops the text before it and breaks a second &. Write the whole selector as a key of the block (".acme-dark .acme-chip").`;
  const noSelector = (property: string) =>
    `dx-styles: css() "probe" sets "${property}" directly inside a ":global()" block. The block has no selector of its own, so the rule is lost. Write the declaration under a selector ({ ":global()": { ".acme-chip": { … } } }).`;
  const probe = (style: string) => `export const probe = css(${style});\n`;

  const failing: Record<string, readonly [string, string]> = {
    ...Object.fromEntries(
      [
        ":global(.acme-chip)",
        "& :global(.acme-dark)",
        ":global() .acme-chip",
        ":global(.acme-dark) &",
        "&:global(.acme-on)",
        "&:hover, :global(.acme-x)::after",
        ".acme-page :global(.acme-chip)",
        ":global(.acme-a) :global(.acme-b)",
        ":global( )",
        ":global(), .acme-b",
        "& :global()",
        ":global():root",
        ":global(.acme-a /* ( */)",
        ":global() /* page */",
        "[title=':global(.acme-a)']",
        "&[data-x /* was :global(.acme-a) */]",
        "&:is(.acme-a, /* :global(.acme-b), */ .acme-c)",
        "&: global(.acme-on)",
        ":global/**/(.acme-dark) &",
      ].map((key) => [`"${key}"`, [`{ ${JSON.stringify(key)}: { color: "red" } }`, outsideBlock(key)]] as const),
    ),
    ":global(<selector>) below &:hover": [`{ "&:hover": { ":global(.acme-chip)": { color: "red" } } }`, belowSelector(":global(.acme-chip)", "&:hover")],
    "a :global() block below &:hover": [`{ "&:hover": { ":global()": { ".acme-chip": { color: "red" } } } }`, belowSelector(":global()", "&:hover")],
    "a :global() block in an at-rule below &:hover, naming &:hover": [`{ "&:hover": { "@media print": { ":global()": { ".acme-chip": { color: "red" } } } } }`, belowSelector(":global()", "&:hover")],
    ":global(<selector>) inside a :global() block": [`{ ":global()": { ":global(.acme-y)": { color: "red" }, ".acme-z": { color: "blue" } } }`, insideBlock(":global(.acme-y)")],
    ":global(<selector>) inside @layer reset inside a :global() block": [`{ "@layer reset": { ":global()": { ":global(html)": { margin: 0 } } } }`, insideBlock(":global(html)")],
    "a comment before the name of :global() inside a :global() block": [`{ ":global()": { ":/**/global(.acme-a)": { color: "red" } } }`, insideBlock(":/**/global(.acme-a)")],
    "a :global() block inside a :global() block": [`{ ":global()": { ":global()": { ".acme-y": { color: "red" } } } }`, insideBlock(":global()")],
    "a :global() block inside @media inside a :global() block": [`{ ":global()": { "@media print": { ":global()": { ".acme-y": { color: "red" } } } } }`, insideBlock(":global()")],
    "& at the start of a key of a block": [`{ ":global()": { "& .acme-a": { color: "red" } } }`, topOfBlock("& .acme-a")],
    "& at the end of a key of a block, inside an at-rule": [`{ ":global()": { "@media print": { ".acme-a &": { color: "red" } } } }`, topOfBlock(".acme-a &")],
    ":dir(rtl) & as a key of a block": [`{ $rtl: true, ":global()": { ":dir(rtl) &": { color: "red" } } }`, topOfBlock(":dir(rtl) &")],
    "a combinator at the start of a key of a block": [`{ ":global()": { "> .acme-chip": { color: "red" } } }`, openEnd("> .acme-chip")],
    "a combinator at the end of a key of a block, inside @scope": [`{ "@scope (.acme-page)": { ":global()": { ".acme-chip >": { color: "red" } } } }`, openEnd(".acme-chip >")],
    "an empty item in a key of a block": [`{ ":global()": { ".acme-a, , .acme-b": { color: "red" } } }`, openEnd(".acme-a, , .acme-b")],
    "text before & below a key of a block": [`{ ":global()": { ".acme-a": { ".acme-b &": { color: "red" } } } }`, belowBlock(".acme-b &", ".acme-a")],
    "text before & in one item of a list below a key of a block": [`{ ":global()": { ".acme-a": { "&:hover, .acme-b &": { color: "red" } } } }`, belowBlock("&:hover, .acme-b &", ".acme-a")],
    "a second & below a key of a block": [`{ ":global()": { ".acme-a": { "& + &": { color: "red" } } } }`, belowBlock("& + &", ".acme-a")],
    "& after an escaped & below a key of a block": [`{ ":global()": { ".acme-a": { "\\\\& &": { color: "red" } } } }`, belowBlock("\\& &", ".acme-a")],
    "a second & inside :not() below a key of a block": [`{ ":global()": { ".acme-a": { "&:not(&.acme-b)": { color: "red" } } } }`, belowBlock("&:not(&.acme-b)", ".acme-a")],
    ":dir(rtl) & below a key of a block without $rtl": [`{ ":global()": { ".acme-a": { "@media print": { ":dir(rtl) &": { color: "red" } } } } }`, belowBlock(":dir(rtl) &", ".acme-a")],
    ":dir(rtl) & below a key of a block under $noflip": [`{ $rtl: true, ":global()": { ".acme-a": { $noflip: true, ":dir(rtl) &": { color: "red" } } } }`, belowBlock(":dir(rtl) &", ".acme-a")],
    ":dir(rtl) & below &:dir(rtl) in a block with $rtl": [`{ $rtl: true, ":global()": { ".acme-a": { "&:dir(rtl)": { ":dir(rtl) &": { color: "red" } } } } }`, belowBlock(":dir(rtl) &", "&:dir(rtl)")],
    ":dir(rtl) & below :dir(rtl) & and an at-rule in a block with $rtl": [`{ $rtl: true, ":global()": { ".acme-a": { ":dir(rtl) &": { "@media print": { ":dir(rtl) &": { color: "red" } } } } } }`, belowBlock(":dir(rtl) &", ":dir(rtl) &")],
    "text before & between comments with quotes below a key of a block": [`{ ":global()": { ".acme-a": { "/* it's */ .acme-b & /* it's */": { color: "red" } } } }`, belowBlock("/* it's */ .acme-b & /* it's */", ".acme-a")],
    "a declaration directly in a block": [`{ ":global()": { color: "red" } }`, noSelector("color")],
    "a custom property in an at-rule of a block": [`{ ":global()": { "@media print": { "--acme-gap": "1px" } } }`, noSelector("--acme-gap")],
  };

  for (const [name, [style, message]] of Object.entries(failing)) {
    it(`fails for ${name}`, async () => {
      expect(await styleKeyError(probe(style), "global-keys")).toBe(message);
    });
  }

  /** Each allowed form, with a declaration it holds and the selector and layer that declaration gets. */
  const allowed: Record<string, readonly [string, string, string, string]> = {
    "the :global() block at the top level": [`{ ":global()": { ".acme-chip": { color: "red", "&:hover": { color: "blue" } } } }`, "color", "blue", ".acme-chip:hover"],
    "the :global() block with white space round the key": [`{ " :global() ": { body: { color: "red" } } }`, "color", "red", "body"],
    "the :global() block inside @media": [`{ "@media (min-width: 1px)": { ":global()": { ".acme-chip": { color: "red" } } } }`, "color", "red", ".acme-chip"],
    "a selector list as a key of a block": [`{ ":global()": { ".acme-a, .acme-b": { color: "red" } } }`, "color", "red", ".acme-a, .acme-b"],
    "a key without & below a key of a block": [`{ ":global()": { ".acme-chip": { ".acme-b": { color: "red" } } } }`, "color", "red", ".acme-chip .acme-b"],
    "a child selector below a key of a block": [`{ ":global()": { ".acme-a": { "> .acme-b": { color: "red" } } } }`, "color", "red", ".acme-a >.acme-b"],
    "a list of keys with & below a key of a block": [`{ ":global()": { ".acme-a": { "& > .acme-b, &__c": { color: "red" } } } }`, "color", "red", ".acme-a>.acme-b, .acme-a__c"],
    "& in a comment of a key below a key of a block": [`{ ":global()": { ".acme-a": { "&:hover /* a & b */": { color: "red" } } } }`, "color", "red", ".acme-a:hover"],
    "& at the start of a key, after a comment, below a key of a block": [`{ ":global()": { ".acme-a": { "/* & */ &:hover": { color: "red" } } } }`, "color", "red", ".acme-a:hover"],
    "& in a quoted string of a :global() block": [`{ ":global()": { "[title='a & b']": { "&[lang='&']": { color: "red" } } } }`, "color", "red", "[title='a & b'][lang='&']"],
    "a :global() block with markers and an unset declaration": [`{ ":global()": { $rtl: true, color: undefined, ":root": { color: "red" } } }`, "color", "red", ":root"],
    "&:dir(rtl) after a comment below a key of a block with $rtl": [`{ $rtl: true, ":global()": { ".acme-a": { marginLeft: 1, "/* x */ &:dir(rtl)": { marginLeft: 2 } } } }`, "margin-left", "2px", ".acme-a:dir(rtl)"],
    ":dir(rtl) & below a key of a block with $rtl": [`{ $rtl: true, ":global()": { ".acme-a": { "@media print": { ":dir(rtl)  &": { color: "red" } } } } }`, "color", "red", ".acme-a:dir(rtl)"],
    "$rtl above a :global() block": [`{ $rtl: true, ":global()": { ".acme-chip": { paddingLeft: 4 } } }`, "padding-inline-start", "4px", ".acme-chip"],
    "$rtl on a key of a block": [`{ ":global()": { ".acme-chip": { $rtl: true, paddingLeft: 4 } } }`, "padding-inline-start", "4px", ".acme-chip"],
    "$rtl on an at-rule in a key of a block": [`{ ":global()": { ".acme-x": { "@media print": { $rtl: true, marginLeft: 1 } } } }`, "margin-inline-start", "1px", ".acme-x"],
    "$noflip on an at-rule in a key of a block below $rtl": [`{ $rtl: true, ":global()": { ".acme-x": { "@media print": { $noflip: true, marginLeft: 1 } } } }`, "margin-left", "1px", ".acme-x"],
    "$rtl on a key of a block below $noflip": [`{ $noflip: true, ":global()": { ".acme-x": { $rtl: true, marginLeft: 0 } } }`, "margin-left", "0", ".acme-x"],
    "a pseudo-element of the page as a key of a block": [`{ ":global()": { "::view-transition-group(acme-card)": { color: "red" } } }`, "color", "red", "::view-transition-group(acme-card)"],
    "a :global() keyframes name": [`{ "@keyframes :global(acme-wave)": { from: { opacity: 0 } }, animation: ":global(acme-wave) 1s" }`, "animation", "acme-wave 1s", ".x"],
    "a :global() keyframes name in a key of a block": [`{ ":global()": { ".acme-chip": { "@media print": { animation: "acme-wave 1s", "@keyframes :global(acme-wave)": { from: { opacity: 0 } } } } } }`, "animation", "acme-wave 1s", ".acme-chip"],
  };

  for (const [name, [style, property, value, selector]] of Object.entries(allowed)) {
    it(`allows ${name}`, async () => {
      const { cssText } = await buildCascade(probe(style), "global-allowed");

      expect(selectorOfDeclaration(cssText, property, value, /\.probe_[\w-]+/gu)).toBe(selector);
      expect(layerOfDeclaration(cssText, property, value)).toBe("acme.components");
      if (style.includes("@keyframes")) {
        expect(cssText).toMatch(/@keyframes acme-wave\{/u);
      }
    });
  }

  it("keeps the failing forms building, with no error, under the 1.x layer option and without cascade", async () => {
    /** The forms that WyW drops whole, so these builds have no error and no rule. */
    const droppedWhole = [
      '":global(.acme-a /* ( */)"',
      ...(isWywAtLeast("2.9.0")
        ? [
            '":global( )"',
            '":global() /* page */"',
            "& at the end of a key of a block, inside an at-rule",
            ":dir(rtl) & as a key of a block",
            "a declaration directly in a block",
            "a custom property in an at-rule of a block",
            "a combinator at the end of a key of a block, inside @scope",
          ]
        : [`"[title=':global(.acme-a)']"`, '"&[data-x /* was :global(.acme-a) */]"']),
    ];

    for (const dxStyles of [{}, { layer: "dx" }]) {
      const dropped: string[] = [];

      for (const [name, [style]] of Object.entries(failing)) {
        const { cssText } = await build(probe(style), "global-1x", dxStyles);

        if (cssText.trim() === "") {
          dropped.push(name);
        }
      }

      expect(dropped.sort()).toEqual(droppedWhole.sort());
    }
  });

  const atomic = { output: "atomic" };
  const spaced = (selectors: string) => selectors.replaceAll(/\s*([,>])\s*/gu, "$1");
  const selectorsOf = (cssText: string, element: RegExp) => spaced(selectorsOfDeclaration(cssText, "color", "red", element).join(","));

  /** What the errors advise, for forms that every version of WyW reads alike: the key and what replaces it. */
  const replacements: ReadonlyArray<readonly [string, string]> = [
    [`{ ":global(body)": { color: "red" } }`, `{ ":global()": { body: { color: "red" } } }`],
    [`{ ":global(.acme-a), :global(.acme-b)": { color: "red" } }`, `{ ":global()": { ".acme-a, .acme-b": { color: "red" } } }`],
    [`{ ":global() .acme-a": { "&:hover": { color: "red" } } }`, `{ ":global()": { ".acme-a": { "&:hover": { color: "red" } } } }`],
    [`{ "& :global(.acme-dark)": { color: "red" } }`, `{ ".acme-dark &": { color: "red" } }`],
    [`{ "& :global(.acme-dark >)": { color: "red" } }`, `{ ".acme-dark > &": { color: "red" } }`],
    [`{ "& :global(.acme-a), & :global(.acme-b)": { color: "red" } }`, `{ ".acme-a &, .acme-b &": { color: "red" } }`],
    [`{ "&:hover": { "& :global(.acme-dark)": { color: "red" } } }`, `{ ".acme-dark &:hover": { color: "red" } }`],
    [`{ $rtl: true, "& :global(.acme-dark)": { "&:dir(rtl)": { color: "red" } } }`, `{ $rtl: true, ".acme-dark &": { "&:dir(rtl)": { color: "red" } } }`],
  ];

  for (const [style, replacement] of replacements) {
    it(`gives ${replacement} the selector that ${style} has without cascade`, async () => {
      const selector = selectorsOf((await build(probe(style), "global-replaced", {})).cssText, /\.probe_[\w-]+/gu);

      expect(selectorsOf((await buildCascade(probe(replacement), "global-replaced")).cssText, /\.probe_[\w-]+/gu)).toBe(selector);
      expect(selectorsOf((await build(probe(replacement), "global-replaced", atomic)).cssText, /(?:\.dx-[\w-]+)+/gu)).toBe(selector);
    });
  }

  for (const [name, [style, message]] of Object.entries(failing)) {
    it(`fails for ${name} in the atomic output`, async () => {
      expect(await errorOf(() => build(probe(style), "global-atomic", atomic))).toBe(
        message.replace("dx-styles: ", "dx-styles: test/fixtures/cascade/global-atomic.styles.ts: "),
      );
    });
  }

  it("names the node of a recipe in the atomic output", async () => {
    const key = `{ ":global(.acme-dark) &": { color: "red" } }`;

    for (const [call, place] of [
      [`recipe({ base: ${key} })`, 'recipe() "probe" base'],
      [`recipe({ variants: { size: { sm: ${key} } } })`, 'recipe() "probe" variant "size.sm"'],
      [`slotRecipe({ slots: ["icon"], base: { icon: ${key} } })`, 'slotRecipe() "probe" base slot "icon"'],
    ]) {
      expect(await errorOf(() => build(`export const probe = ${call};\n`, "global-atomic", atomic))).toBe(
        outsideBlock(":global(.acme-dark) &").replace('css() "probe"', `test/fixtures/cascade/global-atomic.styles.ts: ${place}`),
      );
    }
  });

  for (const [name, [style, property, value, selector]] of Object.entries(allowed)) {
    it(`gives ${name} the same selector in the atomic output`, async () => {
      const { cssText } = await build(probe(style), "global-atomic", atomic);
      const found = selectorsOfDeclaration(cssText, property, value, /(?:\.dx-[\w-]+)+/gu).join(", ");
      expect(spaced(found)).toBe(spaced(selector));
    });
  }

  it("leaves an unclosed :global( to the check of every style, which no option turns off", async () => {
    const body = probe('{ ":global(.acme-a": { color: "red" } }');
    const message = 'dx-styles css() "probe" has the key ":global(.acme-a", which is not complete';

    for (const dxStyles of [{}, { layer: "dx" }, { cascade: { layer: "acme" } }]) {
      expect(await errorOf(() => build(body, "global-open", dxStyles))).toContain(message);
    }
    expect(await cascadeError(body, "global-open", { layer: "acme" }, "none")).toContain(message);
  });

  it("does not check :global() keys under none", async () => {
    for (const [name, [style]] of Object.entries(failing)) {
      if (style.includes('color: "red"') && !style.includes("@scope")) {
        const { cssText } = await buildCascade(probe(style), "global-none", { layer: "acme" }, "none");
        expect(cssText, name).toContain("color:red;");
      }
    }
  });
});
