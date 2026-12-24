// The host rows: applications of real hosts, copied from test/hosts/apps/<app>/ into
// test/hosts/.tmp/<app>/, with this checkout's dx-styles and the kits it builds installed as
// packed tarballs. Every other dependency of a copy resolves up the tree from test/hosts/, whose
// own lockfile pins the hosts' versions.
import { spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { slugify } from "@wyw-in-js/shared";
import type { Page } from "playwright";
import { inject } from "vitest";

import { firstLayerWithRules, openingStatement } from "../cascade-css.ts";
import { buildKits, chainKits, type BuiltKit, type KitSpec } from "../kits.ts";
import { packDxStyles, run } from "../kit-layouts.ts";
import { installTarball, packPackage } from "../packed-package.ts";

declare module "vitest" {
  export interface ProvidedContext {
    hostEngine: "chromium" | "firefox" | "webkit";
    /** Names the run of the host rows, one name for all its engines. */
    hostRun: string;
  }
}

export const hostsRoot = fileURLToPath(new URL(".", import.meta.url));
export const hostsBin = join(hostsRoot, "node_modules/.bin");
const work = join(hostsRoot, ".tmp");

/** The layers whose order the host pages read, in the order the cascade should give them. */
export const HOST_UNIVERSE = ["acme.themes", "acme.components", "northwind.themes", "northwind.components", "app.themes", "app.components"];

/** acme, and northwind built on it with `cascade.after: ["acme"]` and with a `"use client"` component. */
export const hostKits: readonly KitSpec[] = [
  { layer: "acme", name: "acme", universe: HOST_UNIVERSE },
  { after: ["acme"], bases: ["acme"], clientComponent: true, layer: "northwind", name: "northwind", universe: HOST_UNIVERSE },
];

/** The control: northwind built without `cascade.after`, publishing the field its build declares. */
export const plainHostKits: readonly KitSpec[] = hostKits.map((spec) =>
  spec.name === "northwind" ? { bases: spec.bases, clientComponent: true, layer: spec.layer, name: spec.name, universe: spec.universe } : spec,
);

/** The value each pair property takes in the application's own layer, as the kits' sources set them. */
function appPairValues(layer: string): Record<string, string> {
  const own = HOST_UNIVERSE.indexOf(layer);
  const values: Record<string, string> = {};
  HOST_UNIVERSE.forEach((_other, index) => {
    if (index === own) return;
    const [i, j] = own < index ? [own, index] : [index, own];
    values[`w${i}${j}`] = String(own);
  });
  return values;
}

/** The application's own style module: its theme and its component in the app layer. */
export function appStylesModule(): string {
  const themes = appPairValues("app.themes");
  const components = Object.fromEntries(Object.entries(appPairValues("app.components")).map(([key, value]) => [`--pr-${key}`, value]));
  return `import { createTheme, createTokenContract, createVar, css, keyframes, recipe, setVar, slotRecipe } from "dx-styles";

export const appTokens = createTokenContract(${JSON.stringify(Object.fromEntries(Object.keys(themes).map((key) => [key, null])))}, { prefix: "pr" });

export const appTheme = createTheme(appTokens, ${JSON.stringify(themes)});

export const appBox = css(${JSON.stringify({ ...components, padding: "1px" })});

// One call of each other kind of hashed name.
export const appVar = createVar();
export const appFade = keyframes({ from: { opacity: 0.5 }, to: { opacity: 1 } });
export const appCard = css(setVar(appVar, "3px"), { rowGap: appVar, animation: \`\${appFade} 1s linear both\` });
export const appPulse = css({ animation: "pulse 2s linear both", "@keyframes pulse": { from: { outlineOffset: "0px" }, to: { outlineOffset: "2px" } } });
export const appButton = recipe({
  base: { display: "inline-flex" },
  variants: { tone: { primary: { color: "rgb(0, 0, 255)" }, neutral: { color: "rgb(128, 128, 128)" } } },
  defaultVariants: { tone: "neutral" },
});
export const appField = slotRecipe({
  slots: ["root", "label"],
  base: { root: { display: "grid" }, label: { fontWeight: 600 } },
  variants: { size: { sm: { root: { paddingTop: "2px" } }, lg: { root: { paddingTop: "8px" } } } },
  defaultVariants: { size: "sm" },
});
`;
}

/** The calls of `appStylesModule()` in module order: the call index of each is its position. */
export const APP_CALLS = ["appTokens", "appTheme", "appBox", "appVar", "appFade", "appCard", "appPulse", "appButton", "appField"] as const;

/** A call of `appStylesModule()`. */
export type AppCall = (typeof APP_CALLS)[number];

/** The calls whose names are classes that an element of the page carries. */
export const APP_CLASS_CALLS = ["appTheme", "appBox", "appCard", "appPulse", "appButton", "appField"] as const;

/**
 * The calls whose names a page renders: the classes, and the values of createVar() and keyframes(),
 * which the element `#kinds-server` or `#kinds-client` shows as `data-var` and `data-keyframes`.
 */
export const APP_RENDERED_CALLS = [...APP_CLASS_CALLS, "appVar", "appFade"] as const;

/** The `data-var` and `data-keyframes` that an element of the app's kinds shows, from the expected names. */
export const renderedValues = (name: (title: AppCall) => string) => ({ keyframes: name("appFade"), var: `var(--${name("appVar")})` });

/** Reads `data-var` and `data-keyframes` of the element of the app's kinds. */
export const renderedValuesScript = `(() => {
  const kinds = document.querySelector('[id^="kinds-"]');
  return { keyframes: kinds.dataset.keyframes, var: kinds.dataset.var };
})()`;

/** The name the default salt gives a call of the app's style module: `<name>:<path in the package>:<call index>`. */
export const saltedAppName = (pkg: string, path: string, title: AppCall) =>
  `${title}_${title.charAt(0).toLowerCase()}${slugify(`${pkg}:${path}:${APP_CALLS.indexOf(title)}`)}`;

export interface PreparedHost {
  readonly dir: string;
  readonly kits: Readonly<Record<string, BuiltKit>>;
}

/**
 * Builds the kits, packs them with dx-styles and copies the application's sources into its own
 * folder, with the tarballs unpacked into its node_modules.
 */
export async function prepareHost(
  app: string,
  files: Readonly<Record<string, string>> = {},
  specs: readonly KitSpec[] = hostKits,
  source: string = app,
): Promise<PreparedHost> {
  const dir = join(work, app);
  const kitsRoot = join(work, `${app}-kits`);
  const tarballs = join(work, `${app}-tarballs`);
  await rm(dir, { force: true, recursive: true });
  await rm(kitsRoot, { force: true, recursive: true });
  await rm(tarballs, { force: true, recursive: true });
  await mkdir(kitsRoot, { recursive: true });

  const kits = await buildKits(kitsRoot, specs);
  const dxStyles = await packDxStyles(tarballs);
  cpSync(resolve(hostsRoot, "apps", source), dir, { recursive: true, verbatimSymlinks: true });
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(dir, path, ".."), { recursive: true });
    await writeFile(join(dir, path), text);
  }
  await installTarball(dxStyles, join(dir, "node_modules"), "dx-styles");
  for (const spec of specs) {
    await installTarball(packPackage(kits[spec.name].dir, tarballs), join(dir, "node_modules"), spec.name);
  }

  const vite = resolvedViteVersion(dir);
  if (vite !== "8.4.2") {
    throw new Error(`the host copy ${dir} resolves vite ${vite}, not 8.4.2: install test/hosts with its lockfile`);
  }
  return { dir, kits };
}

/**
 * An application of the host rows, prepared and built once in a run and read by every engine: what
 * a host builds does not depend on the browser. The first engine builds it and leaves a record of
 * the run and of what it built from; the engines after it find the record and get the same folder.
 */
export async function buildHost(
  app: string,
  build: (dir: string) => void | Promise<void>,
  files: Readonly<Record<string, string>> = {},
  specs: readonly KitSpec[] = hostKits,
  source: string = app,
): Promise<string> {
  const path = join(work, `${app}.json`);
  const record = { inputs: JSON.stringify({ files, source, specs }), run: inject("hostRun") };
  if (existsSync(path)) {
    const found = JSON.parse(readFileSync(path, "utf8")) as typeof record;
    if (found.run === record.run) {
      if (found.inputs !== record.inputs) throw new Error(`two applications of the host rows are named ${app}`);
      return join(work, app);
    }
    await rm(path);
  }
  const { dir } = await prepareHost(app, files, specs, source);
  await build(dir);
  await writeFile(path, JSON.stringify(record));
  return dir;
}

/** The version of `vite` that a module of the copy resolves. */
export function resolvedViteVersion(dir: string): string {
  try {
    const manifest = createRequire(join(dir, "package.json")).resolve("vite/package.json");
    return (JSON.parse(readFileSync(manifest, "utf8")) as { version: string }).version;
  } catch {
    return "none";
  }
}

export function runIn(dir: string, bin: string, args: readonly string[], env: NodeJS.ProcessEnv = {}): string {
  return run(join(hostsBin, bin), args, dir, env);
}

/** The texts of the files under a folder, at any depth, whose names end with the extension. */
export function filesUnder(dir: string, extension: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"));
}

export async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

export interface RunningServer {
  readonly url: string;
  /** What the server has written so far. */
  readonly output: () => string;
  stop(): Promise<void>;
}

/** Starts a host's server and waits until it answers on its port. */
export async function startServer(dir: string, bin: string, args: readonly string[], port: number, env: NodeJS.ProcessEnv = {}): Promise<RunningServer> {
  const child: ChildProcess = spawn(isAbsolute(bin) ? bin : join(hostsBin, bin), args, {
    cwd: dir,
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(port), ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout?.on("data", (chunk: Buffer) => (output += chunk.toString()));
  child.stderr?.on("data", (chunk: Buffer) => (output += chunk.toString()));
  const url = `http://127.0.0.1:${port}/`;
  const stop = () =>
    new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      // A dev server that ignores SIGTERM gets SIGKILL after five seconds.
      const kill = setTimeout(() => child.kill("SIGKILL"), 5_000);
      child.once("exit", () => {
        clearTimeout(kill);
        resolve();
      });
      child.kill("SIGTERM");
    });
  const started = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error(`${bin} exited with ${child.exitCode}:\n${output}`);
    try {
      const response = await fetch(url);
      // Nuxt's development server answers 503 until it has built the application.
      if (response.status !== 503) break;
    } catch {
      // Not listening yet.
    }
    if (Date.now() - started > 60_000) {
      await stop();
      throw new Error(`${bin} did not answer on ${url}:\n${output}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return { output: () => output, stop, url };
}

/** A `link` or `style` element of a page, and the layer statement of its sheet. */
export interface PageSheet {
  readonly element: string;
  /** The path of a link's stylesheet; empty for a style element. */
  readonly href: string;
  /** The names of the layer statement that the sheet opens with; empty when another rule is first. */
  readonly statement: readonly string[];
  /** The first layer whose rules the sheet has; undefined when it has none. */
  readonly rules?: string;
}

/** What a read of a host page records. */
export interface PageRead {
  /** The page's `link` and `style` elements, in document order. */
  readonly sheets: readonly PageSheet[];
  /** The layer names that the sheets declare, in the order they first declare them. */
  readonly declared: readonly string[];
  /** The winner of each pair of layers on `#probe`, as `pairWinnersScript` reads it. */
  readonly winners: Readonly<Record<string, string>>;
}

/** The page's stylesheet `link` and `style` elements in document order, with the layer statements their sheets open with. */
export async function readSheets(page: Page): Promise<PageSheet[]> {
  const sheets = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel~="stylesheet"], style')].map((node) => ({
      css: [...(node.sheet?.cssRules ?? [])].map((rule) => rule.cssText).join("\n"),
      element: node.localName,
      href: node instanceof HTMLLinkElement ? new URL(node.href, location.href).pathname : "",
    })),
  );
  return sheets.map(({ css, element, href }) => ({ element, href, rules: firstLayerWithRules(css), statement: openingStatement(css) }));
}

/**
 * Reads a host page once `#probe` is there: the order of its `link` and `style` elements, the
 * layers its sheets declare and the winner of each pair of layers among the first `size` of the
 * universe on `#probe`. The order of the elements is printed under `label`.
 */
export async function readHostPage(page: Page, size: number, label: string): Promise<PageRead> {
  await page.waitForSelector("#probe");
  const read: PageRead = {
    declared: await page.evaluate(declaredLayersScript),
    sheets: await readSheets(page),
    winners: await page.evaluate(pairWinnersScript("#probe", size)),
  };
  const sheets = read.sheets.map((sheet) => `${sheet.element}${sheet.href === "" ? "" : ` ${sheet.href}`} [${sheet.statement.join(", ")}]`);
  console.log(`${label}: ${sheets.join(" | ")}`);
  return read;
}

/** The names of the page's first layer statement: that of the first sheet, in element order, that has one. */
export const firstStatement = (read: PageRead): readonly string[] =>
  read.sheets.find(({ statement }) => statement.length > 0)?.statement ?? [];

/**
 * The first layer whose rules the page has. It shows which kit loads first where one file holds several kits: a
 * minifier may merge their statements in the order of the layers, and keeps the rules in the order of the modules.
 */
export const firstRules = (read: PageRead): string | undefined => read.sheets.find(({ rules }) => rules !== undefined)?.rules;

/**
 * The winner of every pair of layers of the universe on one element: for the pair (i, j), the
 * index of the layer whose rule sets the pair's property, read from the computed style.
 */
const pairWinnersScript = (selector: string, size: number) => `(() => {
  const style = getComputedStyle(document.querySelector(${JSON.stringify(selector)}));
  const winners = {};
  for (let i = 0; i < ${size}; i++) for (let j = i + 1; j < ${size}; j++) {
    winners[i + "-" + j] = style.getPropertyValue("--pr-w" + i + j).trim();
  }
  return winners;
})()`;

/** The winners when the layers rank in the universe's order: the later layer of each pair. */
export function expectedWinners(size: number): Record<string, string> {
  const winners: Record<string, string> = {};
  for (let i = 0; i < size; i++) for (let j = i + 1; j < size; j++) winners[`${i}-${j}`] = String(j);
  return winners;
}

/** The layer names that the page's stylesheets declare, outer layers included, in the order they first declare them. */
export const declaredLayersScript = `(() => {
  const names = [];
  const declare = (full) => full.split(".").forEach((_, index, segments) => {
    const name = segments.slice(0, index + 1).join(".");
    if (!names.includes(name)) names.push(name);
  });
  const visit = (rules, prefix) => {
    for (const rule of rules) {
      if (rule instanceof CSSLayerStatementRule) {
        for (const name of rule.nameList) declare(prefix + name);
      } else if (rule instanceof CSSLayerBlockRule) {
        declare(prefix + rule.name);
        visit(rule.cssRules, prefix + rule.name + ".");
      } else if (rule.cssRules) visit(rule.cssRules, prefix);
    }
  };
  for (const sheet of document.styleSheets) visit(sheet.cssRules, "");
  return names;
})()`;

/** The kits of the chain (contoso on northwind on acme) and of the diamond (northwind and globex on acme). */
export const CHAIN_UNIVERSE = chainKits[0].universe;

/** The bases of each kit of the chain and the diamond, transitive ones included. */
const BASES: Readonly<Record<string, readonly string[]>> = { contoso: ["northwind", "acme"], globex: ["acme"], northwind: ["acme"] };

/**
 * The pairs whose winner the cascade sets without the application's statement: in each kit its
 * components above its themes, and every layer of a kit above every layer of each of its bases.
 * Pairs of kits that do not build on each other (globex and northwind) have no expected winner.
 */
export function chainExpectations(): Record<string, string> {
  const index = (name: string) => CHAIN_UNIVERSE.indexOf(name);
  const expected: Record<string, string> = {};
  const above = (lower: string, upper: string) => {
    const [i, j] = [index(lower), index(upper)];
    expected[`${Math.min(i, j)}-${Math.max(i, j)}`] = String(j);
  };
  for (const kit of ["acme", "northwind", "contoso", "globex"]) {
    above(`${kit}.themes`, `${kit}.components`);
    for (const base of BASES[kit] ?? []) {
      for (const lower of ["themes", "components"]) for (const upper of ["themes", "components"]) above(`${base}.${lower}`, `${kit}.${upper}`);
    }
  }
  return expected;
}

/** The winners of the pairs that `chainExpectations()` names, from all the winners of a page. */
export function chainWinners(winners: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.keys(chainExpectations()).map((pair) => [pair, winners[pair] ?? ""]));
}
