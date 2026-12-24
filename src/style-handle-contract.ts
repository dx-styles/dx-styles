export const DX_STYLES_DESCRIPTOR_KEY = "__dxStyles";
export const STYLE_HANDLE_DESCRIPTOR_KIND = "styleHandle";

// The shape of an atom class name of the atomic output model,
// `dx-<property code><condition code>_<value code>`. It is a contract shared by
// every package built with dx-styles: it changes only in a major release.
export const ATOM_CLASS_NAME_PATTERN =
  /^dx-((?:[0-9a-y][0-9a-z]|z[0-9a-z]{7})(?:[0-9a-z]{7})?)_[0-9a-z]{8}$/u;

// An atom class name that matches the pattern holds its key between the
// `dx-` prefix and the `_<value code>` suffix, whose lengths are fixed.
const ATOM_KEY_START = "dx-".length;
const ATOM_KEY_END_FROM_TAIL = "_".length + 8;

/**
 * The class names of one string, split into tokens, with the atom key of each
 * token (`null` for a token that is not an atom).
 */
export interface ParsedClassNames {
  readonly atomKeys: readonly (null | string)[];
  readonly tokens: readonly string[];
}

const EMPTY_PARSED_CLASS_NAMES: ParsedClassNames = { atomKeys: [], tokens: [] };

/**
 * Splits a class name string into tokens and reads the atom key of each token
 * once. A value that is not a string has no tokens.
 */
export function parseClassNames(
  value: false | null | string | undefined,
): ParsedClassNames {
  if (typeof value !== "string") {
    return EMPTY_PARSED_CLASS_NAMES;
  }

  const tokens: string[] = [];
  const atomKeys: (null | string)[] = [];

  for (const token of value.split(/\s+/u)) {
    if (token.length === 0) {
      continue;
    }

    tokens.push(token);
    atomKeys.push(
      ATOM_CLASS_NAME_PATTERN.test(token)
        ? token.slice(ATOM_KEY_START, token.length - ATOM_KEY_END_FROM_TAIL)
        : null,
    );
  }

  return { atomKeys, tokens };
}

/**
 * Joins parsed class names: the last atom of a key wins, other classes keep
 * their first place and drop their repeats.
 */
export function composeParsedClassNames(
  list: readonly ParsedClassNames[],
): string {
  const lastAtomIndexByKey = new Map<string, number>();
  let index = 0;

  for (const { atomKeys } of list) {
    for (const key of atomKeys) {
      if (key !== null) {
        lastAtomIndexByKey.set(key, index);
      }

      index += 1;
    }
  }

  const seen = new Set<string>();
  let result = "";
  index = 0;

  for (const { atomKeys, tokens } of list) {
    for (let position = 0; position < tokens.length; position += 1) {
      const key = atomKeys[position];
      const token = tokens[position];
      let keep: boolean;

      if (key !== null) {
        keep = lastAtomIndexByKey.get(key) === index;
      } else {
        keep = !seen.has(token);
        seen.add(token);
      }

      if (keep) {
        result = result.length === 0 ? token : `${result} ${token}`;
      }

      index += 1;
    }
  }

  return result;
}

/**
 * Joins class names: the last atom of a key wins, other classes keep their
 * first place and drop their repeats. `cx` at runtime and the build share it.
 */
export function composeAtomicClassNames(
  ...classNames: readonly (false | null | string | undefined)[]
): string {
  return composeParsedClassNames(classNames.map(parseClassNames));
}

/**
 * The keys that both `recipe()` and `slotRecipe()` read from a config, in the order in
 * which an error lists them. Before them stand `part`, or `parts` and `slots`.
 */
export const RECIPE_KEYS: readonly string[] = [
  "base",
  "variants",
  "compoundVariants",
  "defaultVariants",
  "variantAttributes",
];

/**
 * The fields of a config, which may be a whole module: `import * as config from "./styles"`.
 * Leaves out the keys that tools add to one, which its author can neither see nor remove:
 * `__wywPreval` of WyW, and `__esModule`, which the loose mode of Babel makes enumerable.
 */
export function readConfig(config: object): Record<string, unknown> {
  const fields: Record<string, unknown> = { ...config };
  delete fields.__wywPreval;
  delete fields.__esModule;
  return fields;
}
