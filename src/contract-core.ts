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

/** A contract as a value, whichever copy of dx-styles typed it. */
export interface ContractObject {
  readonly [key: string]: ContractObject | string;
}

/** How far users may rely on something that a library publishes. */
export type Stability = "experimental" | "stable";

/** Where dx-styles rules may declare a property: theme calls, or the rules of one part. */
export type DeclarationPlace = "themes" | { readonly block: string; readonly part: string };

/**
 * What a contract says about a leaf besides its name and its default. It changes
 * no CSS, no name and no reference, so it stays out of the contract's object.
 */
interface LeafLabels {
  readonly category?: string;
  readonly declaredOn?: readonly DeclarationPlace[];
  readonly deprecated?: string | true;
  readonly description?: string;
  readonly stability: Stability;
}

/** A leaf of a built contract, with the labels that hold for it. */
export interface ContractLeafEntry extends LeafLabels {
  /** The text of `$default`, trimmed. */
  readonly default?: string;
  readonly name: `--${string}`;
  /** The keys of the shape that lead to the leaf. */
  readonly path: readonly string[];
}

/** A contract built from a shape, with what the build reads about its leaves. */
export interface ContractDefinition {
  readonly contract: ContractObject;
  /** Whether the contract is private to its library. */
  readonly internal: boolean;
  readonly leaves: readonly ContractLeafEntry[];
  readonly naming: ContractNaming;
}

/** The custom property that `emptyValue` refers to: no page may declare it. */
const RESERVED_NAME = "--dx-styles-empty";

/**
 * The empty value of a custom property: a reference to a property that nobody
 * declares, with an empty fallback. stylis, Lightning CSS, esbuild and cssnano
 * keep it as an ordinary value, where some versions of stylis drop `--x: ;`.
 *
 * It is written out, since esbuild keeps a template with a name in it in every
 * page that loads this module.
 */
export const emptyValue =
  "var(--dx-styles-empty,)" satisfies `var(${typeof RESERVED_NAME},)`;

const CALL = "dx-styles createTokenContract()";
/** The characters that `isNameCharacter` accepts, for a message. */
export const NAME_ADVICE =
  'letters, digits, "-", "_" and the non-ASCII characters that a CSS identifier allows';

// The first value of each option is its default.
const CASES = ["as-is", "kebab"] as const;
const NAMINGS = ["readable", "hash"] as const;
const STABILITIES: readonly Stability[] = ["stable", "experimental"];
const OPTION_KEYS: readonly string[] = [
  "prefix",
  "case",
  "naming",
  "internal",
  "category",
  "stability",
  "deprecated",
  "declaredOn",
];
const LEAF_KEYS: readonly string[] = [
  "$name",
  "$default",
  "$description",
  "$category",
  "$stability",
  "$deprecated",
  "$declaredOn",
];

// A part handle as a library publishes it.
export const PART_KIND = "dx-styles/part";
const PART_VERSION = 1;
const PART_FIELDS: readonly string[] = [
  "kind",
  "version",
  "block",
  "key",
  "className",
  "selector",
  "is",
  "not",
  "when",
];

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
export function describeValue(value: unknown): string {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return "an array";
  }

  return typeof value === "object" && value !== null ? "an object" : String(value);
}

export function describePath(path: readonly string[]): string {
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
export function toKebabCase(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/gu, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/gu, "$1-$2")
    .toLowerCase();
}

/** What `createTokenContract()` reads from its options. */
interface ContractRules {
  readonly case: ContractCase;
  readonly internal: boolean;
  /** The labels of a leaf that sets none of its own. */
  readonly labels: LeafLabels;
  readonly naming: ContractNaming;
  readonly prefix: string;
}

/** Reads a value out of a closed list; the first one is the default. `subject` starts the message. */
function readChoice<TValue extends string>(
  subject: string,
  value: unknown,
  values: readonly TValue[],
): TValue {
  const known = value === undefined ? values[0] : values.find((entry) => entry === value);

  if (known === undefined) {
    throw new Error(
      `${subject} is ${describeValue(value)}. Known values: ${values.map((entry) => JSON.stringify(entry)).join(", ")}.`,
    );
  }

  return known;
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * The error for a value that a package publishes and this version cannot read: `noun`
 * names the value, and `what` is new in it.
 */
export function createUnreadableError(
  subject: string,
  noun: string,
  what: string,
  options?: ErrorOptions,
): Error {
  return new Error(
    `${subject} holds ${noun} with ${what}, which this version of dx-styles does not know. Another version built it: update dx-styles, or build both packages with one version.`,
    options,
  );
}

/** Stops at a published value of another version, or with a field that is not in `fields`. */
export function assertReadable(
  subject: string,
  noun: string,
  value: Readonly<Record<string, unknown>>,
  fields: readonly string[],
  version = value.version,
): void {
  const unknownField = Object.keys(value).find((field) => !fields.includes(field));

  if (version !== PART_VERSION) {
    throw createUnreadableError(subject, noun, `version ${String(version)}`);
  }

  if (unknownField !== undefined) {
    throw createUnreadableError(subject, noun, `the field ${JSON.stringify(unknownField)}`);
  }
}

/** Stops at a part handle that this version cannot read. Another kind may use its fields in another way. */
export function assertPartHandle(
  subject: string,
  noun: string,
  handle: Readonly<Record<string, unknown>>,
): void {
  if (handle.kind !== PART_KIND) {
    throw createUnreadableError(subject, noun, `the kind ${JSON.stringify(handle.kind)}`);
  }

  assertReadable(subject, noun, handle, PART_FIELDS);
}

/** Reads one item of a `declaredOn` list; `subject` starts the message. */
function readDeclarationPlace(subject: string, item: unknown): DeclarationPlace {
  if (item === "themes") {
    return item;
  }

  if (!isPlainObject(item) || item.kind !== PART_KIND || typeof item.version !== "number") {
    throw new Error(
      `${subject} holds ${describeValue(item)}, which is not a part handle. List part handles, such as toolbar.root, and "themes".`,
    );
  }

  assertPartHandle(subject, "a part handle", item);
  const { block, key } = item;

  if (!isText(block) || !isText(key)) {
    throw new Error(
      `${subject} holds a part handle without a block and a key. Use the handle that the library exports, such as toolbar.root.`,
    );
  }

  return { block, part: key };
}

/**
 * Reads the labels of a contract or of a leaf. A label that `source` does not
 * set comes from `inherited`. `describeKey` names a label and its owner.
 */
function readLabels(
  source: Readonly<Record<"category" | "declaredOn" | "deprecated" | "stability", unknown>>,
  inherited: LeafLabels,
  describeKey: (key: string) => string,
): LeafLabels {
  const { category, declaredOn, deprecated, stability } = source;

  if (category !== undefined && !isText(category)) {
    throw new Error(
      `${describeKey("category")} is ${describeValue(category)}. Write a non-empty string.`,
    );
  }

  if (deprecated !== undefined && deprecated !== true && !isText(deprecated)) {
    throw new Error(
      `${describeKey("deprecated")} is ${describeValue(deprecated)}. Write true, or a non-empty message that names the replacement.`,
    );
  }

  if (declaredOn !== undefined && !Array.isArray(declaredOn)) {
    throw new Error(
      `${describeKey("declaredOn")} is ${describeValue(declaredOn)}. Write a list of part handles, such as toolbar.root, and "themes".`,
    );
  }

  const places = declaredOn?.map((item: unknown) =>
    readDeclarationPlace(describeKey("declaredOn"), item),
  );

  return {
    ...inherited,
    ...(category === undefined ? {} : { category }),
    ...(places === undefined ? {} : { declaredOn: places }),
    ...(deprecated === undefined ? {} : { deprecated }),
    ...(stability === undefined
      ? {}
      : { stability: readChoice(describeKey("stability"), stability, STABILITIES) }),
  };
}

function readContractRules(options: unknown): ContractRules {
  const record = isPlainObject(options) ? options : {};
  const unknownKey = Object.keys(record).find((key) => !OPTION_KEYS.includes(key));

  if (unknownKey !== undefined) {
    throw new Error(
      `${CALL} has an unknown option ${JSON.stringify(unknownKey)}. Known options: ${OPTION_KEYS.join(", ")}. Remove or correct the key.`,
    );
  }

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

  const describeKey = (key: string) => `${CALL} option "${key}"`;
  const naming = readChoice(describeKey("naming"), record.naming, NAMINGS);
  const { internal = naming === "hash" } = record;

  if (typeof internal !== "boolean") {
    throw new Error(
      `${describeKey("internal")} is ${describeValue(internal)}. Write true or false.`,
    );
  }

  return {
    case: readChoice(describeKey("case"), record.case, CASES),
    internal,
    labels: readLabels(
      {
        category: record.category,
        declaredOn: record.declaredOn,
        deprecated: record.deprecated,
        stability: record.stability,
      },
      { stability: STABILITIES[0] },
      describeKey,
    ),
    naming,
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
  readonly labels: LeafLabels;
  /** The explicit name; null when the leaf takes its name from its keys. */
  readonly name: null | string;
}

function readLeafSource(
  value: unknown,
  path: readonly string[],
  inherited: LeafLabels,
): LeafSource {
  if (!isPlainObject(value)) {
    return {
      labels: inherited,
      name: typeof value === "string" && value.length > 0 ? value : null,
    };
  }

  const unknownKey = Object.keys(value).find((key) => !LEAF_KEYS.includes(key));

  if (unknownKey !== undefined) {
    throw new Error(
      `${CALL} leaf ${describePath(path)} has an unknown key ${JSON.stringify(unknownKey)}. Known keys: ${LEAF_KEYS.join(", ")}. Remove or correct the key.`,
    );
  }

  const { $default: defaultValue, $description: description, $name: name = "" } = value;
  const describeKey = (key: string) => `${CALL} $${key} of leaf ${describePath(path)}`;

  if (typeof name !== "string") {
    throw new Error(`${describeKey("name")} is ${describeValue(name)}. Write a string.`);
  }

  if (description !== undefined && typeof description !== "string") {
    throw new Error(
      `${describeKey("description")} is ${describeValue(description)}. Write a string.`,
    );
  }

  const labels = readLabels(
    {
      category: value.$category,
      declaredOn: value.$declaredOn,
      deprecated: value.$deprecated,
      stability: value.$stability,
    },
    inherited,
    describeKey,
  );

  return {
    ...(defaultValue === undefined
      ? {}
      : { default: readFallback(defaultValue, describeKey("default")) }),
    labels: { ...labels, ...(description === undefined ? {} : { description }) },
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
    const source = readLeafSource(value, path, rules.labels);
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
      ...source.labels,
      ...(source.default === undefined ? {} : { default: source.default }),
      name: name as `--${string}`,
      path,
    });
    return writeVarRef(name, source.default);
  };

  const buildGroup = (
    group: Readonly<Record<string, unknown>>,
    path: readonly string[],
  ): ContractObject => {
    const contract: Record<string, string | ContractObject> = {};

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

  return {
    contract: buildGroup(shape, []),
    internal: rules.internal,
    leaves,
    naming: rules.naming,
  };
}

/**
 * Reads the name of a leaf, and gives `null` for a string that it does not read:
 * `parseVarRef` for every string that is not one reference, `readNameAlone` only
 * where it finds no name.
 */
type ReferenceReader = typeof parseVarRef;

/**
 * A reference, read for its name alone. The text after the comma is not looked
 * at, even where a second reference follows the first, so that a page does not
 * load a parser and run it on each render to drop what it reads. The name may
 * hold any non-ASCII character: the list of `isNameCharacter` would add about
 * 80 bytes to a page, gzipped.
 */
const REFERENCE = /^[vV][aA][rR]\([ \t\n\r\f]*(--[-\w\u{80}-\u{10ffff}]+)[ \t\n\r\f]*(?:,[^]*)?\)$/u;

/** Reads the name of a reference and leaves its fallback out. */
export function readNameAlone(reference: string): { readonly name: `--${string}` } | null {
  const name = REFERENCE.exec(reference)?.[1];
  return name === undefined ? null : { name: name as `--${string}` };
}

/**
 * Reads the custom property name of a reference that a call was given: a leaf
 * of a contract, a `createVar()` handle, or a hand-written `var()`. Throws an
 * error that starts with `subject` for anything that `read` does not read.
 */
export function readReferenceName(
  subject: string,
  reference: unknown,
  read: ReferenceReader = readNameAlone,
): `--${string}` {
  const name = typeof reference === "string" ? read(reference)?.name : undefined;

  if (name === undefined) {
    throw new Error(
      `${subject} is ${describeValue(reference)}, which is not one var() reference. Write it as "var(--name)" or "var(--name, <fallback>)", with a name of ${NAME_ADVICE}.`,
    );
  }

  return name;
}

/** Throws when a call declares the reserved name; `subject` starts the message. */
export function assertDeclaredName(subject: string, name: string): void {
  if (name === RESERVED_NAME) {
    throw new Error(
      `${subject} declares ${RESERVED_NAME}, a name that dx-styles reserves for emptyValue. Use another custom property.`,
    );
  }
}

/**
 * Throws for a number that has no unit on a custom property of build-time CSS:
 * 1.x added `px` to it. `subject` starts the message.
 */
export function assertHasUnit(subject: string, value: unknown): void {
  if (typeof value === "number" && value !== 0 && Number.isFinite(value)) {
    throw new Error(
      `${subject} to the number ${value}, which 1.x wrote as ${value}px. ${adviseUnit(value)}`,
    );
  }
}

/**
 * Checks one declaration of a style object or a keyframe: a number on a custom
 * property, the reserved name, and `emptyValue` on a regular property are
 * errors. `subject` names the place and starts the message.
 */
export function assertDeclaration(subject: string, property: string, value: unknown): void {
  const values: readonly unknown[] = Array.isArray(value) ? value : [value];

  if (property.startsWith("--")) {
    assertDeclaredName(subject, property);
    values.forEach((entry) => {
      assertHasUnit(`${subject} sets "${property}"`, entry);
    });
    return;
  }

  if (values.includes(emptyValue)) {
    throw new Error(
      `${subject} sets "${property}" to emptyValue, which only a custom property can hold. Leave the property out.`,
    );
  }
}

/**
 * Checks a key of a style, or a value with the `property` that it is for. Both go into
 * the CSS as written, so one that takes the CSS after it along is an error, and so is
 * one that holds what an interpolation leaves of an object, or a selector for the tag
 * `undefined`, which no page has. As a class or a value, such as the name of an animation,
 * `undefined` may be meant. `subject` starts the message.
 */
export function assertStyleText(subject: string, text: string, property?: string): void {
  // Any other text is right: most leave here.
  if (!/["'()[\]{}\\/]|undefined/u.test(text)) {
    return;
  }

  const outline = readText(text, true);
  // `[data-x= undefined]` and `@container undefined` are right: the tag stands outside brackets.
  const isLost =
    text.includes("[object Object]") ||
    (property === undefined &&
      /^(?:[^@]*[\s>+~,])?undefined(?![-\w\\]|\P{ASCII}|[^([]*[)\]])/u.test(outline));

  if (!isLost && outline.length === text.length && !/\/\/|\/\s*\*|\{[^}]*;/u.test(outline)) {
    return;
  }

  const holder = property === undefined ? "has the key" : `sets "${property}" to`;
  const problem = isLost
    ? 'holds an object or undefined. Write text in its place. In a selector: a class or an attribute of your own, not the result of css() or recipe(); slotRecipe() styles elements together. After a state of a part that has a list of values: one of them or "any", as in popup.when.side.top. In a value: the field that holds the text, such as image.src.'
    : 'is not complete, so it can take the CSS after it along. Close every bracket and comment, and every string in the line where it opens. Put an address with a quote or a bracket in quotes. Outside strings and url() write no "//", no "/ *" and no ";" between "{" and "}".';
  throw new Error(`${subject} ${holder} ${JSON.stringify(text)}, which ${problem}`);
}

/**
 * Checks the keys and the declarations of a style object with `assertStyleText`
 * and `assertDeclaration`, nested ones included. `call` names the call and the part
 * of it that holds the style, such as `recipe() base`.
 */
export function assertStyleDeclarations(
  call: string,
  style: Readonly<Record<string, unknown>>,
  path: readonly string[] = [],
): void {
  const subject = `dx-styles ${call}${path.length === 0 ? "" : ` at "${path.join(" ")}"`}`;

  for (const [key, value] of Object.entries(style)) {
    if (value === undefined || value === null || value === false) {
      continue;
    }

    assertStyleText(subject, key);

    if (isPlainObject(value)) {
      assertStyleDeclarations(call, value, [...path, key]);
      continue;
    }

    assertDeclaration(subject, key, value);

    for (const entry of Array.isArray(value) ? value : [value]) {
      if (typeof entry === "string") {
        assertStyleText(subject, entry, key);
      }
    }
  }
}

/** How a call assigns values to the leaves of a contract. */
export interface AssignmentRules {
  /** The call, as messages name it: `createTheme()`. */
  readonly call: string;
  /** Checks a leaf or a group without a value; every one may have none otherwise. */
  readonly checkMissing?: (contractValue: unknown, path: readonly string[]) => void;
  /** Checks a value beyond its kind; `subject` starts the message. */
  readonly checkValue?: (subject: string, value: number | string) => void;
  /** The message for a value whose kind does not fit its place: not an object for a group, not a string or number for a leaf. */
  readonly invalidValue: (path: readonly string[]) => string;
  /**
   * How the call reads a leaf: with `parseVarRef`, or with `readNameAlone`, which
   * does not check the fallback. A page loads only the reader that its calls name.
   */
  readonly readReference: ReferenceReader;
}

/**
 * Flattens values against a contract into custom property assignments. A key
 * that the contract does not have is ignored, and a contract or values that are
 * no object assign nothing. A leaf that `readReference` of the rules does not
 * read throws where it has a value.
 */
export function flattenContractAssignments(
  contract: unknown,
  values: unknown,
  rules: AssignmentRules,
  path: readonly string[] = [],
): Record<`--${string}`, number | string> {
  if (!isPlainObject(contract) || !isPlainObject(values)) {
    return {};
  }

  const assignments: Record<`--${string}`, number | string> = {};

  for (const key of Object.keys(contract)) {
    const contractValue = contract[key];
    const value = values[key];
    const nextPath = [...path, key];

    if (value === undefined || value === null) {
      rules.checkMissing?.(contractValue, nextPath);
      continue;
    }

    if (isPlainObject(contractValue)) {
      if (!isPlainObject(value)) {
        throw new Error(rules.invalidValue(nextPath));
      }

      Object.assign(assignments, flattenContractAssignments(contractValue, value, rules, nextPath));
      continue;
    }

    const leaf = `leaf ${describePath(nextPath)}`;
    const name = readReferenceName(
      `dx-styles ${rules.call} ${leaf}`,
      contractValue,
      rules.readReference,
    );

    if (typeof value !== "number" && typeof value !== "string") {
      throw new Error(rules.invalidValue(nextPath));
    }

    assertDeclaredName(`dx-styles ${rules.call} ${leaf}`, name);
    rules.checkValue?.(`dx-styles ${rules.call} sets ${leaf}`, value);
    assignments[name] = value;
  }

  return assignments;
}

// No `Set` or `Map` here: webpack keeps a `new` call at the top level in every
// page that loads this module.
const WHITESPACE: readonly string[] = [" ", "\t", "\n", "\r", "\f"];
const LINE_BREAKS = "\n\r\f";
const BLOCK_CLOSERS: Readonly<Partial<Record<string, string>>> = {
  "(": ")",
  "[": "]",
  "{": "}",
};

/** Trims the whitespace of CSS at both ends: space, tab, line feed, carriage return and form feed. */
function trimWhitespace(text: string): string {
  let start = 0;
  let end = text.length;

  while (WHITESPACE.includes(text[start])) {
    start += 1;
  }

  while (end > start && WHITESPACE.includes(text[end - 1])) {
    end -= 1;
  }

  return text.slice(start, end);
}

/**
 * A code point that a CSS identifier holds without an escape: an ASCII letter
 * or digit, `-`, `_`, or a non-ASCII ident code point of CSS Syntax Level 3
 * (https://www.w3.org/TR/css-syntax-3/#non-ascii-ident-code-point).
 */
export function isNameCharacter(character: string): boolean {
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
  return characters[index] === "\\" && escaped !== undefined && !LINE_BREAKS.includes(escaped);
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
        if (index >= characters.length || LINE_BREAKS.includes(characters[index])) {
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
    } else if (BLOCK_CLOSERS[character] !== undefined) {
      closers.push(BLOCK_CLOSERS[character]);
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

// An escape. One of hex digits takes the white space after it.
const ESCAPE = /\\(?:[\da-f]{1,6}(?:\r\n|\s)?|\r\n|[^])/iuy;

/**
 * Reads a text once, from left to right, as browsers and stylis read it. Returns it with
 * another character in the place of each that means nothing there: in a string, an
 * address in `url()` without quotes, an escape or a comment, and in brackets that stylis
 * writes as they are.
 *
 * The result is shorter than the text where the text ends early: at a closing bracket that
 * nothing opened or, outside a style, at a `;` or a `!` outside brackets. It is longer where
 * a bracket, a string or a comment stays open; a line break leaves a string open.
 *
 * Browsers read an address without quotes that holds a quote or a bracket to its first `)`,
 * stylis to the one that closes it. In a style it counts as open, elsewhere it leaves a `{`.
 *
 * `isStyle` is for a key or a value of a style object. Users have styles with a comment, `;`,
 * `!`, `@`, `{}` or an escape at the end that a build writes right, so there only what takes
 * CSS along counts, as `//` does, which stylis reads as a comment to the end of the line.
 */
function readText(text: string, isStyle = false): string {
  const marks: string[] = [];
  const closers: string[] = [];
  // For each number of open brackets: 1 where `{}@;/\` mean nothing, and 2 where that is so
  // because stylis writes the brackets as they are.
  const modes = [0];
  const open = text.length + 1;
  let end = 0;

  function readEscape(): void {
    ESCAPE.lastIndex = end;
    end =
      ESCAPE.test(text) && (isStyle || !LINE_BREAKS.includes(text[end + 1]))
        ? ESCAPE.lastIndex
        : open;
  }

  function readLiteral(closer: string, stops: string): void {
    while (end < text.length && text[end] !== closer) {
      if (text[end] === "\\") {
        readEscape();
      } else {
        end = stops.includes(text[end]) ? open : end + 1;
      }
    }

    end += end < open ? 1 : 0;
  }

  while (end < text.length) {
    const index = end;
    const character = text[index];
    const blockCloser = BLOCK_CLOSERS[character];
    const mode = modes[closers.length];
    let mark = mode > 0 && "{}@;/\\".includes(character) ? "&" : character;

    if (
      ")]}".includes(character)
        ? closers.pop() !== character
        : !isStyle && closers.length === 0 && ";!".includes(character)
    ) {
      break;
    }

    if (character === "\\") {
      readEscape();
      // stylis takes the character after a short escape such as `\e900` into it, even a `;`.
      mark = /^\\[\da-f]{1,5}$/iu.test(text.slice(index, end)) ? mark : "_";
    } else if (
      character === "/" &&
      (text[end + 1] === "*" || (text[end + 1] === "/" && isStyle && mode < 2))
    ) {
      const closer = text[end + 1] === "*" ? "*/" : "\n";
      const last = text.indexOf(closer, index + 2);
      end = last < 0 ? open : last + closer.length;
      // In brackets that stylis writes as they are, it reads a quote or a bracket in a comment.
      // A style may hold such a comment, which is right without stylis, but not after a `/`.
      const isRefused =
        mode < 2
          ? !isStyle
          : (!isStyle || text[index - 1] === "/") && /["'()\]\\]/u.test(text.slice(index, end));
      mark = isRefused ? character : "&";
    } else {
      end += 1;

      if ("\"'".includes(character)) {
        readLiteral(character, LINE_BREAKS);
      } else if (blockCloser !== undefined) {
        const name = marks.slice(-4).join("") + character;
        const isAddress = /url\($/u.test(name);
        const start = end;

        // `my-url(` is a function.
        if (
          /(?:^|[^-\w\\@#\u{80}-\u{10ffff}])url\($/iu.test(name) &&
          !/^\s*["']/u.test(text.slice(end))
        ) {
          readLiteral(")", "\"'(");
        }

        const isBroken = end === open;

        // After `URL(` stylis reads an address as any other text, so it has to pass as one too.
        if (isBroken ? isStyle : isAddress && end > start) {
          mark = '"';
        } else {
          // stylis writes these as they are: `[]`, the `()` of a name that ends in "l", such as
          // `url()`, and any `()` of an at-rule.
          const isRaw = isStyle
            ? /l\($|\[$/u.test(name) || (character === "(" && text.startsWith("@"))
            : isAddress;
          mark = isBroken ? "{" : mark;
          end = start;
          closers.push(blockCloser);
          modes[closers.length] = isRaw ? 2 : mode || Number(isStyle && character !== "{");
        }
      }
    }

    marks.push(mark.padEnd(end - index, mark));
  }

  return marks.join("").padEnd(closers.length > 0 ? open : 0);
}

/**
 * Whether a text closes every bracket, string and comment that it opens and no
 * other, does not end in a backslash, has no `;` and no `!` outside them, and holds
 * nothing of `refused` where it means something. In a browser such a text takes
 * nothing that stands after it in a stylesheet along.
 */
export function isComplete(text: string, refused?: RegExp): boolean {
  const outline = readText(text);
  return outline.length === text.length && refused?.test(outline) !== true;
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
export function parseVarRef(
  ref: string,
): { fallback?: string; name: `--${string}` } | null {
  // The common form, `var(--name)` in ASCII, needs no reading by character.
  const plainName = /^var\((?<name>--[\w-]+)\)$/u.exec(ref)?.groups?.name;

  if (plainName !== undefined) {
    return { name: plainName as `--${string}` };
  }

  const characters = Array.from(ref);

  if (characters.some(isLoneSurrogate) || !/^[vV][aA][rR]\(/u.test(ref)) {
    return null;
  }

  let index = 4;
  while (WHITESPACE.includes(characters[index])) {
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

  while (WHITESPACE.includes(characters[index])) {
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
 * Whether the grammar reads a trimmed text as the whole fallback of a reference.
 * It does not where the text ended in an escaped space, which trimming takes
 * from its backslash; Chromium reads such a space as U+FFFD.
 */
function isFallback(text: string): boolean {
  return parseVarRef(`var(--a,${text})`)?.fallback === text;
}

/**
 * Whether every `var()` inside a fallback that the grammar reads is a reference
 * that it reads too, with a fallback that passes `isFallback`. CSS drops a
 * declaration with a broken one, such as `var(acme-fg)`, even where the outer
 * property is set. The tokens are strings, comments and names, so that
 * `"var(x)"` and `my-var(x)` are no `var()`.
 */
function hasReadableReferences(fallback: string): boolean {
  const tokens =
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*.*?\*\/|(?:\\.|[\w-]|\P{ASCII})+\(?/gsu;

  return Array.from(fallback.matchAll(tokens)).every((token) => {
    if (token[0].toLowerCase() !== "var(") {
      return true;
    }

    const characters = Array.from(fallback.slice(token.index));
    const end = readFallbackEnd(characters, token[0].length);
    const reference = parseVarRef(characters.slice(0, end + 1).join(""));
    return reference !== null && isFallback(reference.fallback ?? "");
  });
}

/**
 * Reads a fallback that a call was given: a string that `parseVarRef` reads
 * back, trimmed and not empty, or 0. Throws an error that starts with `subject`
 * for anything else.
 */
function readFallback(value: unknown, subject: string): string {
  if (typeof value === "number" && value !== 0) {
    throw new Error(`${subject} is the number ${value}. ${adviseUnit(value)}`);
  }

  if (typeof value !== "number" && typeof value !== "string") {
    throw new Error(`${subject} is ${describeValue(value)}. Write a string, or 0.`);
  }

  const fallback = trimWhitespace(String(value));

  if (fallback.length === 0) {
    throw new Error(
      `${subject} is ${describeValue(value)}, which is empty. Write a value, or emptyValue for the empty value of a custom property.`,
    );
  }

  if (!isFallback(fallback)) {
    throw new Error(
      `${subject} is ${describeValue(value)}, which is not a fallback of var(): close every string, comment and bracket, and write no ";" and no "!" outside brackets.`,
    );
  }

  if (!hasReadableReferences(fallback)) {
    throw new Error(
      `${subject} is ${describeValue(value)}, which holds a var() that is not one reference. Write it as "var(--name)" or "var(--name, <fallback>)", with a name of ${NAME_ADVICE}.`,
    );
  }

  return fallback;
}

/** Writes a reference: `var(<name>)`, or `var(<name>, <fallback>)`. */
function writeVarRef(name: string, fallback: string | undefined): string {
  return fallback === undefined ? `var(${name})` : `var(${name}, ${fallback})`;
}

/** Writes `fallback` into the last reference of a chain; null when the chain ends in a value. */
function appendFallback(reference: string, fallback: string): null | string {
  const parsed = parseVarRef(reference);

  if (parsed === null) {
    return null;
  }

  const next =
    parsed.fallback === undefined ? fallback : appendFallback(parsed.fallback, fallback);
  return next === null ? null : writeVarRef(parsed.name, next);
}

/**
 * Builds a reference that falls back to each further argument in turn. Every
 * argument goes into the last reference of the chain so far, so a leaf keeps
 * its own default and the arguments follow it.
 */
export function fallbackVar(first: string, ...rest: readonly (number | string)[]): string {
  readReferenceName("dx-styles fallbackVar() argument 1", first, parseVarRef);

  return rest.reduce<string>((reference, argument, index) => {
    const subject = `dx-styles fallbackVar() argument ${index + 2}`;
    const next = appendFallback(reference, readFallback(argument, subject));

    if (next === null) {
      throw new Error(
        `${subject} follows a fallback that is a value, so nothing would read it. The reference so far is ${JSON.stringify(reference)}. Remove the argument.`,
      );
    }

    return next;
  }, first);
}
