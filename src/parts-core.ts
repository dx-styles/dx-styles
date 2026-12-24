import {
  assertPartHandle,
  assertReadable,
  type ContractLeafEntry,
  createUnreadableError,
  describeValue,
  isNameCharacter,
  isPlainObject,
  PART_KIND,
  toKebabCase,
} from "./contract-core.js";
import { readConfig, RECIPE_KEYS } from "./style-handle-contract.js";
import { assertClassName, type ThemeDeclarations } from "./theme-core.js";

/**
 * The module of `defineParts()` and `extendParts()`: the checks of a component's
 * parts and states, the values that the calls give, and the readers of a published one,
 * for `extendParts()` and for recipes.
 *
 * The build of the processors (`tsconfig.wyw.json`) and the build of `dist/`
 * both compile this one file, so a build and a page without the plugin get one
 * value and one message.
 *
 * Later versions read the value out of published packages, so its fields and the
 * form of its strings stay as they are for all of 2.x.
 */

const DEFINE = "dx-styles defineParts()";
const EXTEND = "dx-styles extendParts()";
const LOWERCASE_NAME = /^[a-z][a-z0-9-]*$/u;
const PART_KEYS: readonly string[] = ["className", "states", "localStates"];
const STATE_KEYS: readonly string[] = ["attribute", "value", "values", "selector"];
// Nothing writes `internal` yet. It will mark a block that a library does not document, which
// packages on this version may extend too.
const BLOCK_KEYS: readonly string[] = ["version", "name", "states", "parts", "internal"];

// What a build reads in a string too: stylis replaces an `&`, WyW's loader for Turbopack ends a
// selector at a `{`, stylis, WyW and Autoprefixer take a pseudo-class after a `:`, Vite takes
// `@charset`, `@import` and comments, and a style element in a page ends at a `</`.
const UNSAFE = /[\\&{\p{Cc}\u2028\u2029]|[:@][-:a-z]|\/\*|<\//iu;
const UNSAFE_TEXT =
  '"\\", "&", "{", "/*", "</", control character, line separator, or ":" or "@" before a letter, "-" or ":"';
// A selector holds the value between double quotes. `any` is a key beside the values.
const WRONG_VALUE = /^(?:any|__proto__)?$|^[\s$]|\s$|"/u;

// Later versions accept what this one does, so a pseudo-class is here only when Chromium, Firefox
// and WebKit know it and no build is known to change what its rules match. One more breaks nobody.
const PSEUDO_CLASSES =
  "active|autofill|checked|default|defined|disabled|empty|enabled|first-child|first-of-type|focus|focus-visible|focus-within|hover|in-range|indeterminate|invalid|last-child|last-of-type|link|modal|only-child|only-of-type|open|optional|out-of-range|popover-open|required|root|target|user-invalid|user-valid|valid|visited";
// The grammar of a state on a selector. `""` stands for a string, `&` for what is read already, and
// `{` for the same with a `:has()` in it, which another `:has()` may not hold.
// Names hold no code point that a class may not have.
const NAME = "-?[a-zA-Z_\\u{80}-\\u{10ffff}][-\\w\\u{80}-\\u{10ffff}]*";
const SIMPLE = `(?:[.#]${NAME}|:(?:${PSEUDO_CLASSES})|[&{])`;
const COMPOUND = `(?:(?:${NAME}|\\*)${SIMPLE}*|${SIMPLE}+)`;
const COMPLEX = `${COMPOUND}(?:(?: *[>+~] *| +)${COMPOUND})*`;
const ATTRIBUTE = new RegExp(`\\[${NAME}(?:[~|^$*]?=(?:${NAME}|"")(?: ?i)?)?\\]`, "gu");
const BRACKETS = new RegExp(
  `:(?:(?:is|not|where)\\( *${COMPLEX}(?: *, *${COMPLEX})* *\\)|has\\( *(?:[>+~] *)?${COMPLEX}(?: *, *(?:[>+~] *)?${COMPLEX})* *\\)|nth-(?:last-)?(?:child|of-type)\\( *(?:odd|even|[+-]?(?:\\d*n(?: *[+-] *\\d+)?|\\d+)) *\\)|state\\(-{0,2}${NAME}\\))`,
  "gu",
);
const STATE_SELECTOR = new RegExp(`^(?:\\.${NAME}|:(?:${PSEUDO_CLASSES})|[&{])+$`, "u");

/** The value of the call and all it holds: plain data, which a build writes as a literal. */
export interface BlockData {
  readonly [key: string]: BlockData | number | string | true | readonly string[];
}

/** What a call declares, as a processor writes it into the metadata and `dx-styles/manifest` reads it. */
export type ManifestDeclaration =
  | {
      readonly kind: "contract";
      readonly contract: string;
      readonly internal: boolean;
      readonly leaves: readonly ContractLeafEntry[];
    }
  | {
      readonly kind: "parts";
      /** The declaration of the block that an extension adds to: the block may be another library's. */
      readonly base?: BlockData;
      readonly value: BlockData;
    }
  | {
      readonly kind: "recipe";
      readonly block: string;
      readonly parts: readonly {
        readonly key: string;
        readonly className: string;
        readonly variantAttributes?: true;
      }[];
      readonly variants: readonly {
        readonly axis: string;
        readonly default?: string;
        readonly values: readonly { readonly value: string; readonly selector?: string }[];
      }[];
      /** By axis, the attribute that the parts with `variantAttributes` carry. */
      readonly attributes: Readonly<Record<string, string>>;
    }
  | {
      readonly kind: "theme";
      readonly assignments: ThemeDeclarations;
      readonly className?: string;
      readonly extra: ThemeDeclarations;
      /** The place of the sublayer in the order of the build. */
      readonly place?: number;
      readonly selector?: string;
      readonly sublayer?: string;
    };

export type ManifestArtifact = readonly [
  name: "dx-styles:manifest",
  data: ManifestDeclaration & { readonly version: number },
];

/** An entry of the vocabulary, read. */
export interface State {
  /** Not there in a state on a selector. */
  readonly attribute?: string;
  /** What `is`, `not` and `when` put into a selector: one text, or one for each value. */
  readonly conditions: readonly string[];
  /** The entry as the block publishes it. */
  readonly entry: BlockData[string];
  /** Whether the state has a selector for each of its values. */
  readonly isChoice: boolean;
  /** `null` where the state is the presence of the attribute, or on a selector. */
  readonly values: null | readonly string[];
}

/** Checks for camel case that kebab case splits in one way: `linkUrlText`, not `linkURLText`. */
function isPartKey(key: string): boolean {
  return /^[a-z][a-zA-Z0-9]*$/u.test(key) && !/[A-Z]{2}[a-z]/u.test(key);
}

function readObject(subject: string, value: unknown): Readonly<Record<string, unknown>> {
  if (!isPlainObject(value)) {
    throw new Error(`${subject} is ${describeValue(value)}. Write an object.`);
  }

  return value;
}

/**
 * Takes the fields that are `undefined` out of an object, since a build under
 * `eval.strategy: "static"` cannot read them. A key that is not in `known` is an
 * error, which `subject` starts.
 */
export function readFields(
  subject: string,
  value: Readonly<Record<string, unknown>>,
  known: readonly string[],
  noun = "key",
): Readonly<Record<string, unknown>> {
  const unknownKey = Object.keys(value).find((key) => !known.includes(key));

  if (unknownKey !== undefined) {
    throw new Error(
      `${subject} has an unknown ${noun} ${JSON.stringify(unknownKey)}. Known ${noun}s: ${known.join(", ")}. Remove or correct the key.`,
    );
  }

  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined));
}

/**
 * Whether a text is one compound of classes, pseudo-classes and attribute selectors
 * that every build leaves as it is. Attribute selectors become an `&`, and then, from
 * the inside out, each pseudo-class with its brackets.
 */
function isStateSelector(text: string): boolean {
  // The grammar has no `\`, so it stands for what is wrong at any place.
  let rest = text.replace(/"[^"]*"|'[^']*'|[&{]/gu, (found) => (UNSAFE.test(found) ? "\\" : '""'));

  if (!Array.from(rest).every((character) => character < "\x80" || isNameCharacter(character))) {
    return false;
  }

  rest = rest.replace(ATTRIBUTE, "&");

  for (let before = ""; before !== rest; ) {
    before = rest;
    rest = rest.replace(BRACKETS, (found) => {
      const isHas = found.startsWith(":has(");

      if (found.includes("{")) {
        return isHas ? "\\" : "{";
      }

      return isHas ? "{" : "&";
    });
  }

  return STATE_SELECTOR.test(rest);
}

/**
 * `owner` starts the messages: the call, or the part that has a local state. Of a
 * published state only the form is checked. The version that built it has checked its
 * texts, by rules that may since have become looser or stricter. The axis of a recipe that
 * declares its attributes is read as a state too.
 */
export function readState(
  owner: string,
  name: string,
  entry: unknown,
  isPublished = false,
  noun = "state",
): State {
  if (!isPublished && !isPartKey(name) && !LOWERCASE_NAME.test(name)) {
    throw new Error(
      `${owner} has the ${noun} name ${JSON.stringify(name)}. Write it as a part key, such as linkUrlText, or with lowercase letters, digits and "-", a letter first.`,
    );
  }

  const subject = `${owner} ${noun} ${JSON.stringify(name)}`;
  const ownAttribute = `data-${toKebabCase(name)}`;
  let fields: Readonly<Record<string, unknown>> = {};

  if (entry === true) {
    fields = { attribute: ownAttribute };
  } else if (Array.isArray(entry)) {
    fields = { values: entry };
  } else if (isPlainObject(entry)) {
    fields = readFields(subject, entry, STATE_KEYS);
  }

  if (fields.selector !== undefined) {
    const { selector } = fields;

    if (
      !isPublished &&
      typeof selector === "string" &&
      /\[object |\.undefined(?![-\w])/u.test(selector)
    ) {
      throw new Error(
        `${subject} has the selector ${describeValue(selector)}, which holds an object or undefined. Write each class as text, not as the result of css() or a class of a CSS module, and after a state with a list of values write one of them or "any".`,
      );
    }

    if (
      typeof selector !== "string" ||
      Object.keys(fields).length > 1 ||
      !(isPublished || isStateSelector(selector))
    ) {
      throw new Error(
        `${subject} has the selector ${describeValue(selector)}. Write one compound of classes, attribute selectors and pseudo-classes on one line, such as ".is-open:not(:hover)", and no other key in the entry. A comma, a space, a tag or an id goes into brackets, as in ":is(:disabled, fieldset:disabled *)". Nowhere stands an "&", a pseudo-element, a comment, a ":has()" in another one, or a class that needs a "\\". An attribute selector has its value in quotes, no spaces and no flag but "i", as in '[data-mode="edit"]'; a string holds no ${UNSAFE_TEXT}. The pseudo-classes are, in lower case, :${PSEUDO_CLASSES.replaceAll("|", ", :")}, and with brackets :is(), :where(), :not(), :has(), :nth-child(), :nth-last-child(), :nth-of-type(), :nth-last-of-type() and :state().`,
      );
    }

    return { conditions: [selector], entry: { selector }, isChoice: false, values: null };
  }

  const { attribute = ownAttribute, value, values = value === undefined ? null : [value] } = fields;

  if (
    Object.keys(fields).length === 0 ||
    typeof attribute !== "string" ||
    !(isPublished || LOWERCASE_NAME.test(attribute)) ||
    (value !== undefined && fields.values !== undefined) ||
    (values !== null && (!Array.isArray(values) || values.length === 0))
  ) {
    throw new Error(
      `${subject} is none of the forms of a state. Write true, a list of values, { attribute }, { value }, { values } or { selector }. An attribute may stand beside value or values. A list has a value, and an attribute is lowercase letters, digits and "-", with a letter first.`,
    );
  }

  if (!isPublished && values === null && attribute.startsWith("aria-")) {
    throw new Error(
      `${subject} is the presence of ${attribute}, which may be there with the value "false". Give it a value, or write { selector: "[${attribute}]" }.`,
    );
  }

  for (const item of (values ?? []) as readonly unknown[]) {
    if (
      typeof item !== "string" ||
      (!isPublished && (WRONG_VALUE.test(item) || UNSAFE.test(item)))
    ) {
      throw new Error(
        `${subject} has the value ${describeValue(item)}. Write a string that is not empty, "any" or "__proto__", that starts with no "$" and has no space at either end, and that holds no double quote, ${UNSAFE_TEXT}.`,
      );
    }
  }

  return {
    attribute,
    conditions: (values as State["values"])?.map((item) => `[${attribute}="${item}"]`) ?? [
      `[${attribute}]`,
    ],
    entry: (entry === true || Array.isArray(entry) ? entry : fields) as State["entry"],
    isChoice: fields.values !== undefined,
    values: values as State["values"],
  };
}

/** Reads the option `states`, or the local states of a part. */
function readStates(owner: string, noun: string, states: unknown): ReadonlyMap<string, State> {
  return new Map(
    Object.entries(readObject(`${owner} ${noun}`, states)).map(([name, entry]) => [
      name,
      readState(owner, name, entry),
    ]),
  );
}

/** The states as a block publishes them. */
function publishStates(states: ReadonlyMap<string, State>): BlockData {
  return Object.fromEntries(Array.from(states, ([name, { entry }]) => [name, entry]));
}

/** Whether two states give the same selectors, whatever the forms of their entries. */
function isSameState(state: State, other: State): boolean {
  return (
    state.isChoice === other.isChoice &&
    JSON.stringify(state.conditions) === JSON.stringify(other.conditions)
  );
}

/** Whether one value of an attribute can match both states. */
export function canOverlap(state: State, other: State): boolean {
  const { attribute, values } = state;

  return (
    attribute !== undefined &&
    attribute === other.attribute &&
    (values === null || values.some((value) => other.values?.includes(value) ?? true))
  );
}

/**
 * Whether a state reads an attribute of its part: in the selector of the state, or of one
 * of its values. What stands in brackets may be about another element, as in
 * `:has([data-open])`, and does not count.
 */
export function readsAttribute(selectors: unknown, attribute: string): boolean {
  let text = JSON.stringify([selectors]);

  for (let before = ""; before !== text; ) {
    before = text;
    text = text.replace(/\([^()]*\)/gu, "");
  }

  return new RegExp(`\\[${attribute}[\\]=~|^$*]`, "iu").test(text);
}

/** Where the parts of a call find the states that they list. */
interface StateSource {
  readonly find: (name: string) => State | undefined;
  /** Ends the message about a state that `find` does not know. */
  readonly missing: string;
}

/**
 * Reads the states that a call gives to a part: those that it lists, then its local
 * ones. `present` holds the states that the part has already, which are left out. Two
 * states that can match one value of an attribute are an error.
 */
function readPartStates(
  subject: string,
  names: unknown,
  source: StateSource,
  localStates: ReadonlyMap<string, State>,
  present: ReadonlyMap<string, State>,
): ReadonlyMap<string, State> {
  if (!Array.isArray(names)) {
    throw new Error(
      `${subject} has the states ${describeValue(names)}. Write a list of names from the option states.`,
    );
  }

  const found = new Map<string, State>();
  const add = (state: State, name: string) => {
    const presentState = present.get(name);

    if (presentState !== undefined) {
      if (isSameState(state, presentState)) {
        return;
      }

      throw new Error(
        `${subject} gets the state ${JSON.stringify(name)}, but the block has another state of that name on it. Rename yours, or leave it out.`,
      );
    }

    for (const [otherName, other] of [...present, ...found]) {
      if (otherName !== name && canOverlap(state, other)) {
        // A state on a selector has one string, so it cannot stand in for one with a list of values.
        const advice = present.has(otherName) && !state.isChoice
          ? ` The block has ${JSON.stringify(otherName)} there: if you have published ${JSON.stringify(name)}, write it with a selector.`
          : "";

        throw new Error(
          `${subject} has the states ${JSON.stringify(otherName)} and ${JSON.stringify(name)}, which one value of ${state.attribute} may both match. Give each values that the other does not have, or remove one of them.${advice}`,
        );
      }
    }

    found.set(name, state);
  };

  for (const name of names as readonly string[]) {
    const state = source.find(name);

    if (state === undefined) {
      throw new Error(
        `${subject} lists the state ${describeValue(name)}, which ${source.missing}.`,
      );
    }

    if (localStates.has(name)) {
      throw new Error(
        `${subject} lists the state ${JSON.stringify(name)} and has a local state of that name.`,
      );
    }

    add(state, name);
  }

  localStates.forEach(add);
  return found;
}

/** The selectors of the states of a part. `write` puts the condition of a state into one. */
function buildSelectors(
  states: ReadonlyMap<string, State>,
  write: (condition: string) => string,
): BlockData {
  return Object.fromEntries(
    Array.from(states, ([name, { conditions, isChoice, values }]) => [
      name,
      isChoice
        ? Object.fromEntries([
            ["any", write(`:is(${conditions.join(", ")})`)],
            ...conditions.map((condition, index) => [values?.[index], write(condition)]),
          ])
        : write(conditions[0]),
    ]),
  );
}

/** A part handle that this version knows. */
interface PartHandle extends BlockData {
  readonly is: BlockData;
  readonly not: BlockData;
  readonly selector: string;
  readonly when: BlockData;
}

/** A part to put states on: its handle, and the states that it has. */
interface PartBase {
  readonly handle: PartHandle;
  readonly states: ReadonlyMap<string, State>;
}

/** What a call declares its parts for. */
interface PartsTarget {
  readonly block: string;
  /** Starts the messages. */
  readonly call: string;
  /** The part that the block has under a key; undefined for one that the call adds. */
  readonly findPart: (key: string) => PartBase | undefined;
  /** The keys of the parts of the block, by class in lower case. The call adds its own. */
  readonly keyByClassName: Map<string, string>;
  readonly states: StateSource;
}

/** A page in quirks mode does not tell the case of ASCII letters apart in a class. */
export function toLowerAscii(className: string): string {
  return className.replace(/[A-Z]/gu, (letter) => letter.toLowerCase());
}

/**
 * Reads the parts of a call and builds the handle of each. `added` and `placed` are
 * the declarations: of the parts that the call adds, and of those that the block has.
 */
function buildHandles(
  declaredParts: Readonly<Record<string, unknown>>,
  { block, call, findPart, keyByClassName, states: source }: PartsTarget,
): Readonly<Record<"added" | "handles" | "placed", BlockData>> {
  const added: [string, BlockData][] = [];
  const handles: [string, BlockData][] = [];
  const placed: [string, BlockData][] = [];

  for (const [key, declared] of Object.entries(declaredParts)) {
    if (!isPartKey(key)) {
      throw new Error(
        `${call} has the part key ${JSON.stringify(key)}. Write letters and digits, with a lowercase letter first and no two capitals before a lowercase letter, as in linkUrlText.`,
      );
    }

    const subject = `${call} part ${JSON.stringify(key)}`;
    const spec = readFields(subject, readObject(subject, declared), PART_KEYS);
    const {
      className = key === "root" ? block : `${block}__${toKebabCase(key)}`,
      states: names = [],
      localStates = {},
    } = spec;
    let part = findPart(key);
    const specs = part === undefined ? added : placed;

    if (part === undefined) {
      assertClassName(`${subject} has the class ${describeValue(className)}`, className);
      const lowercaseClassName = toLowerAscii(className);
      const otherKey = keyByClassName.get(lowercaseClassName);

      if (otherKey !== undefined) {
        throw new Error(
          `${call} parts ${JSON.stringify(otherKey)} and ${JSON.stringify(key)} both have the class ${className}. Rename one, or give it a className.`,
        );
      }

      keyByClassName.set(lowercaseClassName, key);
      part = {
        handle: {
          kind: PART_KIND,
          version: 1,
          block,
          key,
          className,
          selector: `.${className}`,
          is: {},
          not: {},
          when: {},
        },
        states: new Map(),
      };
    } else if (spec.className !== undefined) {
      throw new Error(
        `${subject} has a className, but the block ${JSON.stringify(block)} has that part already. Remove the className, or rename your part.`,
      );
    }

    const { handle } = part;
    const local = readStates(subject, 'key "localStates"', localStates);
    const states = readPartStates(subject, names, source, local, part.states);

    specs.push([
      key,
      (spec.localStates === undefined
        ? spec
        : { ...spec, localStates: publishStates(local) }) as BlockData,
    ]);
    handles.push([
      key,
      {
        ...handle,
        is: { ...handle.is, ...buildSelectors(states, (condition) => `&${condition}`) },
        not: { ...handle.not, ...buildSelectors(states, (condition) => `&:not(${condition})`) },
        when: {
          ...handle.when,
          ...buildSelectors(states, (condition) => `${handle.selector}${condition}`),
        },
      },
    ]);
  }

  return {
    added: Object.fromEntries(added),
    handles: Object.fromEntries(handles),
    placed: Object.fromEntries(placed),
  };
}

/** Reads the option `states`, the only one that both calls have. */
function readVocabulary(call: string, options: unknown): ReadonlyMap<string, State> {
  const { states = {} } = readFields(
    call,
    readObject(`${call} argument 3`, options),
    ["states"],
    "option",
  );

  return readStates(call, 'option "states"', states);
}

/**
 * Builds the value of `defineParts()`: the handle of each part, and under `$block`
 * the declaration, which other calls read. It is plain data and a pure function of
 * the arguments.
 */
export function buildParts(
  block: unknown,
  parts: unknown,
  options: unknown = {},
): BlockData {
  if (typeof block !== "string" || !LOWERCASE_NAME.test(block)) {
    throw new Error(
      `${DEFINE} got the block name ${describeValue(block)}. Write lowercase letters, digits and "-", with a letter first.`,
    );
  }

  const declaredParts = readObject(`${DEFINE} argument 2`, parts);
  const vocabulary = readVocabulary(DEFINE, options);
  const { added, handles } = buildHandles(declaredParts, {
    block,
    call: DEFINE,
    findPart: () => undefined,
    keyByClassName: new Map(),
    states: {
      find: (name) => vocabulary.get(name),
      missing: "the option states does not have",
    },
  });

  return {
    $block: {
      version: 1,
      name: block,
      states: publishStates(vocabulary),
      parts: added,
    },
    ...handles,
  };
}

/**
 * A published block. The handles, the declarations of the parts and the states are not
 * read yet, since a later version may have built them: a caller reads those that it uses.
 */
interface PublishedBlock {
  readonly handles: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly name: string;
  readonly parts: Readonly<Record<string, unknown>>;
  readonly states: Readonly<Record<string, unknown>>;
}

function createDifferenceError(subject: string, block: string, key: string): Error {
  return new Error(
    `${subject} differs from the block ${JSON.stringify(block)} at ${JSON.stringify(key)}. Pass the result of defineParts() as it is.`,
  );
}

/** Reads the value of `defineParts()`. `advice` ends the message about an extension. */
export function readPublishedBlock(
  subject: string,
  value: unknown,
  advice: string,
): PublishedBlock {
  if (isPlainObject(value) && value.$extension !== undefined) {
    throw new Error(
      `${subject} holds an extension. Pass the block alone, the result of defineParts(). ${advice}`,
    );
  }

  if (!isPlainObject(value) || !isPlainObject(value.$block)) {
    throw new Error(
      `${subject} is ${describeValue(value)}. Pass a block, the result of defineParts().`,
    );
  }

  const { $block: declaration, ...handles } = value as Record<string, Record<string, unknown>>;
  assertReadable(subject, "a block", declaration, BLOCK_KEYS);
  const { name, parts, states } = declaration as unknown as PublishedBlock;
  const wrongKey = Object.keys({ ...parts, ...handles }).find((key) => {
    const handle = handles[key];

    return (
      !Object.hasOwn(parts, key) ||
      !isPlainObject(handle) ||
      (handle.kind === PART_KIND && (handle.block !== name || handle.key !== key))
    );
  });

  if (wrongKey !== undefined) {
    throw wrongKey.startsWith("$")
      ? createUnreadableError(subject, "a block", `the field ${JSON.stringify(wrongKey)}`)
      : createDifferenceError(subject, name, wrongKey);
  }

  return { handles, name, parts, states };
}

/**
 * Builds the value of `extendParts()`: the handle of each part that it lists, and
 * under `$extension` the declaration. The strings of the block are copied, and those
 * of the states that the extension puts on a part are added to them.
 */
export function buildExtension(base: unknown, parts: unknown, options: unknown = {}): BlockData {
  const subject = `${EXTEND} argument 1`;
  const block = readPublishedBlock(
    subject,
    base,
    "For a state of a part that an extension has added, write its selector in the style.",
  );
  const declaredParts = readObject(`${EXTEND} argument 2`, parts);
  const vocabulary = readVocabulary(EXTEND, options);
  const readBlockState = (name: string, entry: unknown): State => {
    try {
      return readState(EXTEND, name, entry, true);
    } catch (cause) {
      throw createUnreadableError(
        subject,
        `the state ${JSON.stringify(name)}`,
        `the form ${JSON.stringify(entry)}`,
        { cause },
      );
    }
  };
  const blockStates = new Map(Object.entries(block.states));
  const findBlockState = (name: string) =>
    blockStates.has(name) ? readBlockState(name, blockStates.get(name)) : undefined;

  for (const [name, state] of vocabulary) {
    const blockState = findBlockState(name);

    if (blockState !== undefined && !isSameState(state, blockState)) {
      throw new Error(
        `${EXTEND} defines the state ${JSON.stringify(name)}, which the block ${JSON.stringify(block.name)} defines in another way. Give your state another name.`,
      );
    }
  }

  const findPart = (key: string): PartBase | undefined => {
    if (!Object.hasOwn(block.handles, key)) {
      if (key === "root") {
        throw new Error(
          `${EXTEND} adds the part "root", but only defineParts() declares it. Give your part another key.`,
        );
      }

      return undefined;
    }

    const noun = `the part ${JSON.stringify(key)}`;
    const handle = block.handles[key];
    const spec = block.parts[key];
    assertPartHandle(subject, noun, handle);
    const { localStates = {}, states: names = [] } = Object(spec) as Record<string, unknown>;

    if (!isPlainObject(spec) || !Array.isArray(names) || !isPlainObject(localStates)) {
      throw createUnreadableError(subject, noun, `the form ${JSON.stringify(spec)}`);
    }

    assertReadable(subject, noun, spec, PART_KEYS, handle.version);
    const entries = [
      ...(names as readonly string[]).map((name) => [name, blockStates.get(name)] as const),
      ...Object.entries(localStates),
    ];
    const states = new Map(entries.map(([name, entry]) => [name, readBlockState(name, entry)]));

    // A handle taken from an extension or from another version of the block has other states.
    if (String(Object.keys(handle.is as object).sort()) !== String([...states.keys()].sort())) {
      throw createDifferenceError(subject, block.name, key);
    }

    return { handle: handle as PartHandle, states };
  };
  const { added, handles, placed } = buildHandles(declaredParts, {
    block: block.name,
    call: EXTEND,
    findPart,
    keyByClassName: new Map(
      Object.entries(block.handles).flatMap(([key, { className }]) =>
        typeof className === "string" ? [[toLowerAscii(className), key]] : [],
      ),
    ),
    states: {
      find: (name) => findBlockState(name) ?? vocabulary.get(name),
      missing: "neither the option states nor the block has",
    },
  });

  return {
    $extension: {
      version: 1,
      block: block.name,
      states: publishStates(new Map([...vocabulary].filter(([name]) => !blockStates.has(name)))),
      parts: added,
      blockParts: placed,
    },
    ...handles,
  };
}

type Config = Readonly<Record<string, unknown>>;

/** By axis and value, the attributes that `variantAttributes()` gives. */
export type VariantAttributeTable = Readonly<
  Record<string, Readonly<Record<string, Readonly<Record<string, string>>>>>
>;

/** What the definition of a recipe holds of its option `variantAttributes`: nothing without it. */
export interface RecipeAttributes {
  readonly variantAttributes?: VariantAttributeTable;
}

/**
 * Reads the axes of a recipe over parts that declares `variantAttributes` for `carriers`,
 * the parts by key.
 *
 * Packages publish the table, and every 2.x runtime copies the attributes out of it. So it
 * holds what is written, and a later form of an attribute needs no new runtime. A value
 * that writes nothing has no entry.
 */
function readVariantAttributes(
  call: string,
  { variants }: Config,
  carriers: ReadonlyMap<string, Config>,
): RecipeAttributes {
  const axisByAttribute = new Map<string, string>();

  const table = Object.entries(Object(variants) as Config).flatMap(([axis, styles]) => {
    const values = Object.keys(Object(styles) as object);

    if (values.length === 0) {
      return [];
    }

    const isBoolean = values.every((value) => value === "true" || value === "false");
    const { attribute = "" } = readState(call, axis, isBoolean || values, false, "axis");
    const otherAxis = axisByAttribute.get(attribute);

    if (otherAxis !== undefined) {
      throw new Error(
        `${call} axes ${JSON.stringify(otherAxis)} and ${JSON.stringify(axis)} both write ${attribute}. Rename one.`,
      );
    }

    axisByAttribute.set(attribute, axis);

    for (const [key, { is }] of carriers) {
      const state = Object.entries(Object(is) as Config).find(([, selectors]) =>
        readsAttribute(selectors, attribute),
      );

      if (state !== undefined) {
        throw new Error(
          `${call} axis ${JSON.stringify(axis)} writes ${attribute}, which the state ${JSON.stringify(state[0])} of the part ${JSON.stringify(key)} has. Rename the axis or the state.`,
        );
      }
    }

    // The selector of `false` is that the attribute is not there, so `true` writes it in a
    // recipe that has only `false` too.
    const written = isBoolean ? [["true", ""]] : values.map((value) => [value, value]);
    return [
      [axis, Object.fromEntries(written.map(([value, text]) => [value, { [attribute]: text }]))],
    ];
  });

  return { variantAttributes: Object.fromEntries(table) as VariantAttributeTable };
}

/**
 * What the styling manifest says of a recipe over parts: those of `partClassNames`, by key.
 * Each selector is made of what the definition holds, so it matches what a part carries.
 */
export function describeRecipe(
  block: string,
  partClassNames: ReadonlyMap<string, string>,
  config: {
    readonly defaultVariants?: object;
    readonly variantAttributes?: unknown;
    readonly variants?: Readonly<Record<string, object>>;
  },
  { variantAttributes: table = {} }: RecipeAttributes = {},
): Extract<ManifestDeclaration, { readonly kind: "recipe" }> {
  const { defaultVariants = {}, variantAttributes: carriers, variants = {} } = config;
  const defaults = new Map<string, unknown>(Object.entries(defaultVariants));
  const attributes = Object.entries(table).map(
    ([axis, values]) => [axis, Object.keys(Object.values(values)[0])[0]] as const,
  );

  return {
    kind: "recipe",
    block,
    parts: Array.from(partClassNames, ([key, className]) => ({
      key,
      className,
      variantAttributes:
        carriers === true || (Array.isArray(carriers) && carriers.includes(key)) ? true : undefined,
    })),
    variants: Object.entries(variants).map(([axis, styles]) => {
      const values = Object.keys(styles);
      const written = Object.hasOwn(table, axis) ? table[axis] : {};
      const readSelector = (value: string): string | undefined => {
        const isWritten = Object.hasOwn(written, value);

        // `false` is that the attribute is not there. So it is where nothing is chosen and the
        // axis has no default, and the recipe gives no class of `false` there.
        if (!isWritten && !(Object.hasOwn(written, "true") && defaults.has(axis))) {
          return undefined;
        }

        const [[attribute, text]] = Object.entries(written[isWritten ? value : "true"]);
        const selector = text === "" ? `[${attribute}]` : `[${attribute}="${text}"]`;
        return isWritten ? selector : `:not(${selector})`;
      };

      return {
        axis,
        default: values.find((value) => value === String(defaults.get(axis))),
        values: values.map((value) => ({ value, selector: readSelector(value) })),
      };
    }),
    attributes: Object.fromEntries(attributes),
  };
}

/** A value that stands where a list of names may, with the names. */
function describeList(value: unknown): string {
  return Array.isArray(value) ? `[${value.map(describeValue).join(", ")}]` : describeValue(value);
}

/** The class of a published part, which stands first in what a recipe over the part returns. */
function readPartClassName(subject: string, noun: string, handle: Config): string {
  assertPartHandle(subject, noun, handle);
  const { className } = handle;

  if (typeof className !== "string") {
    throw createUnreadableError(subject, noun, `the class ${describeValue(className)}`);
  }

  return className;
}

/**
 * Stops at a default or a compound variant of a recipe over parts with a value that
 * `variants` does not have. For `true` and `false`, the other one of the two is enough.
 */
function checkChosenVariants(call: string, config: Config): void {
  const variants = Object(config.variants) as Config;
  const check = (place: string, axis: string, value: unknown): void => {
    const isAxis = Object.hasOwn(variants, axis);
    const known = Object.keys(isAxis ? (Object(variants[axis]) as object) : variants);
    const values = typeof value === "boolean" ? ["true", "false"] : [value];

    if (!isAxis || !known.some((key) => values.includes(key))) {
      throw new Error(
        `${call} ${place} has ${axis}: ${describeValue(value)}, which variants does not have. Known ${isAxis ? "values" : "axes"}: ${known.join(", ") || "none"}.`,
      );
    }
  };

  for (const [axis, value] of Object.entries(Object(config.defaultVariants) as Config)) {
    check("defaultVariants", axis, value);
  }

  for (const [index, entry] of Object.entries(Object(config.compoundVariants) as Config)) {
    for (const [axis, value] of Object.entries(Object(entry) as Config)) {
      // An unknown axis has an error of its own.
      if (axis !== "css" && Object.hasOwn(variants, axis)) {
        check(`compound variant #${index}`, axis, value);
      }
    }
  }
}

/** Checks the keys of the config of `recipe()`, and reads its part if it has one. */
export function readRecipePart(source: object): {
  readonly attributes?: RecipeAttributes;
  readonly partClassName?: string;
} {
  const call = "dx-styles recipe()";
  const config = readConfig(source);
  readFields(call, config, ["part", ...RECIPE_KEYS]);
  const { part, variantAttributes: option } = config;

  if (!Object.hasOwn(config, "part")) {
    if (option !== undefined) {
      throw new Error(
        `${call} key "variantAttributes" needs "part", a part, such as select.trigger.`,
      );
    }

    return {};
  }

  const subject = `${call} key "part"`;

  if (!isPlainObject(part) || typeof part.kind !== "string") {
    throw new Error(
      `${subject} holds ${describeValue(part)}, which is not a part handle. Write a part, such as select.trigger.`,
    );
  }

  const partClassName = readPartClassName(subject, "a part handle", part);
  checkChosenVariants(call, config);

  if (option === undefined) {
    return { partClassName };
  }

  if (option !== true) {
    throw new Error(
      `${call} key "variantAttributes" is ${describeList(option)}. Write true, for the part of the recipe.`,
    );
  }

  return {
    attributes: readVariantAttributes(call, config, new Map([[part.key as string, part]])),
    partClassName,
  };
}

/**
 * Checks the keys of the config of `slotRecipe()`. Gives its slots, which start with the
 * parts of a block if it has one, and the class of each part.
 */
export function readRecipeSlots(source: object): {
  readonly attributes?: RecipeAttributes;
  readonly partClassNames?: ReadonlyMap<string, string>;
  readonly slots: readonly string[];
} {
  const call = "dx-styles slotRecipe()";
  const config = readConfig(source);
  readFields(call, config, ["parts", "slots", ...RECIPE_KEYS]);

  const subject = `${call} key "parts"`;
  const block = Object.hasOwn(config, "parts")
    ? readPublishedBlock(
        subject,
        config.parts,
        "For a part that the extension adds, write recipe({ part }).",
      )
    : undefined;
  const { slots = block && [], variantAttributes: option } = config;

  if (!Array.isArray(slots) || !slots.every((slot) => typeof slot === "string")) {
    throw new Error(
      `${call} key "slots" is ${describeList(slots)}. Write a list of names. A block, the result of defineParts(), goes into "parts".`,
    );
  }

  if (block === undefined) {
    if (option !== undefined) {
      throw new Error(
        `${call} key "variantAttributes" needs "parts", the result of defineParts().`,
      );
    }

    return { slots };
  }

  const partClassNames = new Map(
    Object.keys(block.parts).map((key) => [
      key,
      readPartClassName(subject, `the part ${JSON.stringify(key)}`, block.handles[key]),
    ]),
  );
  const partSlot = slots.find((slot) => partClassNames.has(slot));

  if (partSlot !== undefined) {
    throw new Error(
      `${call} has the slot ${JSON.stringify(partSlot)}, which is a part of the block ${JSON.stringify(block.name)}. Rename the slot, or leave it out.`,
    );
  }

  checkChosenVariants(call, config);
  const read = { partClassNames, slots: [...partClassNames.keys(), ...slots] };

  if (option === undefined) {
    return read;
  }

  const keys = [...partClassNames.keys()];

  if (
    !Array.isArray(option) ||
    option.length === 0 ||
    !option.every((key) => keys.includes(key as string))
  ) {
    throw new Error(
      `${call} key "variantAttributes" is ${describeList(option)}. Write a list of parts of the block, such as ${JSON.stringify(keys.slice(0, 1))}. Its parts: ${keys.join(", ") || "none"}.`,
    );
  }

  const carriers = new Map((option as readonly string[]).map((key) => [key, block.handles[key]]));
  return { ...read, attributes: readVariantAttributes(call, config, carriers) };
}
