import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import type { Preprocessor } from "@wyw-in-js/transform";

import { projectRoot } from "./wyw-transform.ts";

const STYLIS_IMPORT = 'from "stylis";';

interface StylisPreprocessorModule {
  readonly createStylisPreprocessor: (options: {
    readonly filename: string;
    readonly keepComments?: boolean;
    readonly outputFilename?: string;
    readonly prefixer?: boolean;
  }) => Preprocessor;
}

let loaded: Promise<StylisPreprocessorModule> | undefined;

async function loadCopy(): Promise<StylisPreprocessorModule> {
  // WyW's own stylis preprocessor, its middleware included, with its one
  // import of stylis pointed at the stylis 4.3 copy; the rest of the file is
  // WyW's code as installed.
  const transformEntry = createRequire(join(projectRoot, "package.json")).resolve("@wyw-in-js/transform");
  const source = join(dirname(transformEntry), "transform/generators/createStylisPreprocessor.js");
  const text = await readFile(source, "utf8");
  // The ES module entry of the copy, from its package.json.
  const manifestPath = createRequire(join(projectRoot, "package.json")).resolve("stylis-4.3/package.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as { readonly module: string };
  const stylis43 = pathToFileURL(join(dirname(manifestPath), manifest.module)).href;
  const patched = text.replace(STYLIS_IMPORT, `from ${JSON.stringify(stylis43)};`);

  if (patched === text) {
    throw new Error(`${source} has no line importing ${STYLIS_IMPORT}; the stylis 4.3 route cannot be built.`);
  }

  const target = join(projectRoot, ".tmp/stylis-4.3/createStylisPreprocessor.mjs");
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, patched);

  return (await import(pathToFileURL(target).href)) as StylisPreprocessorModule;
}

/**
 * WyW 2.7's stylis preprocessor running on stylis 4.3.6, for WyW's
 * `preprocessor` option: what a build that resolves stylis 4.3 gets.
 */
export async function createStylis43Preprocessor(filename: string): Promise<Preprocessor> {
  loaded ??= loadCopy();
  const { createStylisPreprocessor } = await loaded;

  return createStylisPreprocessor({ filename });
}

/** The stylis version that a copy resolves to, for the test names and reports. */
export async function stylisVersion(name: "stylis" | "stylis-4.3"): Promise<string> {
  const manifest = createRequire(join(projectRoot, "package.json")).resolve(`${name}/package.json`);
  return (JSON.parse(await readFile(manifest, "utf8")) as { readonly version: string }).version;
}
