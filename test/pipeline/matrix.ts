// The cases of the pipeline matrix: every build of the fixture library through every minifier at
// two CSS targets, and the CSS of the Next.js example's production build through the same
// minifiers. The global setup builds them once; a check that holds for every case reads
// `matrixCases()` and `readCase()`.
import { existsSync, readFileSync } from "node:fs";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { build } from "vite";

import {
  buildConfig,
  checkoutRoot,
  cssFiles,
  directionTarget,
  fixturesRoot,
  minifiers,
  minify,
  nestingTarget,
  pipelineRoot,
  prepareFixtureLibrary,
  readCssFiles,
  viteDefaultCssTarget,
  type BuildKind,
  type Minifier,
} from "./builds";
import {
  nextBuild,
  nextDefaultBrowserslist,
  prepareNextApp,
  type NextAppOptions,
} from "./next-build";

export type TargetName = "vite-default" | "nesting";
export type CaseBuild = BuildKind | "next-example";

export interface MatrixCase {
  /** `<build> / <minifier> / <target>`. */
  readonly name: string;
  readonly build: CaseBuild;
  readonly minifier: Minifier;
  readonly target: TargetName;
  /** The directory that holds the case's CSS files. */
  readonly dir: string;
}

export type NextExampleVariant =
  | "next-default-targets"
  | "browserslist-120"
  | "dir-selector-excluded";

export interface MatrixManifest {
  readonly cases: readonly MatrixCase[];
  /** The production build of the Next.js example copy per variant: its directory. */
  readonly nextExample: Readonly<Record<NextExampleVariant, string>>;
  /** The fixture library built with `preserveModules` and Vite's defaults. */
  readonly libraryModules: string;
  readonly targets: Readonly<Record<TargetName, readonly string[]>>;
}

const manifestPath = join(pipelineRoot, "matrix.json");
const buildKinds: readonly BuildKind[] = [
  "library-one-file",
  "library-modules",
  "application",
];

export const nextExampleBrowserslist120 = [
  "chrome 120",
  "edge 120",
  "firefox 111",
  "safari 16.4",
];

async function writeCss(
  dir: string,
  files: readonly { name: string; css: string }[],
): Promise<void> {
  await rm(dir, { force: true, recursive: true });
  await mkdir(dir, { recursive: true });
  for (const file of files) {
    const path = join(dir, file.name);
    await mkdir(join(path, ".."), { recursive: true });
    await writeFile(path, file.css);
  }
}

async function minifyDir(
  minifier: Minifier,
  source: string,
  target: readonly string[],
  outDir: string,
): Promise<void> {
  const files = await cssFiles(source);
  const minified = await Promise.all(
    files.map(async (name) => ({
      name,
      css: await minify(
        minifier,
        await readFile(join(source, name), "utf8"),
        target,
      ),
    })),
  );
  await writeCss(outDir, minified);
}

/** A copy of the Next.js example with the fixture route `app/acme/` and the kit's CSS in it. */
async function prepareNextExample(
  dir: string,
  kitCss: string,
  options: NextAppOptions,
): Promise<void> {
  const example = join(checkoutRoot, "examples", "next");
  await prepareNextApp(dir, options);
  await cp(join(example, "app"), join(dir, "app"), { recursive: true });
  await cp(
    join(example, "wyw-in-js.config.js"),
    join(dir, "wyw-in-js.config.js"),
  );
  await cp(join(example, "tsconfig.json"), join(dir, "tsconfig.json"));
  await cp(join(fixturesRoot, "next-example-route"), join(dir, "app", "acme"), {
    recursive: true,
  });
  await writeFile(join(dir, "app", "acme", "kit.css"), kitCss);
}

/** Builds every case and writes the manifest. */
export async function buildMatrix(): Promise<MatrixManifest> {
  const library = await prepareFixtureLibrary("acme");
  const targets: Record<TargetName, readonly string[]> = {
    "vite-default": await viteDefaultCssTarget(),
    nesting: nestingTarget,
  };
  const cases: MatrixCase[] = [];
  const caseDir = (name: string) =>
    join(pipelineRoot, "cases", name.replaceAll(" / ", "--"));

  for (const kind of buildKinds) {
    for (const [targetName, target] of Object.entries(targets) as [
      TargetName,
      readonly string[],
    ][]) {
      const unminified = join(
        pipelineRoot,
        "builds",
        `${kind}--unminified--${targetName}`,
      );
      await build(
        buildConfig(library, kind, unminified, {
          build: { cssMinify: false, cssTarget: [...target] },
        }),
      );
      for (const minifier of minifiers) {
        const name = `${kind} / ${minifier} / ${targetName}`;
        const dir = caseDir(name);
        if (minifier === "lightningcss-vite" || minifier === "esbuild") {
          const cssMinify = minifier === "esbuild" ? "esbuild" : "lightningcss";
          await build(
            buildConfig(library, kind, dir, {
              build: { cssMinify, cssTarget: [...target] },
            }),
          );
        } else {
          await minifyDir(minifier, unminified, target, dir);
        }
        cases.push({ name, build: kind, minifier, target: targetName, dir });
      }
    }
  }

  // The library as the harness applications consume it: preserveModules, Vite's defaults.
  const libraryModules = join(library, "dist");
  await build(buildConfig(library, "library-modules", libraryModules));

  // The kit's CSS for the Next.js example: one file, at a target that keeps `:dir()`.
  const kitDir = join(pipelineRoot, "builds", "kit-for-next");
  await build(
    buildConfig(library, "library-one-file", kitDir, {
      build: { cssTarget: directionTarget },
    }),
  );
  const kitCss = (await readCssFiles(kitDir)).join("\n");

  const variants: Record<NextExampleVariant, NextAppOptions> = {
    "next-default-targets": { browserslist: nextDefaultBrowserslist() },
    "browserslist-120": { browserslist: nextExampleBrowserslist120 },
    "dir-selector-excluded": {
      browserslist: nextDefaultBrowserslist(),
      experimental: { lightningCssFeatures: { exclude: ["dir-selector"] } },
    },
  };
  const nextExample = {} as Record<NextExampleVariant, string>;
  for (const [variant, options] of Object.entries(variants) as [
    NextExampleVariant,
    NextAppOptions,
  ][]) {
    const dir = join(pipelineRoot, `next-example--${variant}`);
    await prepareNextExample(dir, kitCss, options);
    await nextBuild(dir);
    nextExample[variant] = dir;
  }

  const nextStatic = join(
    nextExample["next-default-targets"],
    ".next",
    "static",
  );
  for (const [targetName, target] of Object.entries(targets) as [
    TargetName,
    readonly string[],
  ][]) {
    for (const minifier of minifiers) {
      const name = `next-example / ${minifier} / ${targetName}`;
      const dir = caseDir(name);
      await minifyDir(minifier, nextStatic, target, dir);
      cases.push({
        name,
        build: "next-example",
        minifier,
        target: targetName,
        dir,
      });
    }
  }

  const manifest: MatrixManifest = {
    cases,
    nextExample,
    libraryModules,
    targets,
  };
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

/** The manifest that the global setup wrote. */
export function readManifest(): MatrixManifest {
  if (!existsSync(manifestPath)) {
    throw new Error(
      `No pipeline matrix at ${manifestPath}: run the suite with vitest.pipeline.config.ts`,
    );
  }
  return JSON.parse(readFileSync(manifestPath, "utf8")) as MatrixManifest;
}

/** Every case of the matrix. */
export function matrixCases(): readonly MatrixCase[] {
  return readManifest().cases;
}

/** The text of every CSS file of a case, in path order. */
export async function readCase(matrixCase: MatrixCase): Promise<string[]> {
  return readCssFiles(matrixCase.dir);
}
