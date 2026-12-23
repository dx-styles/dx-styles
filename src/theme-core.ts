import {
  assertHasUnit,
  describePath,
  flattenContractAssignments,
  hashString,
  isPlainObject,
  parseVarRef,
  stableStringify,
} from "./contract-core.js";

/**
 * The module of theme calls: the values of a contract, and the sublayers that
 * the calls may name.
 *
 * The build of the processors (`tsconfig.wyw.json`) and the build of `dist/`
 * both compile this one file, so the WyW processors, the preeval runtime and the
 * runtime entries check a theme call alike.
 */

/** A theme as the build writes it. */
export interface ThemeDefinition {
  readonly assignments: Readonly<Record<`--${string}`, number | string>>;
}

/** The calls that write a theme. */
export type ThemeCall = "createGlobalTheme" | "createTheme";

/** The roles that dx-styles fixes, in ascending priority. */
export const ROLE_SUBLAYERS: readonly string[] = ["tokens", "themes", "components"];

const CALL = "dx-styles createTheme()";

// A CSS identifier, without escapes.
const IDENTIFIER_PATTERN = /^(?:--|-?[A-Za-z_\u0080-\u{10FFFF}])[\w\u0080-\u{10FFFF}-]*$/u;
// A CSS-wide keyword in a layer name makes the whole @layer rule invalid, and
// the browser would drop every style inside it.
const CSS_WIDE_KEYWORDS: readonly string[] = [
  "inherit",
  "initial",
  "revert",
  "revert-layer",
  "revert-rule",
  "unset",
];

/** A sublayer name: one CSS identifier without dots, not a CSS-wide keyword. */
export function isSublayerName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    IDENTIFIER_PATTERN.test(value) &&
    !CSS_WIDE_KEYWORDS.includes(value.toLowerCase())
  );
}

/**
 * The range rule of the theme calls: `createGlobalTheme()` may name any
 * declared sublayer before `components`; `createTheme()` may name `themes` or
 * a declared sublayer between `themes` and `components`. Throws an error that
 * names the range otherwise.
 *
 * `sublayers` is the list that the build declares. Without the plugin nobody
 * knows it, so there every sublayer name that is not a role passes.
 */
export function checkSublayerRange(
  call: ThemeCall,
  sublayer: string,
  sublayers?: readonly string[],
): void {
  const isGlobal = call === "createGlobalTheme";
  const declared = sublayers ?? ROLE_SUBLAYERS;
  const range = declared.slice(
    isGlobal ? 0 : declared.indexOf("themes"),
    declared.indexOf("components"),
  );
  const mayBeDeclared =
    sublayers === undefined && !ROLE_SUBLAYERS.includes(sublayer) && isSublayerName(sublayer);

  if (range.includes(sublayer) || mayBeDeclared) {
    return;
  }

  const description = isGlobal
    ? `a sublayer declared before "components"`
    : `"themes", or a sublayer declared between "themes" and "components"`;
  const list = sublayers === undefined ? "" : ` (here: ${range.join(", ")})`;

  throw new Error(
    `dx-styles: ${call}() names the sublayer ${JSON.stringify(sublayer)}, outside its range: ${description}${list}.`,
  );
}

/** Reads the values of a theme against its contract. */
export function buildTheme(contract: unknown, values: unknown): ThemeDefinition {
  if (!isPlainObject(contract)) {
    throw new Error("dx-styles theme contract must be an object.");
  }

  if (!isPlainObject(values)) {
    throw new Error("dx-styles theme values must be an object.");
  }

  const assignments = flattenContractAssignments(contract, values, {
    call: "createTheme()",
    checkMissing(contractValue, path) {
      const hasDefault =
        typeof contractValue === "string" && parseVarRef(contractValue)?.fallback !== undefined;

      if (!hasDefault) {
        throw new Error(`${CALL}: Missing value for ${describePath(path)}.`);
      }
    },
    checkValue: assertHasUnit,
    invalidValue: (path) =>
      `${CALL}: Invalid value for ${describePath(path)}. A leaf takes a string or 0, and a group takes an object of values.`,
    readReference: parseVarRef,
  });

  return { assignments };
}

/** The class of a theme without the build plugin: a hash of what it writes. */
export function buildThemeClassName({ assignments }: ThemeDefinition): string {
  return `dxt_${hashString(stableStringify(assignments))}`;
}
