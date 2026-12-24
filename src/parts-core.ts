import { describeValue, isNameCharacter, isPlainObject, toKebabCase } from "./contract-core.js";
import { assertClassName } from "./theme-core.js";

/**
 * The module of `defineParts()`: the checks of a component's parts and states,
 * and the value that the call gives.
 *
 * The build of the processors (`tsconfig.wyw.json`) and the build of `dist/`
 * both compile this one file, so a build and a page without the plugin get one
 * value and one message.
 *
 * Later versions read the value out of published packages, so its fields and the
 * form of its strings stay as they are for all of 2.x.
 */

const CALL = "dx-styles defineParts()";
const LOWERCASE_NAME = /^[a-z][a-z0-9-]*$/u;
const PART_KEYS: readonly string[] = ["className", "states", "localStates"];
const STATE_KEYS: readonly string[] = ["attribute", "value", "values", "selector"];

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

/** An entry of the vocabulary, read. */
interface State {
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
    throw new Error(`${CALL} ${subject} is ${describeValue(value)}. Write an object.`);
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

/** `owner` starts the messages: the call, or the part that has a local state. */
function readState(owner: string, name: string, entry: unknown): State {
  if (!isPartKey(name) && !LOWERCASE_NAME.test(name)) {
    throw new Error(
      `${owner} has the state name ${JSON.stringify(name)}. Write it as a part key, such as linkUrlText, or with lowercase letters, digits and "-", a letter first.`,
    );
  }

  const subject = `${owner} state ${JSON.stringify(name)}`;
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

    if (typeof selector === "string" && /\[object |\.undefined(?![-\w])/u.test(selector)) {
      throw new Error(
        `${subject} has the selector ${describeValue(selector)}, which holds an object or undefined. Write each class as text, not as the result of css() or a class of a CSS module, and after a state with a list of values write one of them or "any".`,
      );
    }

    if (
      typeof selector !== "string" ||
      Object.keys(fields).length > 1 ||
      !isStateSelector(selector)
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
    !LOWERCASE_NAME.test(attribute) ||
    (value !== undefined && fields.values !== undefined) ||
    (values !== null && (!Array.isArray(values) || values.length === 0))
  ) {
    throw new Error(
      `${subject} is none of the forms of a state. Write true, a list of values, { attribute }, { value }, { values } or { selector }. An attribute may stand beside value or values. A list has a value, and an attribute is lowercase letters, digits and "-", with a letter first.`,
    );
  }

  if (values === null && attribute.startsWith("aria-")) {
    throw new Error(
      `${subject} is the presence of ${attribute}, which may be there with the value "false". Give it a value, or write { selector: "[${attribute}]" }.`,
    );
  }

  for (const item of (values ?? []) as readonly unknown[]) {
    if (typeof item !== "string" || WRONG_VALUE.test(item) || UNSAFE.test(item)) {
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
function readStates(owner: string, subject: string, states: unknown): ReadonlyMap<string, State> {
  return new Map(
    Object.entries(readObject(subject, states)).map(([name, entry]) => [
      name,
      readState(owner, name, entry),
    ]),
  );
}

/** The states as a block publishes them. */
function publishStates(states: ReadonlyMap<string, State>): BlockData {
  return Object.fromEntries(Array.from(states, ([name, { entry }]) => [name, entry]));
}

/** Whether one value of an attribute can match both states. */
function canOverlap(state: State, other: State): boolean {
  const { attribute, values } = state;

  return (
    attribute !== undefined &&
    attribute === other.attribute &&
    (values === null || values.some((value) => other.values?.includes(value) ?? true))
  );
}

/**
 * Reads the states that a part lists, and puts its local ones after them. Two states
 * that can match one value of an attribute are an error.
 */
function readPartStates(
  subject: string,
  names: unknown,
  vocabulary: ReadonlyMap<unknown, State>,
  localStates: ReadonlyMap<string, State>,
): ReadonlyMap<string, State> {
  if (!Array.isArray(names)) {
    throw new Error(
      `${subject} has the states ${describeValue(names)}. Write a list of names from the option states.`,
    );
  }

  const found = new Map<string, State>();
  const add = (state: State, name: string) => {
    for (const [otherName, other] of found) {
      if (otherName !== name && canOverlap(state, other)) {
        throw new Error(
          `${subject} has the states ${JSON.stringify(otherName)} and ${JSON.stringify(name)}, which one value of ${state.attribute} may both match. Give each values that the other does not have, or remove one of them.`,
        );
      }
    }

    found.set(name, state);
  };

  for (const name of names as readonly string[]) {
    const state = vocabulary.get(name);

    if (state === undefined) {
      throw new Error(
        `${subject} lists the state ${describeValue(name)}, which the option states does not have.`,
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
      `${CALL} got the block name ${describeValue(block)}. Write lowercase letters, digits and "-", with a letter first.`,
    );
  }

  const declaredParts = readObject("argument 2", parts);
  const { states = {} } = readFields(CALL, readObject("argument 3", options), ["states"], "option");
  const vocabulary = readStates(CALL, 'option "states"', states);
  const keyByClassName = new Map<string, string>();
  const handles: [string, BlockData][] = [];
  const specs: [string, BlockData][] = [];

  for (const [key, declared] of Object.entries(declaredParts)) {
    if (!isPartKey(key)) {
      throw new Error(
        `${CALL} has the part key ${JSON.stringify(key)}. Write letters and digits, with a lowercase letter first and no two capitals before a lowercase letter, as in linkUrlText.`,
      );
    }

    const name = `part ${JSON.stringify(key)}`;
    const subject = `${CALL} ${name}`;
    const spec = readFields(subject, readObject(name, declared), PART_KEYS);
    const {
      className = key === "root" ? block : `${block}__${toKebabCase(key)}`,
      states: names = [],
      localStates = {},
    } = spec;
    assertClassName(`${subject} has the class ${describeValue(className)}`, className);

    // A page in quirks mode does not tell the case of ASCII letters apart in a class.
    const lowercaseClassName = className.replace(/[A-Z]/gu, (letter) => letter.toLowerCase());
    const otherKey = keyByClassName.get(lowercaseClassName);

    if (otherKey !== undefined) {
      throw new Error(
        `${CALL} parts ${JSON.stringify(otherKey)} and ${JSON.stringify(key)} both have the class ${className}. Rename one, or give it a className.`,
      );
    }

    keyByClassName.set(lowercaseClassName, key);

    const local = readStates(subject, `${name} key "localStates"`, localStates);
    const partStates = readPartStates(subject, names, vocabulary, local);
    const selector = `.${className}`;

    specs.push([
      key,
      (spec.localStates === undefined
        ? spec
        : { ...spec, localStates: publishStates(local) }) as BlockData,
    ]);
    handles.push([
      key,
      {
        kind: "dx-styles/part",
        version: 1,
        block,
        key,
        className,
        selector,
        is: buildSelectors(partStates, (condition) => `&${condition}`),
        not: buildSelectors(partStates, (condition) => `&:not(${condition})`),
        when: buildSelectors(partStates, (condition) => `${selector}${condition}`),
      },
    ]);
  }

  return {
    $block: {
      version: 1,
      name: block,
      states: publishStates(vocabulary),
      parts: Object.fromEntries(specs),
    },
    ...Object.fromEntries(handles),
  };
}
