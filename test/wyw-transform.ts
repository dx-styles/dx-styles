import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { disposeEvalBroker, transform, TransformCacheCollection } from "@wyw-in-js/transform";

export const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

export interface StyleTransformResult {
  readonly code: string;
  readonly cssText: string;
}

function resolveImport(specifier: string, importer: string): Promise<null | string> {
  try {
    return Promise.resolve(createRequire(importer).resolve(specifier));
  } catch {
    return Promise.resolve(null);
  }
}

/**
 * Runs WyW's transform over one module as a build does. `preprocessor: "none"`
 * leaves the declarations in `cssText` as the processors wrote them.
 *
 * It loads the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */
export async function transformStyles(
  source: string,
  filename: string,
  preprocessor: "none" | "stylis" = "stylis",
): Promise<StyleTransformResult> {
  const cache = new TransformCacheCollection();

  try {
    const result = await transform(
      {
        cache,
        options: {
          filename,
          root: projectRoot,
          preprocessor,
          pluginOptions: {
            configFile: false,
            displayName: true,
            features: { happyDOM: false },
            importOverrides: { "./preeval-runtime.js": { unknown: "allow" } },
            processors: { dxStyles: {} },
          },
        },
      },
      source,
      resolveImport,
    );

    return { code: result.code, cssText: result.cssText ?? "" };
  } finally {
    disposeEvalBroker(cache);
  }
}

/** The message of the error that `run` rejects with; fails when it resolves. */
export async function errorOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }

  throw new Error("Expected the build to fail.");
}
