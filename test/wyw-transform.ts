import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Preprocessor } from "@wyw-in-js/transform";
import { disposeEvalBroker, transform, TransformCacheCollection } from "@wyw-in-js/transform";

export const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

export interface StyleTransformOptions {
  readonly classNameSlug?: ((hash: string, title: string) => string) | string;
  readonly displayName?: boolean;
  /** The processor options under `processors.dxStyles`. */
  readonly dxStyles?: Readonly<Record<string, unknown>>;
  /** Plugin options next to `processors`, as a WyW config gives them. */
  readonly pluginOptions?: Readonly<Record<string, unknown>>;
  /** WyW's own preprocessor setting, which it passes beside the plugin options. */
  readonly preprocessor?: "none" | "stylis" | Preprocessor;
  readonly root?: string;
  /** Leaves `classNameSlug` unset, so that the default salt applies. */
  readonly salted?: boolean;
}

export interface StyleTransformResult {
  readonly code: string;
  readonly cssSourceMapText?: string;
  readonly cssText: string;
  /** Set with the plugin option `outputMetadata`. */
  readonly metadata?: Awaited<ReturnType<typeof transform>>["metadata"];
}

function resolveImport(specifier: string, importer: string): Promise<null | string> {
  try {
    return Promise.resolve(createRequire(importer).resolve(specifier));
  } catch {
    return Promise.resolve(null);
  }
}

/**
 * Runs WyW's transform over one module as a build does: the dx-styles options
 * under `processors.dxStyles`, WyW's `preprocessor` beside the plugin options.
 * Unless `salted` or a `classNameSlug` is given, it passes the explicit slug
 * that reproduces WyW's unsalted names.
 */
export async function transformStyles(
  source: string,
  filename: string,
  options: StyleTransformOptions = {},
): Promise<StyleTransformResult> {
  const cache = new TransformCacheCollection();
  const displayName = options.displayName ?? true;
  const classNameSlug =
    options.classNameSlug ??
    (options.salted === true ? undefined : displayName ? "[title]_[hash]" : "[hash]");

  try {
    const result = await transform(
      {
        cache,
        options: {
          filename,
          root: options.root ?? projectRoot,
          ...(options.preprocessor === undefined ? {} : { preprocessor: options.preprocessor }),
          pluginOptions: {
            ...options.pluginOptions,
            configFile: false,
            displayName,
            ...(classNameSlug === undefined ? {} : { classNameSlug }),
            features: { happyDOM: false },
            importOverrides: { "./preeval-runtime.js": { unknown: "allow" } },
            processors: options.dxStyles === undefined ? {} : { dxStyles: options.dxStyles },
          },
        },
      },
      source,
      resolveImport,
    );

    return {
      code: result.code,
      cssSourceMapText: result.cssSourceMapText,
      cssText: result.cssText ?? "",
      metadata: result.metadata,
    };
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
