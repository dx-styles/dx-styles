import {
  assertDeclaration,
  assertHasUnit,
  assertNotReference,
  describePath,
  describeValue,
  flattenContractAssignments,
  hashString,
  isComplete,
  isNameCharacter,
  isPlainObject,
  NAME_ADVICE,
  parseVarRef,
  readsProperty,
  stableStringify,
} from "./contract-core.js";
import { ATOM_CLASS_NAME_PATTERN } from "./style-handle-contract.js";

/**
 * The module of theme calls: their options, the values of a contract and the
 * extra declarations, with every check that needs neither the build's options
 * nor a second call.
 *
 * The build of the processors (`tsconfig.wyw.json`) and the build of `dist/`
 * both compile this one file, so the WyW processors, the preeval runtime and the
 * runtime entries read one theme and throw one message for a wrong call.
 */

/** The declarations of a theme besides its values: declarations first, then at-rule blocks of the same. */
export interface ThemeDeclarations {
  readonly [key: string]: number | string | ThemeDeclarations;
}

/** The options of a theme call, checked. */
export interface ThemeRules {
  readonly call: ThemeCall;
  readonly extra: ThemeDeclarations;
  /** Whether a leaf without a default may have no value. */
  readonly isPartial: boolean;
  readonly name?: string;
  readonly sublayer?: string;
}

/** A theme as the build writes it. */
export interface ThemeDefinition {
  readonly assignments: Readonly<Record<`--${string}`, number | string>>;
  readonly extra: ThemeDeclarations;
}

/** The calls that write a theme. */
export type ThemeCall = "createGlobalTheme" | "createTheme";

/** The roles that dx-styles fixes, in ascending priority. */
export const ROLE_SUBLAYERS: readonly string[] = ["tokens", "themes", "components"];

const OPTION_KEYS: Readonly<Record<ThemeCall, readonly string[]>> = {
  createGlobalTheme: ["sublayer", "extra"],
  createTheme: ["name", "sublayer", "partial", "extra"],
};
// WyW hands out the arguments of all calls of a file from one list, so a call
// inside the contract or the values gives its argument to the theme, in place of
// the options.
const NESTED_CALL_ADVICE =
  'If the contract or the values hold a call of dx-styles such as keyframes({ … }), bind it to a constant first: a build reads the argument of that call as the options.';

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

/**
 * Checks a class name that a library writes itself: one token that a selector holds
 * after the `.` as it is. `subject` starts the message and says which name it is.
 */
export function assertClassName(subject: string, name: unknown): asserts name is string {
  if (
    typeof name !== "string" ||
    !Array.from(name).every(isNameCharacter) ||
    /^(?:-?\d|--|-?$)/u.test(name)
  ) {
    throw new Error(
      `${subject}, which is not one class name without escapes. Use ${NAME_ADVICE}, and start with no digit, no "-" before a digit, and no "--".`,
    );
  }

  if (ATOM_CLASS_NAME_PATTERN.test(name)) {
    throw new Error(
      `${subject}, which has the form of an atomic class, so cx() would drop it or another class. Write another name.`,
    );
  }
}

function assertFinite(subject: string, value: number | string): void {
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new Error(`${subject} to ${value}, which is not a finite number.`);
  }
}

const COMPLETE_ADVICE =
  'Close every bracket and string. Put an address with a quote or a bracket in quotes. Outside strings and url(), end an escape such as \\e900 with a space, and write no comment, "//", "/ *", "* /", "{", "}" or "@"';
// The condition that holds an `@`. Beside other tests stylis may read the `@` as the start of a rule.
const AT_RULE_CONDITION = /^(?:not )?at-rule\(@[\w-]+\)$/u;

/**
 * What a condition or a value of `extra`, or a value of a leaf, may not hold outside
 * literals, so that it leaves the CSS after it in place in stylis too. stylis reads `//` as
 * a comment to the end of the line, drops the space of `/ *`, so that a comment opens, and
 * takes `{` for the start of a rule. It takes the character after an escape such as `\e900`
 * into the escape, even a `;`. In a CSS property or a condition it skips from `@-` to the
 * next `-`, and reads `\(` after an `@` as a bracket. No comment is taken either: in
 * brackets, stylis reads a quote in it as the start of a string. Whether browsers know the
 * value is not checked.
 */
const MISREAD = /[{}@\\]|\/\/|\/\s*\*|\*\s*\//u;

/** Checks that a string is complete, but for a last `!important`. `sets` names what holds it. */
function assertComplete(sets: string, value: number | string): void {
  if (typeof value === "string" && !isComplete(value.replace(/!\s*important\s*$/iu, ""), MISREAD)) {
    throw new Error(
      `${sets} to ${describeValue(value)}, which is not one complete value in every build. ${COMPLETE_ADVICE}, no ";" outside brackets, and no "!" but that of a last "!important".`,
    );
  }
}

/**
 * Checks that the selector of a global theme leaves the CSS around it in place, in
 * browsers and in stylis: it ends where the text ends, and stylis and WyW read no
 * character of it as anything else. No comment is taken, since in `[]` stylis reads a
 * quote in it as the start of a string, nor `--` at the start, which stylis takes for a
 * custom property, nor `:global(`, which WyW before 2.9 reads in a string too. Whether browsers
 * know the selector is not checked: they drop the rule of one they do not know, and no other.
 */
export function assertSelector(selector: unknown): asserts selector is string {
  const subject = `dx-styles createGlobalTheme() got the selector ${describeValue(selector)}`;

  if (typeof selector === "string" && selector.includes("[object Object]")) {
    throw new Error(
      `${subject}, which holds an object. Write the class name itself, such as ".acme-dark": the name of a theme is its option "name".`,
    );
  }

  // stylis drops the white space at the end, also behind a last `\`.
  if (
    typeof selector === "string" &&
    !selector.includes(":global(") &&
    isComplete(selector.trim()) &&
    isComplete(selector, /[@{};&/\\]|^\s*--|(?:^|,)\s*(?:,|$)/u)
  ) {
    return;
  }

  throw new Error(
    `${subject}, which is not one complete list of selectors. Write a string such as ":root, .acme-light", close every bracket and string, and leave no item of the list empty. Write no ":global(". Outside strings, end an escape such as \\e900 with a space, start with no "--", and write no comment, "@", "{", "}", ";", "!", "&" or "/".`,
  );
}

/** `-webkit-line-clamp` as style objects name it: `WebkitLineClamp`. */
function toCamelCase(property: string): string {
  return property
    .toLowerCase()
    .replace(/^-ms-/u, "ms-")
    .replace(/-([a-z])/gu, (_, letter: string) => letter.toUpperCase());
}

/** Checks a key of `extra`, and returns whether it is that of a block. `place` names the block that holds it. */
function isBlockKey(caller: string, key: string, place: string): boolean {
  const subject = `${caller} extra has ${JSON.stringify(key)}${place}`;
  const condition = /^@(?:media|supports|container) (?<text>[^]*)$/u.exec(key)?.groups?.text;

  if (condition !== undefined) {
    const isWhole =
      AT_RULE_CONDITION.test(condition) ||
      (condition.trim() !== "" && isComplete(condition, MISREAD) && isComplete(condition, /;/u));

    if (!isWhole) {
      throw new Error(
        `${subject}, whose condition is empty or not complete in every build. Write one such as "@media (min-width: 40em)". ${COMPLETE_ADVICE}, and no ";". A condition holds an "@" only as "at-rule(@name)" or "not at-rule(@name)".`,
      );
    }

    return true;
  }

  if (key.startsWith("--")) {
    if (key === "--" || !Array.from(key).every(isNameCharacter)) {
      throw new Error(
        `${subject}, which is not the name of a custom property. Write at least one character after "--", and use only ${NAME_ADVICE}.`,
      );
    }

    return false;
  }

  if (/^[a-z]+$/iu.test(key)) {
    return false;
  }

  if (/^-?[a-z]+(?:-[a-z]+)*$/iu.test(key)) {
    // The build finds the unit of a number by the name in camel case.
    throw new Error(`${subject}. Write the property in camel case: "${toCamelCase(key)}".`);
  }

  const advice = /^@(?:media|supports|container)(?![\w-])/iu.test(key)
    ? " Write the name of a block in lower case, and a space after it."
    : "";
  throw new Error(
    `${subject}. It takes custom properties, CSS properties and @media, @supports and @container blocks.${advice}`,
  );
}

/**
 * Reads `extra` or a block of it. A block comes after every declaration, since a
 * theme gives the value of a condition over the value without it, whatever the
 * order of the keys. A value that writes nothing is left out, as is a block of
 * such values.
 */
function readDeclarations(
  caller: string,
  source: Readonly<Record<string, unknown>>,
  path: readonly string[] = [],
): ThemeDeclarations {
  const place = path.length === 0 ? "" : ` at ${JSON.stringify(path.join(" "))}`;
  const subject = `${caller} extra${place}`;
  const declarations: Record<string, number | string> = {};
  const blocks: Record<string, ThemeDeclarations> = {};

  for (const [key, value] of Object.entries(source)) {
    if (value === undefined || value === null || value === false) {
      continue;
    }

    const sets = `${subject} sets ${JSON.stringify(key)}`;
    assertNotReference(subject, key);

    if (isBlockKey(caller, key, place)) {
      if (!isPlainObject(value)) {
        throw new Error(
          `${sets} to ${describeValue(value)}, which is not an object of declarations.`,
        );
      }

      const block = readDeclarations(caller, value, [...path, key]);

      if (Object.keys(block).length > 0) {
        blocks[key] = block;
      }

      continue;
    }

    if (typeof value !== "number" && typeof value !== "string") {
      throw new Error(`${sets} to ${describeValue(value)}, which is not a string or a number.`);
    }

    assertFinite(sets, value);
    assertDeclaration(subject, key, value);
    assertComplete(sets, value);

    if (value !== "") {
      declarations[key] = value;
    }
  }

  return { ...declarations, ...blocks };
}

/**
 * Reads the options of a theme call. The sublayer is only checked to be a
 * string: `checkSublayerRange` checks the rest where the caller knows whether
 * the build declares sublayers.
 */
export function readThemeOptions(call: ThemeCall, options: unknown): ThemeRules {
  const caller = `dx-styles ${call}()`;
  const record = options === undefined ? {} : options;

  if (!isPlainObject(record)) {
    throw new Error(
      `${caller} options are ${describeValue(record)}. Write an object, such as { extra: { colorScheme: "dark" } }. ${NESTED_CALL_ADVICE}`,
    );
  }

  const unknownKey = Object.keys(record).find((key) => !OPTION_KEYS[call].includes(key));

  if (unknownKey !== undefined) {
    throw new Error(
      `${caller} has an unknown option ${JSON.stringify(unknownKey)}. Known options: ${OPTION_KEYS[call].join(", ")}. Remove or correct the key. ${NESTED_CALL_ADVICE}`,
    );
  }

  const { extra = {}, name, partial, sublayer } = record;
  const describeOption = (key: string) =>
    `${caller} option "${key}" is ${describeValue(record[key])}.`;

  if (name !== undefined) {
    assertClassName(`${caller} option "name" is ${describeValue(name)}`, name);
  }

  if (sublayer !== undefined && typeof sublayer !== "string") {
    throw new Error(
      `${describeOption("sublayer")} Write the name of a sublayer, such as "themes".`,
    );
  }

  if (partial !== undefined && partial !== true) {
    throw new Error(`${describeOption("partial")} Write true, or leave the option out.`);
  }

  if (!isPlainObject(extra)) {
    throw new Error(`${describeOption("extra")} Write an object of declarations.`);
  }

  return {
    call,
    extra: readDeclarations(caller, extra),
    isPartial: partial === true || call === "createGlobalTheme",
    name,
    sublayer,
  };
}

/** Reads the values of a theme against its contract. */
export function buildTheme(
  contract: unknown,
  values: unknown,
  { call, extra, isPartial }: ThemeRules,
): ThemeDefinition {
  const caller = `dx-styles ${call}()`;

  if (!isPlainObject(contract)) {
    throw new Error("dx-styles theme contract must be an object.");
  }

  if (!isPlainObject(values)) {
    throw new Error("dx-styles theme values must be an object.");
  }

  const hasDefault = (contractValue: unknown) =>
    typeof contractValue === "string" && parseVarRef(contractValue)?.fallback !== undefined;

  const assignments = flattenContractAssignments(contract, values, {
    call: `${call}()`,
    checkMissing(contractValue, path) {
      if (!isPartial && !hasDefault(contractValue)) {
        throw new Error(
          `${caller}: Missing value for ${describePath(path)}. Give it a value, or pass { partial: true }.`,
        );
      }
    },
    checkValue(subject, value, name, contractValue) {
      assertFinite(subject, value);
      assertHasUnit(subject, value);
      assertComplete(subject, value);

      if (readsProperty(String(value), name)) {
        const cure = hasDefault(contractValue)
          ? `, or "initial" to go back to the default of the leaf. If the theme does not change the leaf, leave it out.`
          : `. If the theme does not change the leaf, leave it out${isPartial ? "" : ", with { partial: true }"}.`;

        throw new Error(
          `${subject} to ${describeValue(value)}, which reads ${name}, the property of the leaf itself. In CSS that is a cycle, and the property gets no value. Write the value itself in place of the reference${cure}`,
        );
      }
    },
    invalidValue: (path) =>
      `${caller}: Invalid value for ${describePath(path)}. A leaf takes a string or 0, and a group takes an object of values.`,
    readReference: parseVarRef,
  });

  if (
    isPartial &&
    Object.keys(extra).length === 0 &&
    Object.values(assignments).every((value) => value === "")
  ) {
    throw new Error(`${caller} declares nothing. Give it a value or an extra, or remove the call.`);
  }

  return { assignments, extra };
}

/**
 * The class of a theme without the build plugin: its name, or a hash of what it
 * writes. A theme of values alone keeps the class of 1.x.
 */
export function buildThemeClassName(
  { assignments, extra }: ThemeDefinition,
  { name, sublayer = "themes" }: ThemeRules,
): string {
  const isValuesAlone = Object.keys(extra).length === 0 && sublayer === "themes";
  const written = isValuesAlone ? assignments : { assignments, extra, sublayer };

  return name ?? `dxt_${hashString(stableStringify(written))}`;
}
