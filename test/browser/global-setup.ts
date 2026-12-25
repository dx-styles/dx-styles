// Builds, in Node, the CSS that the browser cases of the cascade option read: libraries built by
// Vite 8 and WyW with this checkout's processors, and kits built on kits. The tests get the CSS
// through Vitest's `provide` and `inject`, and render it with `inFrame`.
import { readFileSync } from "node:fs";
import { mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import wyw from "@wyw-in-js/vite";
import { compile } from "tailwindcss";
import { build } from "vite";
import type { TestProject } from "vitest/node";

import { buildKits, chainKits, tailwindKits, vendorKits } from "../kits";
import { installTarball, packPackage } from "../packed-package";
import { checkoutRoot, cssFiles, directionTarget, minifiers, minify, nestingTarget, viteDefaultCssTarget } from "../pipeline/builds";
import { createStylis43Preprocessor } from "../stylis-4.3-preprocessor";
import { buildError, buildLibrary, module, type StyleBuild } from "../style-builds";
import { buildMirrorCases, type MirrorCases } from "./rtl-mirror-cases";

import { buildSelectApp, type SelectApp } from "./select-app";

const root = join(checkoutRoot, ".tmp", "browser-cascade");

export interface BrowserFixtures {
  /** CSS texts by case; a case's files joined in their order. */
  readonly css: Record<string, string>;
  /** Class names by case and binding. */
  readonly classes: Record<string, Record<string, string>>;
  /** Build errors by case. */
  readonly errors: Record<string, string>;
  /** The styles whose values are compared between the two directions, by output. */
  mirrored: MirrorCases;
  /** The application of `variant-attributes.test.ts`, by the output of its kit. */
  readonly selectApps: Record<string, SelectApp>;
}

declare module "vitest" {
  export interface ProvidedContext {
    cascadeFixtures: BrowserFixtures;
  }
}

const fixtures: BrowserFixtures = { classes: {}, css: {}, errors: {}, mirrored: {}, selectApps: {} };

async function library(name: string, files: Readonly<Record<string, string>>, options: StyleBuild = {}): Promise<void> {
  const built = await buildLibrary(root, name, files, { cssMinify: false, ...options });
  fixtures.css[name] = built.css.join("\n");
  fixtures.classes[name] = built.classes;
}

/** A library's CSS after each minifier, as fixtures of their own. */
async function minified(name: string, target: readonly string[]): Promise<void> {
  for (const minifier of minifiers) {
    fixtures.css[`${name}-${minifier}`] = await minify(minifier, fixtures.css[name], target);
    fixtures.classes[`${name}-${minifier}`] = fixtures.classes[name];
  }
}

const FONT = readFileSync(join(checkoutRoot, "node_modules/next/dist/next-devtools/server/font/geist-latin.woff2")).toString("base64");

/** The order of two modules, a theme and a component, of the reset of a part, and of the keys of a style, as built and after each minifier. */
async function orderCases(): Promise<void> {
  // Without stylis a layer block is nested in its style rule, and at this target every minifier leaves it there.
  const target = ["chrome130", "edge130", "firefox132", "safari18"];
  for (const preprocessor of ["stylis", "none"] as const) {
    const options: StyleBuild = {
      cascade: { layer: "acme", preprocessor },
      ...(preprocessor === "none" ? { wywPreprocessor: "none" } : {}),
    };
    await library(`order-themes-${preprocessor}`, {
      "index.ts": module(`const tokens = createTokenContract({ probe: null }, { prefix: "acme" });
export const theme = createTheme(tokens, { probe: "themes" });`),
    }, options);
    await library(`order-components-${preprocessor}`, {
      "index.ts": module(`export const box = css({ "--acme-probe": "components" });
export const part = css({ color: "rgb(1, 2, 3)", "@layer reset": { "& > *": { marginTop: "7px" }, "& > *:not(#acme-never)": { "--acme-probe": "reset" } } });
export const child = css({ "--acme-probe": "components" });
const narrow = css({ "@media (min-width: 1px)": { "--acme-probe": "media" }, ":where(body) &": { marginTop: "3px" } });
export const level = css(narrow, { "--acme-probe": "plain", marginTop: "5px" });`),
    }, options);
    await minified(`order-themes-${preprocessor}`, target);
    await minified(`order-components-${preprocessor}`, target);
  }
}

/** Defaults, an attribute theme, a theme under a media condition and a theme class, a module each. */
async function globalThemeCases(): Promise<void> {
  const contract = 'const tokens = createTokenContract({ probe: null }, { prefix: "acme" });';
  const theme = `${contract}\nexport const dark = createTheme(tokens, { probe: "class" }, { name: "acme-dark" });`;
  const cascade = { layer: "acme", sublayers: ["tokens", "themes", "contrast", "components"] };
  const modules = {
    attribute: `${contract}\ncreateGlobalTheme('[data-acme-theme="dark"]', tokens, { probe: "attribute" }, { sublayer: "themes" });`,
    class: theme,
    defaults: `${contract}\ncreateGlobalTheme(":root", tokens, { probe: "defaults" });`,
    media: `${contract}\ncreateGlobalTheme(":root", tokens, {}, { sublayer: "contrast", extra: { "@media (min-width: 300px)": { "--acme-probe": "media" } } });`,
  };
  for (const [name, body] of Object.entries(modules)) {
    await library(`global-${name}`, { "index.ts": module(body) }, { cascade });
  }

  for (const [option, options] of Object.entries({ layer: { layer: "acme" }, none: {} })) {
    await library(`global-class-${option}`, { "index.ts": module(theme) }, options);
    await library(`global-where-${option}`, {
      "index.ts": module(`${contract}\ncreateGlobalTheme(":where(:root)", tokens, { probe: "defaults" });`),
    }, options);
  }
}

/** The at-rule fixture's rows, each through every minifier at both targets. */
async function atRuleCases(): Promise<void> {
  const rows: Record<string, string> = {
    keyframes: `export const probe = css({ animation: "acme-fade 100s linear paused", "@keyframes acme-fade": { from: { opacity: 0.25 }, to: { opacity: 0.75 } } });`,
    "font-face": `export const probe = css({ fontFamily: "AcmeProbe, monospace", fontSize: "20px", "@font-face": { fontFamily: "AcmeProbe", src: 'url(data:font/woff2;base64,${FONT}) format("woff2")' } });`,
    property: `export const probe = css({ width: "var(--acme-size)", height: "1px", "@property --acme-size": { syntax: '"<length>"', inherits: "false", initialValue: "4px" } });`,
    "counter-style": `export const probe = css({ counterReset: "acme-n 1", "&::before": { content: "counter(acme-n, acme-wide)" }, "@counter-style acme-wide": { system: "cyclic", symbols: '"WWWWWWWWWW"', suffix: '""' } });`,
    "position-try": `export const anchor = css({ anchorName: "--acme-a", position: "absolute", top: "120px", left: "10px", width: "20px", height: "20px" });
export const probe = css({ position: "absolute", positionAnchor: "--acme-a", top: "anchor(bottom)", left: "anchor(left)", width: "20px", height: "100px", positionTryFallbacks: "--acme-flip-up", "@position-try --acme-flip-up": { top: "auto", bottom: "anchor(top)" } });`,
    scope: `export const probe = css({ "@scope (.acme-root)": { color: "rgb(10, 20, 30)" } });`,
    "nestable-at-rules": `export const probe = css({ "@media (min-width: 1px)": { color: "rgb(1, 1, 1)" }, "@supports (display: grid)": { backgroundColor: "rgb(2, 2, 2)" }, "@container (min-width: 1px)": { borderTopColor: "rgb(3, 3, 3)" }, borderTopStyle: "solid", "@layer reset": { "& > *": { marginTop: "5px" } }, opacity: 1, transition: "opacity 100s linear", "@starting-style": { opacity: 0 } });`,
    "global-keyframes": `export const probe = css({ "&.acme-on": { animation: "acme-wave 100s linear paused", "@keyframes :global(acme-wave)": { from: { opacity: 0.25 } } }, "@media (min-width: 1px)": { "&.acme-in-media": { animation: "acme-wave 100s linear paused" }, "@keyframes :global(acme-wave)": { from: { opacity: 0.25 } } } });`,
  };
  const targets = { nesting: nestingTarget, "vite-default": await viteDefaultCssTarget() };

  for (const [row, body] of Object.entries(rows)) {
    for (const [targetName, target] of Object.entries(targets)) {
      const name = `row-${row}-${targetName}`;
      await library(name, { "index.ts": module(body) }, { cascade: { layer: "acme" }, cssTarget: target });
      await minified(name, target);
    }
  }

  // The nestable at-rule keys under none, through every minifier at both targets.
  for (const [targetName, target] of Object.entries(targets)) {
    const name = `row-none-nestable-at-rules-${targetName}`;
    await library(name, { "index.ts": module(rows["nestable-at-rules"]) }, {
      cascade: { layer: "acme", preprocessor: "none" },
      cssTarget: target,
      wywPreprocessor: "none",
    });
    await minified(name, target);
  }

  // The same module under none, built with Vite's defaults and at a nesting-capable target.
  for (const [targetName, target] of Object.entries(targets)) {
    await library(`none-nestable-${targetName}`, { "index.ts": module(rows["nestable-at-rules"]) }, {
      cascade: { layer: "acme", preprocessor: "none" },
      cssMinify: "lightningcss",
      cssTarget: target,
      wywPreprocessor: "none",
    });
  }
}

/** Newer CSS in a style, with stylis 4.4.0 and 4.3.6 and under none. */
async function newerCssCases(): Promise<void> {
  const styles = module(`export const fades = css({ opacity: 1, transition: "opacity 100s linear", "@starting-style": { opacity: 0 } });
export const popover = css({ opacity: 0, transition: "opacity 100s linear, display 100s allow-discrete, overlay 100s allow-discrete", "&:popover-open": { opacity: 1, "@starting-style": { opacity: 0 } } });
export const details = css({ opacity: 0, transition: "opacity 100s linear", "&[open]": { opacity: 1, "@starting-style": { opacity: 0 } }, "&::backdrop": { backgroundColor: "rgb(0, 0, 255)", transition: "background-color 100s linear", "@starting-style": { backgroundColor: "rgb(255, 0, 0)" } } });
export const anchor = css({ anchorName: "--acme-Anchor-A", position: "absolute", top: "10px", left: "30px", width: "40px", height: "20px" });
export const placed = css({ position: "absolute", positionAnchor: "--acme-Anchor-A", top: "anchor(bottom)", left: "anchor(left)", width: "anchor-size(width)", height: "10px" });
export const areaPlaced = css({ position: "absolute", positionAnchor: "--acme-Anchor-A", positionArea: "bottom span-right", width: "10px", height: "10px", margin: 0 });
export const scope = css({ anchorScope: "--acme-Scoped", position: "relative" });
export const scopedAnchor = css({ anchorName: "--acme-Scoped", position: "absolute", top: "40px", left: "60px", width: "10px", height: "10px" });
export const scopedPlaced = css({ position: "absolute", positionAnchor: "--acme-Scoped", top: "anchor(bottom)", left: "anchor(left)", width: "5px", height: "5px" });
export const tryAnchor = css({ anchorName: "--acme-Try", position: "absolute", top: "120px", left: "10px", width: "20px", height: "20px" });
export const tryPlaced = css({ position: "absolute", positionAnchor: "--acme-Try", top: "anchor(bottom)", left: "anchor(left)", width: "20px", height: "100px", positionTryFallbacks: "--acme-Flip-Up" });
export const transitionName = css({ viewTransitionName: "acme-card", ":global(::view-transition-group(acme-card))": { animationDuration: "3s" } });`);
  const tryKey = module(`export const tryKeyPlaced = css({ position: "absolute", positionAnchor: "--acme-Try", top: "anchor(bottom)", left: "anchor(left)", width: "20px", height: "100px", positionTryFallbacks: "--acme-Flip-Up", "@position-try --acme-Flip-Up": { top: "auto", bottom: "anchor(top)" } });`);
  // The hand-written @position-try, inside the library's layer and at the top level.
  fixtures.css["handwritten-position-try-layer"] = "@layer acme.components { @position-try --acme-Flip-Up { top: auto; bottom: anchor(top); } }";
  fixtures.css["handwritten-position-try-top"] = "@position-try --acme-Flip-Up { top: auto; bottom: anchor(top); }";

  for (const variant of ["stylis 4.4.0", "stylis 4.3.6", "none"] as const) {
    const key = variant.replaceAll(/\W+/gu, "-");
    const preprocessor =
      variant === "none"
        ? ("none" as const)
        : variant === "stylis 4.3.6"
          ? await createStylis43Preprocessor(join(root, `newer-${key}`, "src/index.ts"))
          : undefined;
    const options: StyleBuild = {
      cascade: { layer: "acme", ...(variant === "none" ? { preprocessor: "none" } : {}) },
      ...(preprocessor === undefined ? {} : { wywPreprocessor: preprocessor }),
    };
    await library(`newer-${key}`, { "index.ts": styles }, options);
    if (variant === "none") {
      fixtures.errors[`newer-try-key-${key}`] = await buildError(root, `newer-try-key-${key}`, { "index.ts": tryKey }, options);
    } else {
      await library(`newer-try-key-${key}`, { "index.ts": tryKey }, options);
    }
  }
}

/** `$rtl` in a default production build, and authored right-to-left keys in one that keeps `:dir()`. */
async function rtlCases(): Promise<void> {
  const styles = module(`export const start = css({ $rtl: true, paddingLeft: "4px", textAlign: "left" });
export const plain = css({ paddingLeft: "2px" });
export const over = css({ $rtl: true, paddingLeft: "8px" });
export const before = css({ position: "relative", "&::before": { $rtl: true, content: '""', position: "absolute", left: "3px" } });
export const list = css({ "&::before, &::after": { $rtl: true, content: '""', paddingLeft: "2px" } });
export const globalSet = css({ ":global()": { ".acme-chip": { $rtl: true, paddingLeft: "8px" } } });
export const globalInherited = css({ $rtl: true, ":global()": { ".acme-tag": { paddingLeft: "9px" } } });`);
  await library("rtl", { "index.ts": styles }, { cssMinify: "lightningcss" });
  await library("rtl-authored", {
    "index.ts": module(`export const element = css({ $rtl: true, marginLeft: "5px", "&:dir(rtl)": { marginLeft: "7px", marginRight: 0 } });
export const ancestor = css({ $rtl: true, marginLeft: "5px", ":dir(rtl) &": { marginRight: "7px" } });
export const before = css({ $rtl: true, "&::before": { content: '""', left: "3px" }, "&:dir(rtl)::before": { right: "7px" } });
export const block = css({ $rtl: true, ":global()": { ".acme-chip": { marginLeft: "5px", ":dir(rtl) &": { marginRight: "7px" } } } });
export const dark = css({ $rtl: true, "& :global(.acme-dark)": { marginLeft: "5px", "&:dir(rtl)": { marginRight: "7px" } } });
export const wide = css({ $rtl: true, "& :global(.acme-dark)": { "@media (min-width: 600px)": { marginLeft: "5px" }, "&:dir(rtl)": { marginRight: "7px" }, marginLeft: "1px" } });
export const kept = css({ $rtl: true, "& :global(.acme-dark)": { $noflip: true, marginLeft: "5px", "&:dir(rtl)": { marginLeft: 0, marginRight: "7px" } } });`),
  }, { cssMinify: "lightningcss", cssTarget: directionTarget });
  fixtures.mirrored = await buildMirrorCases(root);
}

/** The orders of a list. */
function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]),
  );
}

/**
 * Kits on kits, built by WyW with cascade.after, and the files a page adds. The chain and the
 * diamond are also packed, installed from the tarballs into one application folder, and consumed
 * by a Vite production build of an application in each import order.
 */
async function kitCases(): Promise<void> {
  const kits = await buildKits(join(root, "kits"), [...chainKits, ...vendorKits, ...tailwindKits]);
  for (const [name, kit] of Object.entries(kits)) {
    fixtures.css[`kit-${name}`] = kit.files.map((file) => file.css).join("\n");
    fixtures.classes[`kit-${name}`] = { box: kit.classes[1] ?? "", theme: kit.classes[0] ?? "", ...kit.chipClasses };
  }

  const app = join(root, "kits-app");
  const tarballs = join(root, "kits-tarballs");
  await rm(app, { force: true, recursive: true });
  await rm(tarballs, { force: true, recursive: true });
  await mkdir(join(app, "node_modules"), { recursive: true });
  await mkdir(tarballs, { recursive: true });
  await symlink(checkoutRoot, join(app, "node_modules/dx-styles"), "junction");
  await writeFile(join(app, "package.json"), JSON.stringify({ name: "kits-app", type: "module" }));
  for (const name of ["acme", "northwind", "contoso", "globex"]) {
    await installTarball(packPackage(kits[name].dir, tarballs), join(app, "node_modules"), name);
  }
  for (const [shape, names] of [
    ["chain", ["acme", "northwind", "contoso"]],
    ["diamond", ["acme", "northwind", "globex"]],
  ] as const) {
    for (const order of permutations(names)) {
      const entry = `main-${shape}-${order.join("-")}.js`;
      // The kits declare no side effects but their CSS, so the application uses what it imports.
      await writeFile(
        join(app, entry),
        `${order.map((name, index) => `import * as kit${index} from ${JSON.stringify(name)};`).join("\n")}\nconsole.log(${order.map((_name, index) => `kit${index}`).join(", ")});\n`,
      );
      const out = join(app, `dist-${shape}-${order.join("-")}`);
      await build({
        build: { cssMinify: false, emptyOutDir: true, minify: false, outDir: out, rolldownOptions: { input: join(app, entry) } },
        configFile: false,
        logLevel: "silent",
        root: app,
      });
      fixtures.css[`kits-app-${shape}-${order.join("-")}`] = (
        await Promise.all((await cssFiles(out)).map((file) => readFile(join(out, file), "utf8")))
      ).join("\n");
    }
  }
}

/**
 * A second build in acme.utilities beside the main build of one package, and
 * an application built from its output that imports the utilities module first.
 */
async function utilitiesCases(): Promise<void> {
  // The folder's name must not match the second build's include pattern.
  const dir = join(root, "second-build");
  await rm(dir, { force: true, recursive: true });
  await mkdir(join(dir, "src/utilities"), { recursive: true });
  await mkdir(join(dir, "node_modules"), { recursive: true });
  await symlink(checkoutRoot, join(dir, "node_modules/dx-styles"), "junction");
  await writeFile(join(dir, "package.json"), JSON.stringify({ "dx-styles": { layers: ["acme"] }, name: "acme", type: "module" }));
  await writeFile(join(dir, "src/index.ts"), `export { button } from "./button.styles";\nexport { textRed } from "./utilities/text.styles";\n`);
  await writeFile(join(dir, "src/button.styles.ts"), module(`export const button = css({ color: "rgb(0, 0, 255)" });`));
  // The source of the second build's module imports the library's statement file before its styles.
  await writeFile(join(dir, "src/utilities/text.styles.ts"), `import "../layers.css";\n${module(`export const textRed = css({ color: "rgb(255, 0, 0)" });`)}`);
  const sublayers = ["tokens", "themes", "components", "utilities"];
  const statement = `@layer ${sublayers.map((name) => `acme.${name}`).join(", ")};`;
  await writeFile(join(dir, "src/layers.css"), `${statement}\n`);

  const out = join(dir, "dist");
  await build({
    build: {
      cssCodeSplit: true,
      cssMinify: false,
      emptyOutDir: true,
      minify: false,
      outDir: out,
      rolldownOptions: {
        external: /^dx-styles/u,
        input: join(dir, "src/index.ts"),
        output: { assetFileNames: "[name][extname]", entryFileNames: "[name].js", format: "es", preserveModules: true, preserveModulesRoot: join(dir, "src") },
        preserveEntrySignatures: "strict",
      },
    },
    configFile: false,
    logLevel: "silent",
    plugins: [
      wyw({ configFile: false, displayName: true, exclude: [/utilities\//u], processors: { dxStyles: { cascade: { layer: "acme", sublayers } } } }),
      wyw({ configFile: false, displayName: true, include: [/utilities\//u], processors: { dxStyles: { cascade: { layer: "acme.utilities" } } } }),
    ],
    root: dir,
  });
  const files = await cssFiles(out);
  const read = async (match: RegExp) => {
    const file = files.find((path) => match.test(path));
    return file === undefined ? "" : readFile(join(out, file), "utf8");
  };
  fixtures.css["utilities-main"] = await read(/button\.styles/u);
  fixtures.css["utilities-second"] = await read(/text\.styles/u);
  const textModule = await readFile(join(out, "utilities/text.styles.js"), "utf8");
  fixtures.css["utilities-module-js"] = textModule;

  // An application that imports the utilities module first and the button second.
  const app = join(root, "second-build-app");
  await rm(app, { force: true, recursive: true });
  await mkdir(join(app, "node_modules"), { recursive: true });
  await symlink(checkoutRoot, join(app, "node_modules/dx-styles"), "junction");
  await writeFile(join(app, "package.json"), JSON.stringify({ name: "acme-app", type: "module" }));
  await writeFile(
    join(app, "main.js"),
    `import { textRed } from ${JSON.stringify(join(out, "utilities/text.styles.js"))};\nimport { button } from ${JSON.stringify(join(out, "button.styles.js"))};\nexport { button, textRed };\n`,
  );
  const appOut = join(app, "dist");
  await build({
    build: {
      cssMinify: false,
      emptyOutDir: true,
      minify: false,
      outDir: appOut,
      rolldownOptions: { input: join(app, "main.js"), preserveEntrySignatures: "strict" },
    },
    configFile: false,
    logLevel: "silent",
    root: app,
  });
  fixtures.css["utilities-app"] = (
    await Promise.all((await cssFiles(appOut)).map((file) => readFile(join(appOut, file), "utf8")))
  ).join("\n");
  fixtures.classes.utilities = {
    button: /"(button_[\w-]+)"/u.exec(await readFile(join(out, "button.styles.js"), "utf8"))?.[1] ?? "",
    textRed: /"(textRed_[\w-]+)"/u.exec(textModule)?.[1] ?? "",
  };
}

/** Two WyW plugin instances in one Vite build: a kit under components/ui/** and the application. */
async function twoInstancesCases(): Promise<void> {
  const dir = join(root, "two-instances");
  await rm(dir, { force: true, recursive: true });
  await mkdir(join(dir, "src/components/ui"), { recursive: true });
  await mkdir(join(dir, "node_modules"), { recursive: true });
  await symlink(checkoutRoot, join(dir, "node_modules/dx-styles"), "junction");
  await writeFile(join(dir, "package.json"), JSON.stringify({ name: "acme-app", type: "module" }));
  await writeFile(
    join(dir, "src/components/ui/button.styles.ts"),
    module(`export const spin = keyframes({ from: { opacity: 0.25 }, to: { opacity: 0.75 } });
export const tokens = createTokenContract({ brand: null }, { prefix: "ui" });
export const uiTheme = createTheme(tokens, { brand: "rgb(0, 128, 0)" });
export const uiButton = css({ color: "rgb(0, 0, 255)", "--acme-probe": "ui" });`),
  );
  await writeFile(join(dir, "src/components/ui/index.ts"), `export * from "./button.styles";\n`);
  await writeFile(
    join(dir, "src/app.styles.ts"),
    `import { css } from "dx-styles";\nimport * as ui from "@ui";\nexport const appButton = css({ color: "rgb(255, 0, 0)", "--acme-probe": "app", borderTopStyle: "solid", borderTopColor: ui.tokens.brand, animation: \`\${ui.spin} 100s linear paused\` });\nexport const appComposed = css(ui.uiButton, { "--acme-composed": "app" });\n`,
  );
  // The application reads the kit at build time only, and the entry exports the kit's handles itself.
  await writeFile(join(dir, "src/main.ts"), `export { appButton, appComposed } from "./app.styles";\nexport { uiButton, uiTheme } from "./components/ui";\n`);

  const variants = {
    "app-unfiltered-before-kit": { app: { include: undefined }, order: "app-first" },
    "app-unfiltered-after-kit": { app: { include: undefined }, order: "kit-first" },
    "displayName-mismatch": { app: { displayName: false, exclude: [/components\/ui\//u] }, order: "kit-first" },
    "disjoint-app-first": { app: { exclude: [/components\/ui\//u] }, order: "app-first" },
    "disjoint-kit-first": { app: { exclude: [/components\/ui\//u] }, order: "kit-first" },
  } as const;

  for (const [name, variant] of Object.entries(variants)) {
    const out = join(dir, "dist", name);
    const kitPlugin = wyw({ configFile: false, displayName: true, include: [/components\/ui\//u], processors: { dxStyles: { cascade: { layer: "ui" } } } });
    const appPlugin = wyw({ configFile: false, displayName: true, ...variant.app, processors: { dxStyles: { cascade: { layer: "app" } } } });
    await build({
      build: {
        cssCodeSplit: false,
        cssMinify: false,
        emptyOutDir: true,
        lib: { cssFileName: "index", entry: join(dir, "src/main.ts"), fileName: "index", formats: ["es"] },
        minify: false,
        outDir: out,
        rolldownOptions: { external: /^dx-styles/u },
      },
      configFile: false,
      logLevel: "silent",
      plugins: variant.order === "app-first" ? [appPlugin, kitPlugin] : [kitPlugin, appPlugin],
      resolve: { alias: { "@ui": join(dir, "src/components/ui/index.ts") } },
      root: dir,
    });
    fixtures.css[`two-instances-${name}`] = (await Promise.all((await cssFiles(out)).map((file) => readFile(join(out, file), "utf8")))).join("\n");
    const js = await readFile(join(out, "index.js"), "utf8");
    fixtures.classes[`two-instances-${name}`] = {
      appButton: /"(appButton_[\w-]+|a[a-z0-9]+)"/u.exec(/appButton = "[^"]+"/u.exec(js)?.[0] ?? "")?.[1] ?? "",
      appComposed: /appComposed = "([^"]+)"/u.exec(js)?.[1] ?? "",
      uiButton: /"(uiButton_[\w-]+)"/u.exec(js)?.[1] ?? "",
      uiTheme: /"(uiTheme_[\w-]+)"/u.exec(js)?.[1] ?? "",
    };
  }
}

/** Base styles, `& :where(<element>)` resets and a base's `!important`, for acme and northwind on it. */
async function kitResetCases(): Promise<void> {
  for (const preprocessor of ["stylis"] as const) {
    await library(`page-wide-${preprocessor}`, {
      "index.ts": module(`export const base = css({ "@layer reset": { ":global()": { "h2": { marginTop: "11px" } } } });
export const part = css({ color: "rgb(1, 2, 3)" });`),
    }, { cascade: { layer: "acme", preprocessor } });
  }

  const kits = join(root, "reset-kits");
  await rm(kits, { force: true, recursive: true });
  const base = await buildLibraryInPackage(kits, "acme", { layer: "acme" }, [], module(`const tokens = createTokenContract({ chip: { bg: null, border: null, flag: null } }, { prefix: "acme" });
export const theme = createTheme(tokens, { chip: { bg: "rgb(9, 9, 9)", border: "var(--acme-chip-bg) !important", flag: "base !important" } });
export const part = css({ "@layer reset": { "& :where(button)": { paddingTop: "13px", color: "rgb(13, 13, 13)" } } });
export const button = css({ paddingTop: "3px", borderTopWidth: "2px", borderTopStyle: "solid" });
export const important = css({ color: "rgb(200, 0, 0) !important" });
export const tokenRoute = css({ backgroundColor: "var(--acme-chip-bg, rgb(1, 1, 1)) !important" });
export const tokenBorder = css({ borderTopStyle: "solid", borderTopWidth: "1px", borderTopColor: "var(--acme-chip-border)" });
export const forwards = css({ animation: "acme-hold 1ms linear forwards", "@keyframes acme-hold": { to: { marginLeft: "17px" } } });`));
  const downstream = await buildLibraryInPackage(kits, "northwind", { after: ["acme"], layer: "northwind" }, ["acme"], module(`export const part = css({ "@layer reset": { "& :where(button)": { paddingTop: "21px" } } });
export const ownPart = css({ "@layer reset": { "&": { paddingTop: "0px" } } });
export const childReset = css({ "@layer reset": { "& > :where(button)": { borderTopWidth: "0px" } } });
export const normal = css({ color: "rgb(0, 200, 0)" });
export const important = css({ color: "rgb(0, 0, 200) !important" });
export const importantSpecific = css({ "&&&": { color: "rgb(0, 100, 100) !important" } });
export const flagNormal = css({ "--acme-chip-flag": "northwind" });
export const flagImportant = css({ "--acme-chip-flag": "northwind !important" });
export const flagSpecific = css({ "&&&": { "--acme-chip-flag": "northwind specific !important" } });
export const tokenSetter = css({ "--acme-chip-bg": "rgb(5, 5, 5)" });
export const marginNormal = css({ marginLeft: "3px" });
export const marginImportant = css({ marginLeft: "4px !important" });
export const animationOverride = css({ animation: "none", marginLeft: "6px" });`));
  fixtures.css["reset-acme"] = base.css.join("\n");
  fixtures.classes["reset-acme"] = base.classes;
  fixtures.css["reset-northwind"] = downstream.css.join("\n");
  fixtures.classes["reset-northwind"] = downstream.classes;
}

async function buildLibraryInPackage(
  rootDir: string,
  name: string,
  cascade: Readonly<Record<string, unknown>>,
  bases: readonly string[],
  source: string,
): Promise<{ css: string[]; classes: Record<string, string> }> {
  const dir = join(rootDir, name);
  await mkdir(join(dir, "src"), { recursive: true });
  await mkdir(join(dir, "node_modules"), { recursive: true });
  await symlink(checkoutRoot, join(dir, "node_modules/dx-styles"), "junction");
  for (const base of bases) {
    await symlink(join(rootDir, base), join(dir, "node_modules", base), "junction");
  }
  const after = (cascade.after as readonly string[] | undefined) ?? [];
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({
      "dx-styles": { layers: [...(after.length > 0 ? ["acme"] : []), cascade.layer] },
      name,
      peerDependencies: Object.fromEntries(bases.map((base) => [base, "*"])),
      type: "module",
    }),
  );
  await writeFile(join(dir, "src/index.ts"), source);
  // Built in the package's own folder, so that its field and its bases are read.
  const out = join(dir, "dist");
  await build({
    build: {
      cssMinify: false,
      emptyOutDir: true,
      lib: { cssFileName: "index", entry: join(dir, "src/index.ts"), fileName: "index", formats: ["es"] },
      minify: false,
      outDir: out,
      rolldownOptions: { external: /^dx-styles/u },
    },
    configFile: false,
    logLevel: "silent",
    plugins: [wyw({ configFile: false, displayName: true, processors: { dxStyles: { cascade } } })],
    root: dir,
  });
  const js = await readFile(join(out, "index.js"), "utf8");
  const classes: Record<string, string> = {};
  for (const [, binding, value] of js.matchAll(/(?:const|var|let) (\w+) = "([^"]+)"/gu)) {
    classes[binding] = value;
  }
  return { classes, css: await Promise.all((await cssFiles(out)).map((file) => readFile(join(out, file), "utf8"))) };
}

/**
 * The CSS that Tailwind CSS writes for three applications of a library with the layer `acme`.
 * `font-bold` needs a registered property, so Tailwind writes `@layer properties;` above
 * everything; `p-4` needs none.
 */
async function tailwindPages(): Promise<void> {
  const statement = "@layer properties, theme, base, acme, components, utilities;";
  const pages: Record<string, { readonly css: string; readonly utilities: readonly string[] }> = {
    "tailwind-properties-first": { css: `${statement}\n@import "tailwindcss";`, utilities: ["font-bold", "p-4"] },
    "tailwind-no-properties": { css: `${statement}\n@import "tailwindcss";`, utilities: ["p-4"] },
    "tailwind-statement-below-import": { css: `@import "tailwindcss";\n${statement}`, utilities: ["font-bold", "p-4"] },
  };

  for (const [name, { css, utilities }] of Object.entries(pages)) {
    const compiler = await compile(css, {
      loadStylesheet: async (id, base) => {
        if (id !== "tailwindcss") {
          throw new Error(`Unexpected import ${id}`);
        }
        const path = join(checkoutRoot, "node_modules/tailwindcss/index.css");
        return { base, content: await readFile(path, "utf8"), path };
      },
    });
    fixtures.css[name] = compiler.build([...utilities]);
  }
}

/** An application on a kit that writes the chosen variants of its recipe as attributes. */
async function selectAppCases(): Promise<void> {
  for (const [name, dxStyles] of Object.entries({
    atomic: { output: "atomic" },
    "atomic, minified": { minifyClassNames: true, output: "atomic" },
    semantic: {},
    "semantic, minified": { minifyClassNames: true },
  })) {
    fixtures.selectApps[name] = await buildSelectApp(
      join(root, `select-app-${name.replaceAll(/\W+/gu, "-")}`),
      dxStyles,
    );
  }
}

export default async function setup(project: TestProject): Promise<void> {
  await rm(root, { force: true, recursive: true });
  await orderCases();
  await globalThemeCases();
  await atRuleCases();
  await newerCssCases();
  await rtlCases();
  await kitCases();
  await utilitiesCases();
  await twoInstancesCases();
  await kitResetCases();
  await tailwindPages();
  await selectAppCases();
  project.provide("cascadeFixtures", fixtures);
}
