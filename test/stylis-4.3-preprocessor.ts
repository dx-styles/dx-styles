import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import type { Preprocessor } from "@wyw-in-js/transform";

import { projectRoot } from "./wyw-transform.ts";

const STYLIS_IMPORT = 'from "stylis";';
const RELATIVE_IMPORT = /from "(\.{1,2}\/[^"]+)";/gu;

interface StylisPreprocessorModule {
  readonly createStylisPreprocessor: (options: {
    readonly filename: string;
    readonly keepComments?: boolean;
    readonly outputFilename?: string;
    readonly prefixer?: boolean;
  }) => Preprocessor;
}

/** The aliased dev dependencies that hold another stylis than WyW's own. */
export type StylisCopy = "stylis-4.3" | "stylis-4.3.0" | "stylis-4.3.2";

const loaded = new Map<StylisCopy, Promise<StylisPreprocessorModule>>();

async function loadCopy(copy: StylisCopy): Promise<StylisPreprocessorModule> {
  // WyW's own stylis preprocessor, its middleware included, with its one
  // import of stylis pointed at the copy; the rest of the file is WyW's code
  // as installed, and the files that it imports beside it are WyW's own.
  const transformEntry = createRequire(join(projectRoot, "package.json")).resolve("@wyw-in-js/transform");
  const source = join(dirname(transformEntry), "transform/generators/createStylisPreprocessor.js");
  const text = await readFile(source, "utf8");
  // The ES module entry of the copy, from its package.json.
  const manifestPath = createRequire(join(projectRoot, "package.json")).resolve(`${copy}/package.json`);
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as { readonly module: string };
  const entry = pathToFileURL(join(dirname(manifestPath), manifest.module)).href;
  const pointed = text.replace(STYLIS_IMPORT, `from ${JSON.stringify(entry)};`);

  if (pointed === text) {
    throw new Error(`${source} has no line importing ${STYLIS_IMPORT}; the route on another stylis cannot be built.`);
  }

  const patched = pointed.replaceAll(
    RELATIVE_IMPORT,
    (_, path: string) => `from ${JSON.stringify(pathToFileURL(join(dirname(source), path)).href)};`,
  );

  const target = join(projectRoot, ".tmp", copy, "createStylisPreprocessor.mjs");
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, patched);

  return (await import(pathToFileURL(target).href)) as StylisPreprocessorModule;
}

/**
 * WyW's stylis preprocessor running on another copy of stylis, for WyW's
 * `preprocessor` option: what a build that resolves that version gets.
 */
export async function createStylisPreprocessorOn(
  copy: StylisCopy,
  filename: string,
): Promise<Preprocessor> {
  const module = loaded.get(copy) ?? loadCopy(copy);
  loaded.set(copy, module);
  const { createStylisPreprocessor } = await module;

  return createStylisPreprocessor({ filename });
}

/** The same on stylis 4.3.6, the last 4.3 release. */
export const createStylis43Preprocessor = (filename: string): Promise<Preprocessor> =>
  createStylisPreprocessorOn("stylis-4.3", filename);

/** The stylis version that a copy resolves to, for the test names and reports. */
export async function stylisVersion(name: "stylis" | StylisCopy): Promise<string> {
  const manifest = createRequire(join(projectRoot, "package.json")).resolve(`${name}/package.json`);
  return (JSON.parse(await readFile(manifest, "utf8")) as { readonly version: string }).version;
}
