/**
 * The naming module of token contracts: building a contract from a shape, the
 * name rules, the hash of names, flattening theme values, and reading and
 * writing `var()` references.
 *
 * The build of the processors (`tsconfig.wyw.json`) and the build of `dist/`
 * both compile this one file, so the WyW processors, the preeval runtime and the
 * runtime entries name every leaf the same way. It imports nothing and has no
 * top-level `await`, so `require()` can load it.
 *
 * The name rules, the hash and its input, and the way a reference is read and
 * written are part of the dx-styles 2.x contract: `test/naming-vectors.json`
 * pins them, and a change to one of them is a major release.
 */

export interface TokenContractObject {
  readonly [key: string]: string | TokenContractObject;
}

/** The texts of the value errors that differ between the build and the runtime. */
export interface ContractValueErrors {
  /** A value whose kind does not fit its key: not an object for a group, not a string or number for a leaf. */
  readonly invalidValue: (key: string) => string;
  /** A string leaf that the leaf reader does not read. */
  readonly invalidLeaf: (key: string) => string;
}

export interface VarReference {
  readonly fallback?: string;
  readonly name: `--${string}`;
}

/** A leaf of a built contract. */
export interface ContractLeafEntry {
  /** The text of `$default`, trimmed. */
  readonly default?: string;
  readonly name: `--${string}`;
  /** The keys of the shape that lead to the leaf. */
  readonly path: readonly string[];
}

/** A contract built from a shape, with what the build reads about its leaves. */
export interface ContractDefinition {
  readonly contract: TokenContractObject;
  readonly leaves: readonly ContractLeafEntry[];
  readonly naming: ContractNaming;
}

/** The custom property that `emptyValue` refers to: no page may declare it. */
export const RESERVED_NAME = "--dx-styles-empty";

const CALL = "dx-styles createTokenContract()";
const NAME_ADVICE =
  'letters, digits, "-", "_" and the non-ASCII characters that a CSS identifier allows';

// The first value of each option is its default.
const CASES = ["as-is", "kebab"] as const;
const NAMINGS = ["readable", "hash"] as const;
const LEAF_KEYS: readonly string[] = ["$name", "$default"];

type ContractCase = (typeof CASES)[number];
type ContractNaming = (typeof NAMINGS)[number];

const HASH_MODULUS = 2147483647;
const HASH_MULTIPLIER = 33;
const HASH_SEED = 5381;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype = Reflect.getPrototypeOf(value);
  return prototype === null || Reflect.getPrototypeOf(prototype) === null;
}

function setRecordEntry<TValue>(record: Record<string, TValue>, key: string, value: TValue): void {
  Object.defineProperty(record, key, {
    configurable: true,
    enumerable: true,
    value,
    writable: true,
  });
}

/** A UTF-16 code unit as it sorts among code points: a surrogate comes after U+E000 to U+FFFF. */
function toSortUnit(unit: number): number {
  if (unit < 0xd800) {
    return unit;
  }

  return unit < 0xe000 ? unit + 0x2000 : unit - 0x800;
}

/** Compares two strings in code-point order, which no locale changes. */
export function compareCodePoints(left: string, right: string): number {
  const length = Math.min(left.length, right.length);

  for (let index = 0; index < length; index += 1) {
    const leftUnit = left.charCodeAt(index);
    const rightUnit = right.charCodeAt(index);

    if (leftUnit !== rightUnit) {
      return toSortUnit(leftUnit) - toSortUnit(rightUnit);
    }
  }

  return left.length - right.length;
}

/** The JSON text of a value, with the keys of its objects in code-point order. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(",")}]`;
  }

  if (isPlainObject(value)) {
    return `{${Object.keys(value)
      .sort(compareCodePoints)
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }

  return JSON.stringify(value);
}

/** djb2 over the UTF-16 code units, modulo 2^31 - 1, in base 36. */
export function hashString(source: string): string {
  const hash = source.split("").reduce((acc, character) => {
    return (acc * HASH_MULTIPLIER + character.charCodeAt(0)) % HASH_MODULUS;
  }, HASH_SEED);

  return hash.toString(36);
}

/** A value in an error message: a string in quotes, any other primitive as text. */
function describeValue(value: unknown): string {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return "an array";
  }

  return typeof value === "object" && value !== null ? "an object" : String(value);
}

function describePath(path: readonly string[]): string {
  return JSON.stringify(path.join("."));
}

/** What to write in place of a number that has no unit. */
function adviseUnit(value: number): string {
  return Number.isFinite(value)
    ? `Write "${value}px" for a length, or "${value}" where the property is read as a number (a font weight, a line height, a z-index, a factor in calc()).`
    : "Write a string, or 0.";
}

/** Names the first character of `text` that a CSS identifier cannot hold; null when there is none. */
function findForeignCharacter(text: string): null | string {
  const foreign = Array.from(text).find((character) => !isNameCharacter(character));

  if (foreign === undefined) {
    return null;
  }

  const codePoint = (foreign.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0");
  return `${JSON.stringify(foreign)} (U+${codePoint})`;
}

/** Digits never split a key (`step10`); a run of capitals splits before its last one (`URLColor`). */
function toKebabCase(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/gu, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/gu, "$1-$2")
    .toLowerCase();
}

/** What `createTokenContract()` reads from its options. */
interface ContractRules {
  readonly case: ContractCase;
  readonly naming: ContractNaming;
  readonly prefix: string;
}

function readChoice<TValue extends string>(
  options: Readonly<Record<string, unknown>>,
  key: string,
  values: readonly TValue[],
): TValue {
  const value = options[key];
  const known = value === undefined ? values[0] : values.find((entry) => entry === value);

  if (known === undefined) {
    throw new Error(
      `${CALL} option "${key}" is ${describeValue(value)}. Known values: ${values.map((entry) => JSON.stringify(entry)).join(", ")}.`,
    );
  }

  return known;
}

function readContractRules(options: unknown): ContractRules {
  const record = isPlainObject(options) ? options : {};
  const prefix = typeof record.prefix === "string" ? record.prefix.trim() : "";

  if (prefix.length === 0) {
    throw new Error(`${CALL} requires a non-empty prefix.`);
  }

  const foreign = findForeignCharacter(prefix);

  if (foreign !== null) {
    throw new Error(
      `${CALL} prefix ${JSON.stringify(prefix)} holds ${foreign}, which a custom property name cannot hold. Use ${NAME_ADVICE}.`,
    );
  }

  return {
    case: readChoice(record, "case", CASES),
    naming: readChoice(record, "naming", NAMINGS),
    prefix,
  };
}

/** Whether a value of a shape is an object leaf: it has keys, and each of them starts with `$`. */
function isLeafObject(value: Readonly<Record<string, unknown>>): boolean {
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((key) => key.startsWith("$"));
}

/** What a leaf of a shape says about itself. */
interface LeafSource {
  readonly default?: string;
  /** The explicit name; null when the leaf takes its name from its keys. */
  readonly name: null | string;
}

function readLeafDefault(value: unknown, path: readonly string[]): string {
  const subject = `${CALL} leaf ${describePath(path)}`;

  if (typeof value === "number" && value !== 0) {
    throw new Error(`${subject} has the number ${value} as $default. ${adviseUnit(value)}`);
  }

  if (typeof value !== "number" && typeof value !== "string") {
    throw new Error(`${subject} has ${describeValue(value)} as $default. Write a string, or 0.`);
  }

  return readFallback(String(value), `${subject} has ${describeValue(value)} as $default`);
}

function readLeafSource(value: unknown, path: readonly string[]): LeafSource {
  if (!isPlainObject(value)) {
    return { name: typeof value === "string" && value.length > 0 ? value : null };
  }

  const unknownKey = Object.keys(value).find((key) => !LEAF_KEYS.includes(key));

  if (unknownKey !== undefined) {
    throw new Error(
      `${CALL} leaf ${describePath(path)} has an unknown key ${JSON.stringify(unknownKey)}. Known keys: ${LEAF_KEYS.join(", ")}. Remove or correct the key.`,
    );
  }

  const { $default: defaultValue, $name: name = "" } = value;

  if (typeof name !== "string") {
    throw new Error(
      `${CALL} leaf ${describePath(path)} has ${describeValue(name)} as $name. Write a string.`,
    );
  }

  return {
    ...(defaultValue === undefined ? {} : { default: readLeafDefault(defaultValue, path) }),
    name: name.length > 0 ? name : null,
  };
}

/** The name of a leaf that names itself: `--x` as written, `x` as `--<prefix>-x`. */
function buildExplicitName(name: string, prefix: string, path: readonly string[]): string {
  const subject = `${CALL} name ${JSON.stringify(name)} of leaf ${describePath(path)}`;

  if (name === "--") {
    throw new Error(
      `${subject} is reserved by CSS. Write at least one more character after "--".`,
    );
  }

  const foreign = findForeignCharacter(name);

  if (foreign !== null) {
    throw new Error(
      `${subject} holds ${foreign}, which a custom property name cannot hold. Use ${NAME_ADVICE}.`,
    );
  }

  return name.startsWith("--") ? name : `--${prefix}-${name}`;
}

/** The name of a leaf from its keys. As in 1.x, a path that starts with `--` is the name without the prefix. */
function buildPathName(rules: ContractRules, path: readonly string[]): string {
  for (const key of path) {
    const foreign = findForeignCharacter(key);

    if (foreign !== null) {
      throw new Error(
        `${CALL} key ${JSON.stringify(key)} of leaf ${describePath(path)} holds ${foreign}, which a custom property name cannot hold. Rename the key, or give the leaf a $name, with ${NAME_ADVICE}.`,
      );
    }
  }

  const name = path.map((key) => (rules.case === "kebab" ? toKebabCase(key) : key)).join("-");

  if (name === "--") {
    throw new Error(
      `${CALL} leaf ${describePath(path)} gets the name "--", which is reserved by CSS. Rename the key, or give the leaf a $name.`,
    );
  }

  return name.startsWith("--") ? name : `--${rules.prefix}-${name}`;
}

/** The name of a leaf from the hash of the prefix and the keys as written, whatever they hold. */
function buildHashedName(prefix: string, path: readonly string[]): string {
  return `--${prefix}-${hashString(stableStringify(["contract-leaf", prefix, ...path]))}`;
}

/** The name of a leaf without an explicit one. */
function buildGeneratedName(rules: ContractRules, path: readonly string[]): string {
  return rules.naming === "hash" ? buildHashedName(rules.prefix, path) : buildPathName(rules, path);
}

/**
 * Builds a token contract from a shape: a (possibly nested) object whose leaves
 * are `var(--name)` or `var(--name, <default>)` strings. The result is a pure
 * function of `(shape, options)`, so the build and the runtime give one
 * contract, and both throw the same errors.
 */
export function buildContract(shape: unknown, options: unknown): ContractDefinition {
  const rules = readContractRules(options);

  if (!isPlainObject(shape)) {
    throw new Error(`${CALL} requires a statically analyzable shape object.`);
  }

  const leaves: ContractLeafEntry[] = [];
  // The leaf that got each generated name. As in 1.x, two leaves may share an
  // explicit name, and so may two paths of readable names in the case of the keys.
  const checksNames = rules.naming === "hash" || rules.case === "kebab";
  const pathByName = new Map<string, readonly string[]>();

  const buildLeaf = (value: unknown, path: readonly string[]): string => {
    const source = readLeafSource(value, path);
    const name =
      source.name === null
        ? buildGeneratedName(rules, path)
        : buildExplicitName(source.name, rules.prefix, path);

    if (name === RESERVED_NAME) {
      throw new Error(
        `${CALL} leaf ${describePath(path)} gets the name ${RESERVED_NAME}, which dx-styles reserves for emptyValue. Rename the leaf, or change the prefix.`,
      );
    }

    if (checksNames && source.name === null) {
      const otherPath = pathByName.get(name);

      if (otherPath !== undefined) {
        throw new Error(
          `${CALL} leaves ${describePath(otherPath)} and ${describePath(path)} both get the name ${name}. Give one of them a $name.`,
        );
      }

      pathByName.set(name, path);
    }

    leaves.push({
      ...(source.default === undefined ? {} : { default: source.default }),
      name: name as `--${string}`,
      path,
    });
    return writeVarRef(name, source.default);
  };

  const buildGroup = (
    group: Readonly<Record<string, unknown>>,
    path: readonly string[],
  ): TokenContractObject => {
    const contract: Record<string, string | TokenContractObject> = {};

    for (const key of Object.keys(group)) {
      if (key.startsWith("$")) {
        throw new Error(
          `${CALL} ${path.length === 0 ? "shape" : `group ${describePath(path)}`} has the key ${JSON.stringify(key)}. Keys that start with "$" belong to a leaf object, which holds no other keys: move the key into a leaf, or rename it.`,
        );
      }

      const value = group[key];
      const nextPath = [...path, key];

      setRecordEntry(
        contract,
        key,
        isPlainObject(value) && !isLeafObject(value)
          ? buildGroup(value, nextPath)
          : buildLeaf(value, nextPath),
      );
    }

    return contract;
  };

  return { contract: buildGroup(shape, []), leaves, naming: rules.naming };
}

/**
 * Reads the custom property name of a contract leaf the way 1.7.1 does when it
 * flattens theme values: `var(--name)`, where the name runs up to the first `)`.
 */
export function readContractLeafName(leaf: string): null | string {
  return /^var\((--[^)]+)\)$/u.exec(leaf)?.[1] ?? null;
}

/**
 * Reads the custom property name of a `createVar()` handle the way 1.7.1's
 * `varName()` does: `var(--name)`, where the name holds no `)` and no `,`.
 */
export function readVarHandleName(handle: string): null | string {
  return /^var\((--[^),]+)\)$/u.exec(handle)?.[1] ?? null;
}

/**
 * Flattens theme values against a contract into custom property assignments.
 * A missing value throws, or is skipped when `allowPartial` is set; so is a leaf
 * that is not a string, or a string leaf that the 1.7.1 leaf reader does not read.
 */
export function flattenContractAssignments(
  contract: unknown,
  values: unknown,
  allowPartial: boolean,
  errors: ContractValueErrors,
): Record<string, number | string> {
  if (!isPlainObject(contract)) {
    if (allowPartial) {
      return {};
    }

    throw new Error("dx-styles theme contract must be an object.");
  }

  if (!isPlainObject(values)) {
    if (allowPartial) {
      return {};
    }

    throw new Error("dx-styles theme values must be an object.");
  }

  const result: Record<string, number | string> = {};

  return Object.keys(contract).reduce((acc, key) => {
    const contractValue = contract[key];
    const nextValue = values[key];

    if (nextValue === undefined || nextValue === null) {
      if (!allowPartial) {
        throw new Error(`Missing value for "${key}".`);
      }

      return acc;
    }

    if (isPlainObject(contractValue)) {
      if (!isPlainObject(nextValue)) {
        throw new Error(errors.invalidValue(key));
      }

      Object.assign(
        acc,
        flattenContractAssignments(contractValue, nextValue, allowPartial, errors),
      );
      return acc;
    }

    if (typeof contractValue !== "string") {
      if (allowPartial) {
        return acc;
      }

      throw new Error(`Missing contract leaf for "${key}".`);
    }

    const name = readContractLeafName(contractValue);
    if (name === null) {
      if (allowPartial) {
        return acc;
      }

      throw new Error(errors.invalidLeaf(key));
    }

    if (typeof nextValue !== "number" && typeof nextValue !== "string") {
      throw new Error(errors.invalidValue(key));
    }

    acc[name] = nextValue;
    return acc;
  }, result);
}

const WHITESPACE = new Set([" ", "\t", "\n", "\r", "\f"]);
const LINE_BREAKS = new Set(["\n", "\r", "\f"]);
const BLOCK_CLOSERS = new Map([
  ["(", ")"],
  ["[", "]"],
  ["{", "}"],
]);

/** Trims the whitespace of CSS at both ends: space, tab, line feed, carriage return and form feed. */
function trimWhitespace(text: string): string {
  return text.replace(/^[ \t\n\r\f]+|[ \t\n\r\f]+$/gu, "");
}

/**
 * A code point that a CSS identifier holds without an escape: an ASCII letter
 * or digit, `-`, `_`, or a non-ASCII ident code point of CSS Syntax Level 3
 * (https://www.w3.org/TR/css-syntax-3/#non-ascii-ident-code-point).
 */
function isNameCharacter(character: string): boolean {
  const codePoint = character.codePointAt(0) ?? 0;

  return (
    (codePoint >= 0x30 && codePoint <= 0x39) ||
    (codePoint >= 0x41 && codePoint <= 0x5a) ||
    (codePoint >= 0x61 && codePoint <= 0x7a) ||
    codePoint === 0x2d ||
    codePoint === 0x5f ||
    codePoint === 0xb7 ||
    (codePoint >= 0xc0 && codePoint <= 0xd6) ||
    (codePoint >= 0xd8 && codePoint <= 0xf6) ||
    (codePoint >= 0xf8 && codePoint <= 0x37d) ||
    (codePoint >= 0x37f && codePoint <= 0x1fff) ||
    codePoint === 0x200c ||
    codePoint === 0x200d ||
    codePoint === 0x203f ||
    codePoint === 0x2040 ||
    (codePoint >= 0x2070 && codePoint <= 0x218f) ||
    (codePoint >= 0x2c00 && codePoint <= 0x2fef) ||
    (codePoint >= 0x3001 && codePoint <= 0xd7ff) ||
    (codePoint >= 0xf900 && codePoint <= 0xfdcf) ||
    (codePoint >= 0xfdf0 && codePoint <= 0xfffd) ||
    codePoint >= 0x10000
  );
}

function isLoneSurrogate(character: string): boolean {
  const codePoint = character.codePointAt(0) ?? 0;
  return codePoint >= 0xd800 && codePoint <= 0xdfff;
}

/** Whether `characters[index]` is a backslash followed by a character that may be escaped. */
function isEscape(characters: readonly string[], index: number): boolean {
  const escaped = characters[index + 1];
  return characters[index] === "\\" && escaped !== undefined && !LINE_BREAKS.has(escaped);
}

/**
 * Reads the fallback of a reference from `start`, the character after its
 * comma. Returns the index of the reference's closing `)`, or -1 when the text
 * up to it is not a fallback: an unclosed string, comment or block, an
 * unmatched closing bracket, a bad escape, a line break in a string, or a `;`
 * or `!` outside blocks.
 */
function readFallbackEnd(characters: readonly string[], start: number): number {
  const closers: string[] = [];
  let index = start;

  while (index < characters.length) {
    const character = characters[index];

    if (character === "\\") {
      if (!isEscape(characters, index)) {
        return -1;
      }

      index += 2;
    } else if (character === '"' || character === "'") {
      index += 1;

      while (characters[index] !== character) {
        if (index >= characters.length || LINE_BREAKS.has(characters[index])) {
          return -1;
        }

        if (characters[index] === "\\") {
          if (!isEscape(characters, index)) {
            return -1;
          }

          index += 1;
        }

        index += 1;
      }

      index += 1;
    } else if (character === "/" && characters[index + 1] === "*") {
      index += 2;

      while (!(characters[index] === "*" && characters[index + 1] === "/")) {
        if (index >= characters.length) {
          return -1;
        }

        index += 1;
      }

      index += 2;
    } else if (BLOCK_CLOSERS.has(character)) {
      closers.push(BLOCK_CLOSERS.get(character) ?? "");
      index += 1;
    } else if (character === ")" || character === "]" || character === "}") {
      if (closers.length === 0) {
        return character === ")" ? index : -1;
      }

      if (closers.pop() !== character) {
        return -1;
      }

      index += 1;
    } else if (closers.length === 0 && (character === ";" || character === "!")) {
      return -1;
    } else {
      index += 1;
    }
  }

  return -1;
}

/**
 * Reads a string that is exactly one `var()` reference: the function name in
 * any case, optional whitespace around the custom property name, and an
 * optional fallback after the first comma of the reference's own level.
 *
 * The name is `--` followed by name characters, kept as written. The fallback
 * is trimmed of whitespace at both ends and kept as written otherwise; it is
 * `""` after a comma with nothing behind it, and absent without a comma. Any
 * other string gives `null`, as does a string with a lone surrogate.
 */
export function parseVarRef(ref: string): null | VarReference {
  const characters = Array.from(ref);

  if (characters.some(isLoneSurrogate) || !/^[vV][aA][rR]\(/u.test(ref)) {
    return null;
  }

  let index = 4;
  while (WHITESPACE.has(characters[index])) {
    index += 1;
  }

  const nameStart = index;
  if (characters[index] !== "-" || characters[index + 1] !== "-") {
    return null;
  }

  index += 2;
  while (index < characters.length && isNameCharacter(characters[index])) {
    index += 1;
  }

  if (index === nameStart + 2) {
    return null;
  }

  const name = characters.slice(nameStart, index).join("") as `--${string}`;

  while (WHITESPACE.has(characters[index])) {
    index += 1;
  }

  if (characters[index] === ")") {
    return index === characters.length - 1 ? { name } : null;
  }

  if (characters[index] !== ",") {
    return null;
  }

  const fallbackStart = index + 1;
  const fallbackEnd = readFallbackEnd(characters, fallbackStart);
  if (fallbackEnd !== characters.length - 1) {
    return null;
  }

  return { fallback: trimWhitespace(characters.slice(fallbackStart, fallbackEnd).join("")), name };
}

/**
 * Reads the text of a fallback: trimmed, not empty, and one that `parseVarRef`
 * reads back. Throws an error that starts with `subject` otherwise.
 */
function readFallback(text: string, subject: string): string {
  const fallback = trimWhitespace(text);

  if (fallback.length === 0) {
    throw new Error(
      `${subject}, which is empty. Write a value, or emptyValue for the empty value of a custom property.`,
    );
  }

  if (parseVarRef(`var(--a,${fallback})`)?.fallback !== fallback) {
    throw new Error(
      `${subject}, which is not a fallback of var(): close every string, comment and bracket, and write no ";" and no "!" outside brackets.`,
    );
  }

  return fallback;
}

/** Writes a reference: `var(<name>)`, or `var(<name>, <fallback>)`. */
function writeVarRef(name: string, fallback: string | undefined): string {
  return fallback === undefined ? `var(${name})` : `var(${name}, ${fallback})`;
}
