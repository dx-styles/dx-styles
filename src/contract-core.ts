/**
 * The naming module of token contracts: building a contract from a shape, the
 * leaf name rule, flattening theme values and reading `var()` references.
 *
 * The build of the processors (`tsconfig.wyw.json`) and the build of `dist/`
 * both compile this one file, so the WyW processors, the preeval runtime and the
 * runtime entries name every leaf the same way. It imports nothing and has no
 * top-level `await`, so `require()` can load it.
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

/**
 * The leaf name rule: an explicit string leaf names the leaf, otherwise the key
 * path does; a name that starts with `--` is used as written, any other gets
 * `--<prefix>-` in front.
 */
function buildContractLeafName(
  prefix: string,
  path: readonly string[],
  explicitName: null | string,
): string {
  const leafName = explicitName !== null && explicitName.length > 0 ? explicitName : path.join("-");
  return leafName.startsWith("--") ? leafName : `--${prefix}-${leafName}`;
}

function buildContractObject(
  shape: Readonly<Record<string, unknown>>,
  prefix: string,
  path: readonly string[],
): TokenContractObject {
  const result: Record<string, string | TokenContractObject> = {};

  return Object.keys(shape).reduce((acc, key) => {
    const value = shape[key];
    const nextPath = [...path, key];

    if (isPlainObject(value)) {
      setRecordEntry(acc, key, buildContractObject(value, prefix, nextPath));
      return acc;
    }

    setRecordEntry(
      acc,
      key,
      `var(${buildContractLeafName(prefix, nextPath, typeof value === "string" ? value : null)})`,
    );

    return acc;
  }, result);
}

/**
 * Builds a token contract from a shape: a (possibly nested) object whose leaves
 * are `var(--<prefix>-<path>)` strings. The result is a pure function of
 * `(shape, prefix)`; the callers check their arguments and trim the prefix.
 */
export function buildContract(
  shape: Readonly<Record<string, unknown>>,
  prefix: string,
): TokenContractObject {
  return buildContractObject(shape, prefix, []);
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

  let trimmedStart = fallbackStart;
  let trimmedEnd = fallbackEnd;
  while (trimmedStart < trimmedEnd && WHITESPACE.has(characters[trimmedStart])) {
    trimmedStart += 1;
  }

  while (trimmedEnd > trimmedStart && WHITESPACE.has(characters[trimmedEnd - 1])) {
    trimmedEnd -= 1;
  }

  return { fallback: characters.slice(trimmedStart, trimmedEnd).join(""), name };
}
