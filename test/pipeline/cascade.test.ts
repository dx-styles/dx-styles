import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import wywRollup from "@wyw-in-js/rollup";
import { transform as lightningcssLatestTransform } from "lightningcss-latest";
import { parse } from "postcss";
import { rollup } from "rollup";
import { beforeAll, describe, expect, test } from "vitest";

import {
  declaredLayerOrder,
  hasStatementInsideStyleRule,
  layerOfDeclaration,
} from "../cascade-css";
import { runWywCli } from "../kit-layouts";
import { buildKits, chainKits, tailwindKits, vendorKits, type BuiltKit } from "../kits";
import { buildError, buildStyles as buildStylesIn, module } from "../style-builds";
import { createStylis43Preprocessor } from "../stylis-4.3-preprocessor";
import {
  minify,
  nestingTarget,
  pipelineRoot,
  viteDefaultCssTarget,
} from "./builds";

// The cases of the cascade option in the pipeline: builds of small libraries with Vite 8 and WyW,
// read as CSS text in Node. Where a case reads an order, it reads the order in which the
// stylesheets, concatenated in their load order, first declare each layer, as a browser does.

const root = join(pipelineRoot, "cascade");
const buildStyles = (name: string, files: Readonly<Record<string, string>>, options: Parameters<typeof buildStylesIn>[3] = {}) =>
  buildStylesIn(root, name, files, options);
const buildErrorOf = (name: string, files: Readonly<Record<string, string>>, options: Parameters<typeof buildStylesIn>[3] = {}) =>
  buildError(root, name, files, options);
const probesFile = join(pipelineRoot, "probes.json");
const probes: Record<string, unknown> = {};

const roles = (layer: string, sublayers = ["tokens", "themes", "components"]) =>
  sublayers.map((sublayer) => `${layer}.${sublayer}`);
/** The order of the given layers, as stylesheets loaded in this order declare them. */
const orderOf = (sheets: readonly string[], names: readonly string[]) =>
  declaredLayerOrder(sheets.join("\n")).filter((name) => names.includes(name));

let viteTarget: string[] = [];

beforeAll(async () => {
  await rm(root, { force: true, recursive: true });
  viteTarget = await viteDefaultCssTarget();
});

describe("builds without stylis", () => {
  const files = { "index.ts": module(`export const box = css({ color: "rgb(1, 2, 3)", "&:hover": { color: "rgb(4, 5, 6)" }, "@layer reset": { "& > *": { margin: 0 } } });`) };

  test('WyW\'s none with cascade.preprocessor: "none" passes Vite 8 and Lightning CSS', async () => {
    const [css] = await buildStyles("none-matched", files, {
      cascade: { layer: "acme", preprocessor: "none" },
      wywPreprocessor: "none",
    });
    expect(hasStatementInsideStyleRule(css)).toBe(false);
    expect(orderOf([css], roles("acme"))).toEqual(roles("acme"));
    expect(layerOfDeclaration(css, "margin", "0")).toBe("acme.components.reset");
  });

  test("WyW's none with cascade.preprocessor left at stylis builds the same CSS, where no key needs the setting", async () => {
    const css = async (name: string, preprocessor: "none" | "stylis") =>
      buildStyles(name, files, { cascade: { layer: "acme", preprocessor }, wywPreprocessor: "none" });
    expect(await css("none-mismatched", "stylis")).toEqual(await css("none-mismatched", "none"));
  });

  test("WyW's none with cascade.preprocessor left at stylis passes esbuild", async () => {
    const [css] = await buildStyles("none-mismatched-esbuild", files, {
      cascade: { layer: "acme" },
      cssMinify: "esbuild",
      wywPreprocessor: "none",
    });
    expect(css).toContain("@layer");
  });
});

describe("a library in an application that runs cssnano on each file and joins the files, as Nuxt does", () => {
  // Every module ends with two rules of one sublayer. cssnano moves the second into the block of the first, so what a
  // library's file has between the two then ends it, and PostCSS prints a statement there without its semicolon.
  const twoStyles = (name: string) =>
    `export const ${name}Box = css({ color: "rgb(1, 2, 3)" });\nexport const ${name}Link = css({ color: "rgb(4, 5, 6)" });`;
  const files = {
    "index.ts": `export * from "./card.ts";\nexport * from "./list.ts";\nexport * from "./page.ts";\n`,
    "card.ts": module(`export const fade = keyframes({ from: { opacity: 0 } });
const tokens = createTokenContract({ bg: null }, { prefix: "acme" });
export const chip = recipe({ base: { color: "rgb(7, 8, 9)" } });
export const dark = createTheme(tokens, { bg: "black" });
createGlobalTheme(":root", tokens, { bg: "white" });
${twoStyles("card")}`),
    "list.ts": module(`import { fade } from "./card.ts";\nexport const moving = css({ animation: \`\${fade} 1s\` });\n${twoStyles("list")}`),
    "page.ts": module(twoStyles("page")),
  };
  const cascade = { layer: "acme" };
  const statement = "@layer acme { @layer tokens, themes, components; }";
  const statementsIn = (css: string) => css.split(statement).length - 1;

  const rollupStyles = async (): Promise<string[]> => {
    await buildStyles("cssnano-rollup", files, { cascade });
    const css: string[] = [];
    const bundle = await rollup({
      external: [/^dx-styles/u],
      input: join(root, "cssnano-rollup/src/index.ts"),
      plugins: [
        wywRollup({ configFile: false, processors: { dxStyles: { cascade } } }),
        {
          name: "collect-css",
          transform(code: string, id: string) {
            if (!id.endsWith(".css")) return null;
            css.push(code);
            return { code: "export default undefined;\n", map: null };
          },
        },
      ],
    });
    await bundle.close();
    return css;
  };
  const cliStyles = async (): Promise<string> => {
    await buildStyles("cssnano-cli", files, { cascade });
    const dir = join(root, "cssnano-cli");
    await writeFile(join(dir, "wyw.config.cjs"), `module.exports = { processors: { dxStyles: { cascade: ${JSON.stringify(cascade)} } } };\n`);
    const { css, error } = runWywCli(dir);
    expect(error).toBeUndefined();
    return css ?? "";
  };

  test("each module opens with the statement and holds it once, from Vite, Rollup and WyW's CLI", async () => {
    const vite = await buildStyles("cssnano-modules", files, { cascade, cssMinify: false, modules: true });
    for (const sheets of [vite, await rollupStyles()]) {
      expect(sheets.map(statementsIn)).toEqual([1, 1, 1]);
      for (const css of sheets) expect(css.startsWith(statement)).toBe(true);
    }
    const cli = await cliStyles();
    expect(cli.startsWith(statement)).toBe(true);
    expect(statementsIn(cli)).toBe(3);
  });

  const libraries: Readonly<Record<string, () => Promise<string[]>>> = {
    "Vite, one file minified by Lightning CSS": () => buildStyles("cssnano-lightningcss", files, { cascade }),
    "Vite, one file minified by esbuild": () => buildStyles("cssnano-esbuild", files, { cascade, cssMinify: "esbuild" }),
    "Vite, one file, not minified": () => buildStyles("cssnano-unminified", files, { cascade, cssMinify: false }),
    "Vite, a file per module, not minified": () => buildStyles("cssnano-modules", files, { cascade, cssMinify: false, modules: true }),
    "Rollup, the modules joined": async () => [(await rollupStyles()).join("\n")],
    "WyW's CLI": async () => [await cliStyles()],
  };

  test.each(Object.keys(libraries))("%s: the application builds and keeps the order", async (name) => {
    const sheets = await libraries[name]();
    for (const css of sheets) expect(orderOf([css], roles("acme"))).toEqual(roles("acme"));

    const minified = await Promise.all(sheets.map((css) => minify("cssnano", css, viteTarget)));
    const page = await minify("lightningcss-vite", [...minified, ".app{color:red}"].join(""), viteTarget);
    expect(orderOf([page], roles("acme"))).toEqual(roles("acme"));
    expect(page).toContain(".app{color:red}");
  });
});

describe("the nested reset and the statements under cssnano", () => {
  for (const preprocessor of ["stylis", "none"] as const) {
    test(`keep components.reset and the order with ${preprocessor}`, async () => {
      const [css] = await buildStyles(
        `cssnano-${preprocessor}`,
        { "index.ts": module(`export const box = css({ color: "rgb(1, 2, 3)", "@media (min-width: 1px)": { "@layer reset": { "& > *": { margin: 1 } } }, "&:hover": { "@layer reset": { "& > *": { padding: 1 } } } });`) },
        {
          cascade: { layer: "acme", preprocessor },
          cssMinify: false,
          ...(preprocessor === "none" ? { wywPreprocessor: "none" as const } : {}),
        },
      );
      const minified = await minify("cssnano", css, nestingTarget);
      expect(layerOfDeclaration(minified, "margin", "1px")).toBe("acme.components.reset");
      expect(layerOfDeclaration(minified, "padding", "1px")).toBe("acme.components.reset");
      expect(orderOf([minified], roles("acme"))).toEqual(roles("acme"));
      expect(hasStatementInsideStyleRule(minified)).toBe(false);
    });
  }
});

describe("the at-rule fixture in Vite 8 builds", () => {
  const rows: Readonly<Record<string, string>> = {
    keyframes: `export const probe = css({ animation: "acme-fade 1s", "@keyframes acme-fade": { from: { opacity: 0 }, to: { opacity: 1 } } });`,
    "font-face": `export const probe = css({ "@font-face": { fontFamily: "AcmeProbe", src: "url(data:font/woff2;base64,AA==)" } });`,
    property: `export const probe = css({ "@property --acme-size": { syntax: '"<length>"', inherits: "false", initialValue: "4px" }, width: "var(--acme-size)" });`,
    "counter-style": `export const probe = css({ "@counter-style acme-wide": { system: "cyclic", symbols: '"*"', suffix: '" "' } });`,
    page: `export const probe = css({ "@page": { margin: "1cm" } });`,
    "font-palette-values": `export const probe = css({ "@font-palette-values --acme-pal": { fontFamily: "AcmeProbe", basePalette: 0 } });`,
    "position-try": `export const probe = css({ "@position-try --acme-flip-up": { bottom: "anchor(top)" }, positionTryFallbacks: "--acme-flip-up" });`,
    scope: `export const probe = css({ "@scope (.acme-root)": { color: "red" } });`,
    "nestable-at-rules": `export const probe = css({ "@media (min-width: 1px)": { color: "red" }, "@supports (display: grid)": { color: "green" }, "@container (min-width: 1px)": { color: "blue" }, "@layer reset": { "& > *": { margin: 0 } }, "@starting-style": { opacity: 0 } });`,
    "global-keyframes": `export const probe = css({ "&.acme-on": { animation: "acme-wave 1s", "@keyframes :global(acme-wave)": { from: { opacity: 0 } } } });`,
  };
  const atRuleOf: Readonly<Record<string, string>> = {
    keyframes: "@keyframes",
    "font-face": "@font-face",
    property: "@property",
    "counter-style": "@counter-style",
    page: "@page",
    "font-palette-values": "@font-palette-values",
    "position-try": "@position-try",
    scope: "@scope",
    "nestable-at-rules": "@starting-style",
    "global-keyframes": "@keyframes",
  };

  for (const [row, body] of Object.entries(rows)) {
    test(`the ${row} module builds with stylis and keeps its at-rule`, async () => {
      const [css] = await buildStyles(`row-${row}`, { "index.ts": module(body) }, { cascade: { layer: "acme" } });
      expect(css).toContain(atRuleOf[row]);
      expect(orderOf([css], roles("acme"))).toEqual(roles("acme"));
    });
  }

  const noneError = (key: string) => `css() "probe" uses "${key}"`;

  test("the keyframes module under none stops with dx-styles' error before the minifier runs", async () => {
    const message = await buildErrorOf("none-keyframes", { "index.ts": module(rows.keyframes) }, { cascade: { layer: "acme", preprocessor: "none" }, wywPreprocessor: "none" });
    expect(message).toContain(noneError("@keyframes acme-fade"));
    expect(message).not.toContain("Unknown at rule");
  });

  test("the @property module under none at a nesting-capable target stops with dx-styles' error", async () => {
    expect(
      await buildErrorOf("none-property-nesting", { "index.ts": module(rows.property) }, { cascade: { layer: "acme", preprocessor: "none" }, cssTarget: nestingTarget, wywPreprocessor: "none" }),
    ).toContain(noneError("@property --acme-size"));
  });

  test("the @font-face module under none with esbuild and with CSS minification off stops with dx-styles' error", async () => {
    for (const cssMinify of ["esbuild", false] as const) {
      expect(
        await buildErrorOf(`none-font-face-${String(cssMinify)}`, { "index.ts": module(rows["font-face"]) }, { cascade: { layer: "acme", preprocessor: "none" }, cssMinify, wywPreprocessor: "none" }),
      ).toContain(noneError("@font-face"));
    }
  });

  test("the nestable at-rule keys build under none with Vite's defaults and at a nesting-capable target", async () => {
    for (const cssTarget of [undefined, nestingTarget]) {
      const [css] = await buildStyles(`none-nestable-${cssTarget === undefined ? "default" : "nesting"}`, { "index.ts": module(rows["nestable-at-rules"]) }, {
        cascade: { layer: "acme", preprocessor: "none" },
        ...(cssTarget === undefined ? {} : { cssTarget }),
        wywPreprocessor: "none",
      });
      for (const atRule of ["@media", "@supports", "@container", "@starting-style"]) {
        expect(css).toContain(atRule);
      }
      expect(layerOfDeclaration(css, "margin", "0")).toBe("acme.components.reset");
    }
  });
});

describe(":global() keys as text", () => {
  const block = `export const chip = css({
  ":global()": {
    ".acme-chip:hover": { color: "rgb(1, 0, 0)" },
    ".acme-dark .acme-chip": { color: "rgb(2, 0, 0)" },
    ".acme-chip::before": { color: "rgb(3, 0, 0)" },
    ".acme-a, .acme-b": { color: "rgb(4, 0, 0)" },
    "@media (min-width: 1px)": { ".acme-chip": { color: "rgb(5, 0, 0)" } },
  },
});`;

  test("the :global() block emits its selectors as written, in the components layer", async () => {
    const [css] = await buildStyles("global-block", { "index.ts": module(block) }, { cascade: { layer: "acme" }, cssMinify: false });
    for (const [selector, color] of [
      [".acme-chip:hover", "rgb(1, 0, 0)"],
      [".acme-dark .acme-chip", "rgb(2, 0, 0)"],
      [".acme-chip::before", "rgb(3, 0, 0)"],
      [".acme-a,.acme-b", "rgb(4, 0, 0)"],
    ]) {
      expect(css.replaceAll(/\s+/gu, "")).toContain(`${selector.replaceAll(/\s+/gu, "")}{color:${color.replaceAll(/\s+/gu, "")}`);
      expect(layerOfDeclaration(css, "color", color)).toBe("acme.components");
    }
    expect(css).toMatch(/@media \(min-width: 1px\)\s*\{\s*\.acme-chip/u);
  });

  test("the forms that the errors advise write the selectors that the 1.x forms have without cascade", async () => {
    const styles = (keys: string) => module(`export const chip = css({ ${keys} });`);
    const before = styles(
      `":global(.acme-a), :global(.acme-b)": { color: "rgb(6, 0, 0)" }, "& :global(.acme-c)": { color: "rgb(7, 0, 0)" }, ":global(.acme-d)": { color: "rgb(8, 0, 0)", "@media (min-width: 1px)": { color: "rgb(9, 0, 0)" } }`,
    );
    const after = styles(
      `":global()": { ".acme-a, .acme-b": { color: "rgb(6, 0, 0)" }, ".acme-d": { color: "rgb(8, 0, 0)", "@media (min-width: 1px)": { color: "rgb(9, 0, 0)" } } }, ".acme-c &": { color: "rgb(7, 0, 0)" }`,
    );
    const selectors = (css: string) => {
      const found: string[] = [];
      parse(css).walkRules((rule) => {
        found.push(rule.selector.replaceAll(/\s+/gu, " ").replace(/chip_[\w-]+/u, "chip").trim());
      });
      return found.sort();
    };
    const [layered] = await buildStyles("global-advised", { "index.ts": after }, { cascade: { layer: "acme" }, cssMinify: false });
    const [plain] = await buildStyles("global-advised-plain", { "index.ts": before }, { cssMinify: false });

    expect(selectors(layered)).toEqual(selectors(plain));
    expect(selectors(layered).length).toBe(4);
  });

  test("any other :global() key is a build error under cascade and builds under the 1.x layer option", async () => {
    const broken = module(`export const chip = css({ ":global(.acme-dark) &": { color: "rgb(8, 0, 0)" } });`);
    expect(await buildErrorOf("global-broken", { "index.ts": broken }, { cascade: { layer: "acme" } })).toContain(
      `css() "chip" uses ":global(.acme-dark) &". Versions of WyW read :global() keys in different ways, so one form builds`,
    );
    const [css] = await buildStyles("global-broken-1x", { "index.ts": broken }, { cssMinify: false, layer: "dx" });
    expect(css).toContain("@layer dx");
  });
});

describe("@media <ident> under cascade through the latest Lightning CSS", () => {
  test("passes unchanged inside the components wrapper", async () => {
    const [css] = await buildStyles(
      "media-ident",
      { "index.ts": module(`export const box = css({ color: "rgb(1, 2, 3)", "@media print": { color: "rgb(0, 0, 0)" } });`) },
      { cascade: { layer: "acme" }, cssMinify: false },
    );
    const minified = Buffer.from(lightningcssLatestTransform({ code: Buffer.from(css), filename: "x.css", minify: true }).code).toString();
    expect(minified).toMatch(/@layer acme\.components\{(?:[^@]*)@media print\{/u);
    expect(layerOfDeclaration(minified, "color", "#000")).toBe("acme.components");
  });
});

describe("nested layer names under the 1.x layer option", () => {
  const first = module(`export const first = css({ "@layer one": { color: "rgb(1, 0, 0)" }, "@layer two": { color: "rgb(2, 0, 0)" } });`);
  const second = module(`export const second = css({ "@layer two": { color: "rgb(3, 0, 0)" }, "@layer one": { color: "rgb(4, 0, 0)" } });`);

  test("rank in the order the first loaded chunk declares them: the reason cascade accepts only reset", async () => {
    const [a] = await buildStyles("two-chunks-a", { "index.ts": first }, { cssMinify: false, layer: "dx" });
    const [b] = await buildStyles("two-chunks-b", { "index.ts": second }, { cssMinify: false, layer: "dx" });

    expect(orderOf([a, b], ["dx.one", "dx.two"])).toEqual(["dx.one", "dx.two"]);
    expect(orderOf([b, a], ["dx.one", "dx.two"])).toEqual(["dx.two", "dx.one"]);
  });

  test("probe, not gated: a dotted and a nested statement in front of the nested blocks of a style, under each minifier", async () => {
    // The outer layer is declared by an application statement first, as on a page.
    const app = "@layer reset,dx,app;";
    const blocks = "@layer dx{.x{color:green}@layer two{.b{color:red}}@layer one{.a{color:blue}}}";
    const inputs = { dotted: `${app}@layer dx.one,dx.two;${blocks}`, nested: `${app}@layer dx{@layer one,two;}${blocks}` };
    const result: Record<string, Record<string, string[]>> = {};
    for (const [statement, input] of Object.entries(inputs)) {
      result[statement] = {};
      for (const minifier of ["lightningcss-latest", "esbuild", "cssnano"] as const) {
        const css = await minify(minifier, input, viteTarget);
        expect(css.length).toBeGreaterThan(0);
        result[statement][minifier] = orderOf([css], ["dx.one", "dx.two"]);
      }
    }
    probes["a dotted and a nested statement before nested blocks, under each minifier"] = result;
  });
});

describe("dotted names", () => {
  test("a four-segment name keeps the nested reset inside vendor.acme.components", async () => {
    const [css] = await buildStyles(
      "four-segments",
      { "index.ts": module(`export const box = css({ color: "rgb(1, 2, 3)", "@layer reset": { "& > *": { margin: 0 } } });`) },
      { cascade: { layer: "vendor.acme" } },
    );
    expect(layerOfDeclaration(css, "margin", "0")).toBe("vendor.acme.components.reset");
    expect(orderOf([css], roles("vendor.acme"))).toEqual(roles("vendor.acme"));
  });

  test("a dotted library layer keeps its roles in order under an application statement that names the outer layer", async () => {
    const [css] = await buildStyles("vendor-under-app", { "index.ts": module(`export const box = css({ color: "rgb(1, 2, 3)" });`) }, { cascade: { layer: "vendor.acme" } });
    for (const minifier of ["lightningcss-latest", "esbuild", "cssnano"] as const) {
      const minified = await minify(minifier, `@layer reset, vendor, app;\n${css}`, viteTarget);
      expect(orderOf([minified], ["reset", "vendor", "app"])).toEqual(["reset", "vendor", "app"]);
      expect(orderOf([minified], roles("vendor.acme"))).toEqual(roles("vendor.acme"));
    }
  });

  const app = "@layer theme, base, acme, components, utilities;";
  const statement = "@layer acme.tokens,acme.themes,acme.contrast,acme.components;";
  const runLatest = (code: string) =>
    Buffer.from(lightningcssLatestTransform({ code: Buffer.from(code), filename: "x.css", minify: true }).code).toString();

  test("Lightning CSS keeps dotted output in order under an application statement", () => {
    const written = "@layer acme { @layer tokens, themes, contrast, components; }";
    const dotted = runLatest(`${app}${written}@layer acme.components{.c{color:red}}@layer acme.themes{.c{color:blue}}`);

    expect(orderOf([dotted], roles("acme", ["tokens", "themes", "contrast", "components"]))).toEqual(
      roles("acme", ["tokens", "themes", "contrast", "components"]),
    );
  });

  test("probe, not gated: Lightning CSS on nested syntax under an application statement", () => {
    // The order recorded here (lightningcss#974) is the reason for dotted names only.
    const nested = runLatest(`${app}${statement}@layer acme{@layer components{.c{color:red}}}@layer acme.themes{.c{color:blue}}`);

    expect(nested.length).toBeGreaterThan(0);
    probes["nested syntax under an application statement, lightningcss-latest"] = orderOf(
      [nested],
      roles("acme", ["tokens", "themes", "contrast", "components"]),
    );
  });
});

describe("hand-written files of a library", () => {
  const sublayers = ["tokens", "themes", "contrast", "components", "utilities"];
  let moduleCss = "";

  beforeAll(async () => {
    [moduleCss] = await buildStyles("hand-written", { "index.ts": module(`export const box = css({ color: "rgb(1, 2, 3)" });`) }, {
      cascade: { layer: "acme", sublayers },
      cssMinify: false,
    });
  });

  const utilities = "@layer acme.utilities{.acme-text-red{color:red}}";
  // The statement as the guide has a library generate it.
  const withStatement = `@layer acme { @layer ${sublayers.join(", ")}; }${utilities}`;

  test("a dotted acme.utilities file with the full statement ranks last, loaded before or after the first module", () => {
    expect(orderOf([withStatement, moduleCss], roles("acme", sublayers))).toEqual(roles("acme", sublayers));
    expect(orderOf([moduleCss, withStatement], roles("acme", sublayers))).toEqual(roles("acme", sublayers));
  });

  test("the same file without the statement, loaded first, ranks lowest: pinned", () => {
    expect(orderOf([utilities, moduleCss], roles("acme", sublayers))[0]).toBe("acme.utilities");
    expect(orderOf([moduleCss, utilities], roles("acme", sublayers))).toEqual(roles("acme", sublayers));
  });

  test("Lightning CSS moves that file behind the module's sublayers under an application statement: pinned", async () => {
    const page = `@layer acme, app;\n${utilities}\n${moduleCss}`;
    expect(orderOf([page], roles("acme", sublayers))[0]).toBe("acme.utilities");
    expect(orderOf([await minify("lightningcss-latest", page, viteTarget)], roles("acme", sublayers))).toEqual(roles("acme", sublayers));
    // With the statement, as the guide says, the order is the same before and after.
    const right = `@layer acme, app;\n${withStatement}\n${moduleCss}`;
    expect(orderOf([await minify("lightningcss-latest", right, viteTarget)], roles("acme", sublayers))).toEqual(roles("acme", sublayers));
  });

  test("a file that imports another takes the statement from a file of its own, and loses the import behind the block", async () => {
    const block = `@layer acme { @layer ${sublayers.join(", ")}; }`;
    const imported = async (name: string, start: string) =>
      (await buildStyles(name, {
        "index.ts": 'import "./utilities.css";\n',
        "layers.css": block,
        "utilities.css": `${start}\n@import "./text.css";\n`,
        "text.css": utilities,
      })).join("");
    const own = await imported("import-own-file", '@import "./layers.css";');
    expect(own).toContain(".acme-text-red");
    expect(orderOf([own, moduleCss], roles("acme", sublayers))).toEqual(roles("acme", sublayers));
    expect(await imported("import-block", block)).not.toContain(".acme-text-red");
  });

  test("documentation: a stale statement loaded first puts a new sublayer after the last name it declares", () => {
    const stale = `@layer ${roles("acme", ["tokens", "themes", "components", "utilities"]).join(", ")};`;
    expect(orderOf([stale, moduleCss], roles("acme", sublayers))).toEqual(
      roles("acme", ["tokens", "themes", "components", "utilities", "contrast"]),
    );
  });
});

describe("the statement's size at a few hundred modules", () => {
  test("is recorded per module and in one-file packaging", async () => {
    const files: Record<string, string> = { "index.ts": "" };
    const exports: string[] = [];
    for (let index = 0; index < 300; index += 1) {
      files[`part${index}.styles.ts`] = module(`export const part${index} = css({ color: "rgb(${index % 256}, 0, 0)" });`);
      exports.push(`export { part${index} } from "./part${index}.styles";`);
    }
    files["index.ts"] = `${exports.join("\n")}\n`;
    const cascade = { layer: "acme", sublayers: ["tokens", "themes", "contrast", "components"] };
    const statementBytes = (sheets: readonly string[]) =>
      sheets.reduce((sum, css) => sum + [...css.matchAll(/@layer [^{};]+;/gu)].reduce((total, match) => total + Buffer.byteLength(match[0]), 0), 0);
    /** The statement, total and gzip bytes of a build, summed over its files. */
    const sizes = (sheets: readonly string[]) => ({
      gzip: sheets.reduce((sum, css) => sum + gzipSync(css).length, 0),
      statements: statementBytes(sheets),
      total: sheets.reduce((sum, css) => sum + Buffer.byteLength(css), 0),
    });
    const result: Record<string, Record<string, ReturnType<typeof sizes>>> = {};

    for (const cssMinify of ["lightningcss", "esbuild", false] as const) {
      const perModule = await buildStyles(`size-modules-${String(cssMinify)}`, files, { cascade, cssMinify, modules: true });
      const oneFile = await buildStyles(`size-one-file-${String(cssMinify)}`, files, { cascade, cssMinify });
      expect(perModule.length).toBeGreaterThan(100);
      expect(oneFile.length).toBe(1);
      result[cssMinify === false ? "unminified" : cssMinify] = {
        "one file": sizes(oneFile),
        "per module (preserveModules)": sizes(perModule),
      };
    }
    probes["statement bytes at 300 modules"] = result;
  });
});

describe("kits on kits in the pipeline", () => {
  let kits: Record<string, BuiltKit> = {};

  beforeAll(async () => {
    kits = await buildKits(join(root, "kits"), [...chainKits, ...vendorKits, ...tailwindKits]);
  });

  const firstLine = (kit: BuiltKit) => kit.files[0]?.css.split("\n", 1)[0];

  test.each([
    ["acme", "@layer acme { @layer tokens, themes, components; }"],
    ["northwind", "@layer acme; @layer northwind { @layer tokens, themes, components; }"],
    ["contoso", "@layer acme, northwind; @layer contoso { @layer tokens, themes, components; }"],
    ["globex", "@layer acme; @layer globex { @layer tokens, themes, components; }"],
    ["vendor-northwind", "@layer vendor.acme; @layer vendor.northwind { @layer tokens, themes, components; }"],
    ["northwind-on-components", "@layer components.acme; @layer northwind { @layer tokens, themes, components; }"],
  ])("%s emits its statement with its chain", (name, statement) => {
    expect(firstLine(kits[name])).toBe(statement);
  });

  test.each([
    ["acme", ["acme"]],
    ["northwind", ["acme", "northwind"]],
    ["contoso", ["acme", "northwind", "contoso"]],
    ["globex", ["acme", "globex"]],
    ["vendor-acme", ["vendor.acme"]],
    ["vendor-northwind", ["vendor.acme", "vendor.northwind"]],
    ["components-acme", ["components.acme"]],
    ["northwind-on-components", ["components.acme", "northwind"]],
  ])("%s publishes the layers its build declares", (name, layers) => {
    expect(kits[name].manifest["dx-styles"]).toEqual({ layers });
  });
});

describe("newer CSS under stylis 4.4.0, stylis 4.3.6 and none", () => {
  const newer = module(`export const popover = css({
  anchorName: "--acme-Anchor-A",
  positionAnchor: "--acme-Anchor-A",
  positionArea: "block-end",
  top: "anchor(--acme-Anchor-A bottom)",
  width: "anchor-size(--acme-Anchor-A width)",
  positionTry: "--acme-Flip",
  anchorScope: "--acme-Anchor-A",
  viewTransitionName: "acme-card",
  "@starting-style": { opacity: 0 },
});`);

  for (const variant of ["stylis 4.4.0", "stylis 4.3.6", "preprocessor: \"none\""] as const) {
    test(`keeps every name with its text and case, ${variant}`, async () => {
      const filename = join(root, `newer-${variant.replaceAll(/\W+/gu, "-")}`, "src/index.ts");
      const [css] = await buildStyles(`newer-${variant.replaceAll(/\W+/gu, "-")}`, { "index.ts": newer }, {
        cascade: { layer: "acme", ...(variant.includes("none") ? { preprocessor: "none" } : {}) },
        ...(variant === "stylis 4.3.6" ? { wywPreprocessor: await createStylis43Preprocessor(filename) } : {}),
        ...(variant.includes("none") ? { wywPreprocessor: "none" as const } : {}),
      });
      for (const text of ["--acme-Anchor-A", "anchor(--acme-Anchor-A bottom)", "anchor-size(--acme-Anchor-A width)", "--acme-Flip", "acme-card", "@starting-style"]) {
        expect(css).toContain(text);
      }
    });
  }
});

describe("the probes' report", () => {
  test("is written to .tmp/pipeline/probes.json", async () => {
    await writeFile(probesFile, `${JSON.stringify(probes, null, 2)}\n`);
    console.log(`pipeline probes: ${JSON.stringify(probes)}`);
    expect(Object.keys(probes).length).toBeGreaterThan(0);
  });
});
