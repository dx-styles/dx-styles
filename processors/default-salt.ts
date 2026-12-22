import { BaseProcessor } from "@wyw-in-js/processor-utils";
import { slugify } from "@wyw-in-js/shared";
import { relative } from "node:path";

import { walkFromFile } from "./package-walk.js";

/**
 * The default salt of hashed names. When WyW's `classNameSlug` is unset, the
 * `name` of the style module's package and the module's path within that
 * package go into the hash of every name that WyW's slug makes, in place of
 * WyW's path relative to its root. The package is found by points 1 to 3 of
 * the walk rule (`package-walk.ts`). A module with no package keeps WyW's
 * name; a set `classNameSlug` decides alone.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The hash input of the default salt for a module, without the call index:
 * `<name>:<path within the package>`, the path with `/` separators and, when
 * WyW's file name carries a query or a hash, with it, so that two virtual
 * modules of one file never share it. Null when the module belongs to no
 * package.
 */
export function saltInputOf(filename: unknown): null | string {
  const stop = walkFromFile(filename);

  if (stop.kind !== "package" || typeof filename !== "string") {
    return null;
  }

  const query = /[?#].*$/su.exec(filename)?.[0] ?? "";
  const path = relative(stop.pkg.dir, filename.slice(0, filename.length - query.length))
    .split("\\")
    .join("/");

  return `${stop.pkg.name}:${path}${query}`;
}

interface SlugVars {
  readonly index: number;
}

/**
 * The processor options with the default salt: unchanged when
 * `classNameSlug` is set or the module has no package; otherwise with a
 * `classNameSlug` that keeps WyW's form (`<title>_<letter><hash>` with
 * `displayName`, `<letter><hash>` without) and hashes
 * `<name>:<path within the package>:<call index>`.
 */
export function withDefaultSalt<TOptions>(options: TOptions, context: unknown): TOptions {
  if (!isRecord(options) || options.classNameSlug !== undefined) {
    return options;
  }

  const input = saltInputOf(isRecord(context) ? context.filename : undefined);

  if (input === null) {
    return options;
  }

  const displayName = options.displayName === true;
  return {
    ...options,
    classNameSlug: (_hash: string, title: string, vars: SlugVars) => {
      const slug = `${title.charAt(0).toLowerCase()}${slugify(`${input}:${vars.index}`)}`;
      return displayName ? `${title}_${slug}` : slug;
    },
  };
}

/**
 * The base class of every dx-styles processor: it hands WyW's base class the
 * options with the default salt.
 */
export abstract class DxStylesBaseProcessor extends BaseProcessor {
  constructor(...args: ConstructorParameters<typeof BaseProcessor>) {
    const [
      params,
      tagSource,
      astService,
      location,
      replacer,
      displayName,
      isReferenced,
      idx,
      options,
      context,
    ] = args;
    super(
      params,
      tagSource,
      astService,
      location,
      replacer,
      displayName,
      isReferenced,
      idx,
      withDefaultSalt(options, context),
      context,
    );
  }
}
