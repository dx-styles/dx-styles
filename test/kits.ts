// Kits built on kits, built by WyW and this checkout's processors in Vite library builds with
// `preserveModules`, for the pipeline, browser and host cases. Each kit is a folder with its own
// package.json (its published `"dx-styles".layers` field and peers) and node_modules links to
// this checkout and to the folders of its bases, as a package manager would lay them out.
import { readdir, readFile, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import wyw from "@wyw-in-js/vite";
import { build } from "vite";

export const checkout = fileURLToPath(new URL("..", import.meta.url));

export interface KitSpec {
  /** The package name, which is also the folder name. */
  readonly name: string;
  readonly layer: string;
  readonly after?: readonly string[];
  /** The kits it is built on, by package name: its peers. */
  readonly bases?: readonly string[];
  /** The published field's layers; `null` publishes no field. Default: what the build declares. */
  readonly publish?: readonly string[] | null;
  readonly sublayers?: readonly string[];
  /**
   * The layers whose order the pages read: for each pair of them, one custom property that only
   * those two layers' rules set, each to its own index.
   */
  readonly universe: readonly string[];
  /** A contract of its own, `chip`, with a theme that sets its one token and a dark theme named `acme-dark`. */
  readonly chip?: boolean;
  /** The base whose `chip` contract this kit imports and re-themes. */
  readonly rethemes?: string;
  /**
   * A hand-written layer of this name that the kit ships after its built CSS, in `dist/final.css`,
   * which its entry imports after its own CSS. Its rule is on the class of the same name.
   */
  readonly final?: string;
  /**
   * A React component of the kit in a `"use client"` module, `dist/probe.js`, which imports the
   * kit's entry and puts its theme and component classes next to the classes it is given.
   */
  readonly clientComponent?: boolean;
}

const CLIENT_COMPONENT = `"use client";

import { createElement } from "react";

import { box, theme } from "./index.js";

export function Probe({ className, ...props }) {
  return createElement("div", { ...props, className: [theme, box, className].filter(Boolean).join(" ") });
}
`;

export interface BuiltKit {
  readonly dir: string;
  /** The CSS files of the build, in path order, with their paths. */
  readonly files: readonly { readonly path: string; readonly css: string }[];
  /** The classes a page puts on one element for the kit: its theme and its component. */
  readonly classes: readonly string[];
  /** The classes of the `chip` theme and of the re-theme of a base's `chip`, when the kit has them. */
  readonly chipClasses: Readonly<Record<string, string>>;
  readonly manifest: Readonly<Record<string, unknown>>;
}

/**
 * The custom property that the layers `universe[i]` and `universe[j]` set, `i < j`. Every kit
 * names its tokens with the same readable prefix, so its theme and its component set the same
 * properties.
 */
export const pairProperty = (i: number, j: number) => `--pr-w${i}${j}`;

export function pairValues(universe: readonly string[], layer: string): Record<string, string> {
  const own = universe.indexOf(layer);
  if (own < 0) return {};
  const values: Record<string, string> = {};
  universe.forEach((_other, index) => {
    if (index === own) return;
    const [i, j] = own < index ? [own, index] : [index, own];
    values[`w${i}${j}`] = String(own);
  });
  return values;
}

/**
 * `box` comes last, so that the last two rules of the file are in two layers. A file that ends
 * with two rules of one layer fails in a Nuxt build: cssnano merges the two and leaves the layer
 * statement between them at the end, without its `;`, and Vite joins the next file to it.
 */
function kitSource(spec: KitSpec): string {
  const tag = spec.name.replaceAll(/[^a-z]/gu, "");
  const themes = pairValues(spec.universe, `${spec.layer}.themes`);
  const themeValues = Object.keys(themes).length > 0 ? themes : { [`own${tag}`]: "1" };
  const components = Object.fromEntries(
    Object.entries(pairValues(spec.universe, `${spec.layer}.components`)).map(([key, value]) => [`--pr-${key}`, value]),
  );
  const chip = spec.chip === true
    ? `\n// A contract that a kit built on this one re-themes.
export const chip = createTokenContract({ bg: null }, { prefix: "acme-chip" });
export const chipTheme = createTheme(chip, { bg: "rgb(1, 1, 1)" });
export const chipDark = createTheme(chip, { bg: "rgb(3, 3, 3)" }, { name: "acme-dark" });
`
    : "";
  const retheme = spec.rethemes === undefined
    ? ""
    : `\n// The base's own contract, re-themed in this kit's layer.
export const chipRetheme = createTheme(baseChip, { bg: "rgb(2, 2, 2)" });
createGlobalTheme(".acme-dark", baseChip, { bg: "rgb(4, 4, 4)" }, { sublayer: "themes" });
`;
  return `import { createGlobalTheme, createTheme, createTokenContract, css } from "dx-styles";
${spec.rethemes === undefined ? "" : `import { chip as baseChip } from ${JSON.stringify(spec.rethemes)};\n`}
// The order probe's theme values: readable names, shared by every kit.
export const tokens = createTokenContract(${JSON.stringify(Object.fromEntries(Object.keys(themeValues).map((key) => [key, null])))}, { prefix: "pr" });

export const theme = createTheme(tokens, ${JSON.stringify(themeValues)});
${chip}${retheme}
export const box = css(${JSON.stringify({ ...components, color: "rgb(1, 2, 3)" })});
`;
}

/** Writes and builds one kit; its bases must be built already. */
export async function buildKitFromSpec(
  root: string,
  spec: KitSpec,
  options: { readonly preprocessor?: "none" | "stylis" } = {},
): Promise<BuiltKit> {
  const dir = join(root, spec.name);
  await rm(dir, { force: true, recursive: true });
  await mkdir(join(dir, "src"), { recursive: true });
  await mkdir(join(dir, "node_modules"), { recursive: true });
  await symlink(checkout, join(dir, "node_modules/dx-styles"), "junction");
  for (const base of spec.bases ?? []) {
    await symlink(join(root, base), join(dir, "node_modules", base), "junction");
  }

  const cascade = {
    layer: spec.layer,
    ...(spec.after === undefined ? {} : { after: spec.after }),
    ...(spec.sublayers === undefined ? {} : { sublayers: spec.sublayers }),
    ...(options.preprocessor === undefined ? {} : { preprocessor: options.preprocessor }),
  };
  const manifest: Record<string, unknown> = {
    name: spec.name,
    version: "1.0.0",
    type: "module",
    exports: { ".": { import: "./dist/index.js" }, "./*": { import: "./dist/*" } },
    sideEffects: ["**/*.css"],
    ...(spec.bases === undefined || spec.bases.length === 0
      ? {}
      : { peerDependencies: Object.fromEntries(spec.bases.map((base) => [base, "^1.0.0"])) }),
  };
  await writeFile(join(dir, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  await writeFile(join(dir, "src/index.ts"), kitSource(spec));

  await build({
    build: {
      cssCodeSplit: true,
      emptyOutDir: true,
      minify: false,
      outDir: join(dir, "dist"),
      rolldownOptions: {
        external: (id) => !id.startsWith(".") && !id.startsWith("/") && !id.startsWith("\0"),
        input: join(dir, "src/index.ts"),
        output: {
          assetFileNames: "[name][extname]",
          entryFileNames: "[name].js",
          format: "es",
          preserveModules: true,
          preserveModulesRoot: join(dir, "src"),
        },
        preserveEntrySignatures: "strict",
      },
      target: "es2022",
    },
    configFile: false,
    logLevel: "silent",
    plugins: [
      wyw({
        configFile: false,
        displayName: true,
        ...(options.preprocessor === "none" ? { preprocessor: "none" } : {}),
        processors: { dxStyles: { cascade } },
      }),
    ],
    root: dir,
  });

  const declared = await declaredLayers(dir);
  if (spec.publish !== null) {
    // The field the kit publishes: what its build declares, unless the spec writes another.
    const published = { ...manifest, "dx-styles": { layers: spec.publish ?? declared } };
    await writeFile(join(dir, "package.json"), `${JSON.stringify(published, null, 2)}\n`);
  }

  if (spec.final !== undefined) {
    const declarations = Object.entries(pairValues(spec.universe, spec.final))
      .map(([key, value]) => `--pr-${key}: ${value};`)
      .join(" ");
    await writeFile(join(dir, "dist/final.css"), `@layer ${spec.final} {\n  .${spec.final} { ${declarations} }\n}\n`);
    const entry = await readFile(join(dir, "dist/index.js"), "utf8");
    const ownCss = /^import "\.\/[^"]+\.css";\n/mu.exec(entry);
    if (ownCss === null) throw new Error(`the entry of ${spec.name} imports no CSS of its own`);
    const at = ownCss.index + ownCss[0].length;
    await writeFile(join(dir, "dist/index.js"), `${entry.slice(0, at)}import "./final.css";\n${entry.slice(at)}`);
  }

  if (spec.clientComponent === true) await writeFile(join(dir, "dist/probe.js"), CLIENT_COMPONENT);

  const files = await cssFilesOf(join(dir, "dist"));
  const js = await readFile(join(dir, "dist/index.js"), "utf8");
  const classOf = (binding: string) => new RegExp(`(?:const|var|let) ${binding} = "([^"]+)"`, "u").exec(js)?.[1] ?? "";
  return {
    chipClasses: Object.fromEntries(
      ["chipTheme", "chipRetheme"]
        .map((binding): [string, string] => [binding, classOf(binding)])
        .filter(([, name]) => name !== ""),
    ),
    classes: [classOf("theme"), classOf("box"), spec.final ?? ""].filter((name) => name !== ""),
    dir,
    files,
    manifest: JSON.parse(await readFile(join(dir, "package.json"), "utf8")) as Record<string, unknown>,
  };
}

/** The layers a kit's build declares: its chain from the statement, then its own layer. */
async function declaredLayers(dir: string): Promise<string[]> {
  const [first] = await cssFilesOf(join(dir, "dist"));
  const statement = /@layer ([^{;]+);/u.exec(first?.css ?? "")?.[1] ?? "";
  const names = statement.split(",").map((name) => name.trim());
  const own = names.findIndex((name) => /\.tokens$/u.test(name));
  return [...names.slice(0, own), names[own].replace(/\.tokens$/u, "")];
}

export async function cssFilesOf(dir: string): Promise<{ path: string; css: string }[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const paths = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".css"))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
  return Promise.all(paths.map(async (path) => ({ css: await readFile(path, "utf8"), path: relative(dir, path) })));
}

const CHAIN = ["acme.themes", "acme.components", "northwind.themes", "northwind.components", "contoso.themes", "contoso.components"];
const DIAMOND = ["acme.themes", "acme.components", "northwind.themes", "northwind.components", "globex.themes", "globex.components"];
const VENDOR = ["vendor.acme.themes", "vendor.acme.components", "vendor.northwind.themes", "vendor.northwind.components"];
const TAILWIND = ["base", "components", "utilities", "components.acme.themes", "components.acme.components", "northwind.themes", "northwind.components"];

/** The kits of the chain acme ← northwind ← contoso and of the diamond, northwind and globex on acme. */
export const chainKits: readonly KitSpec[] = [
  { chip: true, layer: "acme", name: "acme", universe: [...new Set([...CHAIN, ...DIAMOND])] },
  { after: ["acme"], bases: ["acme"], layer: "northwind", name: "northwind", rethemes: "acme", universe: [...new Set([...CHAIN, ...DIAMOND])] },
  { after: ["northwind"], bases: ["northwind"], layer: "contoso", name: "contoso", universe: [...new Set([...CHAIN, ...DIAMOND])] },
  { after: ["acme"], bases: ["acme"], layer: "globex", name: "globex", universe: [...new Set([...CHAIN, ...DIAMOND])] },
];

/** The vendor pair: a base inside an outer layer, and a downstream in the same outer layer. */
export const vendorKits: readonly KitSpec[] = [
  { layer: "vendor.acme", name: "vendor-acme", universe: VENDOR },
  { after: ["vendor.acme"], bases: ["vendor-acme"], layer: "vendor.northwind", name: "vendor-northwind", universe: VENDOR },
  // The control: the downstream built without cascade.after, publishing no field.
  { bases: ["vendor-acme"], layer: "vendor.northwind", name: "vendor-northwind-plain", publish: null, universe: VENDOR },
];

/** The components.acme pair: a base inside Tailwind's components layer, and a downstream on it. */
export const tailwindKits: readonly KitSpec[] = [
  { layer: "components.acme", name: "components-acme", universe: TAILWIND },
  { after: ["components.acme"], bases: ["components-acme"], layer: "northwind", name: "northwind-on-components", universe: TAILWIND },
];

/** Builds kits in their order, each after its bases. */
export async function buildKits(
  root: string,
  specs: readonly KitSpec[],
  options: { readonly preprocessor?: "none" | "stylis" } = {},
): Promise<Record<string, BuiltKit>> {
  const built: Record<string, BuiltKit> = {};
  for (const spec of specs) {
    built[spec.name] = await buildKitFromSpec(root, spec, options);
  }
  return built;
}
