// Builds of the fixture library and the minifier steps of the pipeline matrix. The library is
// copied into `.tmp/pipeline/` with `node_modules/dx-styles` linked to this checkout, so WyW finds
// the processors through the package's `wyw-in-js.tags`, as in a user's project.
import { cp, mkdir, readFile, readdir, rm, symlink } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import wyw from "@wyw-in-js/vite";
import browserslist from "browserslist";
import cssnano from "cssnano";
import { transform as esbuildTransform } from "esbuild";
import {
  browserslistToTargets,
  transform as lightningcssTransform,
} from "lightningcss";
import { transform as lightningcssLatestTransform } from "lightningcss-latest";
import postcss from "postcss";
import { resolveConfig, type InlineConfig, type PluginOption } from "vite";

export const checkoutRoot = fileURLToPath(new URL("../..", import.meta.url));
export const pipelineRoot = join(checkoutRoot, ".tmp", "pipeline");
export const fixturesRoot = join(checkoutRoot, "test", "fixtures");

/** A target that supports CSS nesting; it does not cover `:dir()`. */
export const nestingTarget = [
  "chrome112",
  "edge112",
  "firefox117",
  "safari16.5",
  "ios16.5",
];

/** A target with no Chrome or Edge below 120 and no Safari or iOS below 16.4: Vite keeps `:dir()`. */
export const directionTarget = [
  "chrome120",
  "edge120",
  "firefox117",
  "safari16.4",
];

/** Vite's default `build.cssTarget`, read from the installed Vite. */
export async function viteDefaultCssTarget(): Promise<string[]> {
  const config = await resolveConfig(
    { configFile: false, logLevel: "silent", root: pipelineRoot },
    "build",
  );
  const target = config.build.cssTarget;
  if (!Array.isArray(target)) {
    throw new Error(`Unexpected default cssTarget ${JSON.stringify(target)}`);
  }
  return target;
}

/** An esbuild-style target (`chrome111`, `ios16.4`) as a browserslist query (`chrome 111`, `ios_saf 16.4`). */
export function toBrowserslist(target: readonly string[]): string[] {
  return target.map((entry) => {
    const match = /^([a-z]+)(\d.*)$/.exec(entry);
    if (!match) throw new Error(`Unexpected target ${entry}`);
    return `${match[1] === "ios" ? "ios_saf" : match[1]} ${match[2]}`;
  });
}

/** Copies the fixture library into `.tmp/pipeline/<name>/` and links dx-styles into it. */
export async function prepareFixtureLibrary(name: string): Promise<string> {
  const root = join(pipelineRoot, name);
  await rm(root, { force: true, recursive: true });
  await mkdir(root, { recursive: true });
  await cp(join(fixturesRoot, "acme"), root, { recursive: true });
  await mkdir(join(root, "node_modules"), { recursive: true });
  await symlink(
    checkoutRoot,
    join(root, "node_modules", "dx-styles"),
    "junction",
  );
  return root;
}

/** The cascade of the fixture library's semantic builds in the matrix's cascade variant. */
export const fixtureCascade = {
  layer: "acme",
  sublayers: ["tokens", "themes", "contrast", "components"],
} as const;

export interface WywPluginOptions {
  /** The `cascade` of the semantic instance; the atomic instance never has one. */
  readonly cascade?: Readonly<Record<string, unknown>>;
}

/** WyW for the fixture library: semantic output, and atomic output for `*.atomic.ts` modules. */
export function wywPlugins(options: WywPluginOptions = {}): PluginOption[] {
  const { cascade } = options;
  return [
    wyw({
      configFile: false,
      displayName: true,
      exclude: [/\.atomic\.ts$/],
      ...(cascade === undefined ? {} : { processors: { dxStyles: { cascade } } }),
    }),
    wyw({
      configFile: false,
      displayName: true,
      include: [/\.atomic\.ts$/],
      processors: { dxStyles: { output: "atomic" } },
    }),
  ];
}

export type BuildKind = "library-one-file" | "library-modules" | "application";

const external = (id: string) => /^(dx-styles|react|react-dom)(\/|$)/.test(id);

/** The Vite configuration of one build of the fixture library at `root`. */
export function buildConfig(
  root: string,
  kind: BuildKind,
  outDir: string,
  overrides: {
    build?: InlineConfig["build"];
    cascade?: WywPluginOptions["cascade"];
    css?: InlineConfig["css"];
  } = {},
): InlineConfig {
  const base: InlineConfig["build"] =
    kind === "library-one-file"
      ? {
          lib: {
            entry: join(root, "src/index.ts"),
            formats: ["es"],
            fileName: "index",
            cssFileName: "index",
          },
          cssCodeSplit: false,
          rolldownOptions: { external },
        }
      : kind === "library-modules"
        ? {
            minify: false,
            cssCodeSplit: true,
            target: "es2022",
            rolldownOptions: {
              input: join(root, "src/index.ts"),
              preserveEntrySignatures: "strict",
              external,
              output: {
                format: "es",
                preserveModules: true,
                preserveModulesRoot: join(root, "src"),
                entryFileNames: "[name].js",
                assetFileNames: "[name][extname]",
              },
            },
          }
        : {
            cssCodeSplit: true,
            rolldownOptions: { input: join(root, "app/main.ts") },
          };
  return {
    root,
    configFile: false,
    logLevel: "silent",
    plugins: wywPlugins({ cascade: overrides.cascade }),
    css: overrides.css,
    build: { outDir, emptyOutDir: true, ...base, ...overrides.build },
  };
}

/** The CSS files under `dir`, as paths relative to it, sorted. */
export async function cssFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".css"))
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    .sort();
}

export async function readCssFiles(dir: string): Promise<string[]> {
  return Promise.all(
    (await cssFiles(dir)).map((file) => readFile(join(dir, file), "utf8")),
  );
}

export type Minifier =
  | "lightningcss-vite"
  | "lightningcss-latest"
  | "esbuild"
  | "cssnano";

export const minifiers: readonly Minifier[] = [
  "lightningcss-vite",
  "lightningcss-latest",
  "esbuild",
  "cssnano",
];

/** Minifies one CSS file as a separate step, at an esbuild-style target. */
export async function minify(
  minifier: Minifier,
  css: string,
  target: readonly string[],
): Promise<string> {
  const query = toBrowserslist(target);
  switch (minifier) {
    case "lightningcss-vite":
    case "lightningcss-latest": {
      const transform =
        minifier === "lightningcss-vite"
          ? lightningcssTransform
          : lightningcssLatestTransform;
      const result = transform({
        filename: "input.css",
        code: Buffer.from(css),
        minify: true,
        targets: browserslistToTargets(browserslist(query)),
      });
      return Buffer.from(result.code).toString("utf8");
    }
    case "esbuild":
      return (
        await esbuildTransform(css, {
          loader: "css",
          minify: true,
          target: [...target],
        })
      ).code;
    case "cssnano":
      return (
        await postcss([cssnano({ browserslist: { query } })]).process(css, {
          from: undefined,
        })
      ).css;
  }
}
