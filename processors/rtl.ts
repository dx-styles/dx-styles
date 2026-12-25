/**
 * `$rtl`: writes the physical sides of a style under their flow-relative names.
 *
 * In horizontal left-to-right text `left` and `inset-inline-start` are one side,
 * so nothing changes there; in right-to-left the browser puts that side on the
 * right. The declaration stays in its rule and at its place, but for a top or a
 * bottom that comes before it (`placeBlockSides`), and no other rule is written,
 * so what wins in left-to-right wins in right-to-left too.
 */
import {
  isStyleHandle,
  isStyleLeafArray,
  isStyleObject,
  isStylePrimitive,
  type StyleEntry,
  type StyleObject,
  type StylePrimitive,
} from "../style-primitives.js";
import {
  isNonElementAtRule,
  isRtlAncestorKey,
  normalizeSelector,
  readGlobalItem,
  type RtlState,
  splitSelectorItems,
  stripLiterals,
} from "./cascade.js";
import { hyphenateCssProperty, toCSS } from "./serialization.js";

const RTL_MARKER = "$rtl";
const NOFLIP_MARKER = "$noflip";
const GLOBAL_BLOCK_KEY = ":global()";
const RTL_ELEMENT_KEY = "&:dir(rtl)";

/** The sides that `$rtl` writes, and their flow-relative names. */
export const LOGICAL_SIDES: ReadonlyMap<string, string> = new Map([
  ["left", "insetInlineStart"],
  ["right", "insetInlineEnd"],
  ["marginLeft", "marginInlineStart"],
  ["marginRight", "marginInlineEnd"],
  ["paddingLeft", "paddingInlineStart"],
  ["paddingRight", "paddingInlineEnd"],
]);

/** The values of `textAlign` that `$rtl` writes. */
export const LOGICAL_ALIGNMENTS: ReadonlyMap<string, string> = new Map([
  ["left", "start"],
  ["right", "end"],
]);

const NO_RTL: RtlState = { disabled: true, enabled: false };

export function isRtlMarkerKey(key: string): boolean {
  return key === RTL_MARKER || key === NOFLIP_MARKER;
}

/** The `$rtl` state of a style object below a parent of the given state. */
export function nextRtlState(style: StyleObject, inherited: RtlState): RtlState {
  const disabled = inherited.disabled || style[NOFLIP_MARKER] === true;

  return {
    disabled,
    enabled: !disabled && (inherited.enabled || style[RTL_MARKER] === true),
  };
}

const ALIGNMENT = /^(left|right)(\s*!\s*important)?$/iu;

function toLogicalAlignment(value: StylePrimitive): StylePrimitive {
  const match = ALIGNMENT.exec(stripLiterals(String(value)).trim());
  const logical = match === null ? undefined : LOGICAL_ALIGNMENTS.get(match[1].toLowerCase());
  return logical === undefined ? value : `${logical}${match?.[2] ?? ""}`;
}

/** Whether `$rtl` writes this declaration under another name or with another value. */
export function isWrittenByRtl(key: string, value: StyleEntry): boolean {
  const values = isStylePrimitive(value) ? [value] : isStyleLeafArray(value) ? value : [];

  return key === "textAlign"
    ? values.some((item) => toLogicalAlignment(item) !== item)
    : values.length > 0 && LOGICAL_SIDES.has(key);
}

/**
 * Whether a key holds what the author wrote for right-to-left, which keeps its
 * sides: `:dir(rtl) &`, or `&:dir(rtl)`, also right before a pseudo-element.
 */
function isAuthoredRtlKey(key: string): boolean {
  return splitSelectorItems(key).every(
    (item) =>
      isRtlAncestorKey(item) ||
      /^&:dir\(rtl\)(?:$|::|:(?:after|before|first-letter|first-line))/u.test(
        normalizeSelector(item),
      ),
  );
}

/** Whether a selector is `& :global(<selector>)`, whatever stands before or after it: WyW drops the keys nested in it. */
function dropsNestedKeys(selector: string): boolean {
  const global = readGlobalItem(selector);
  return global !== null && /&\s+$/u.test(stripLiterals(global.before));
}

interface StylePart {
  /** Whether the part stands in a `&:dir(rtl)` key. */
  readonly isAuthoredRtl: boolean;
  readonly style: StyleObject;
}

/**
 * Cuts a style at the `&:dir(rtl)` keys that `$rtl` or `$noflip` holds for, at any depth.
 * The declarations of a level go first, where stylis puts them, and its keys keep their order.
 */
function cutAuthoredRtl(style: StyleObject, inherited: RtlState): readonly StylePart[] {
  const rtl = nextRtlState(style, inherited);
  const entries = Object.entries(style);
  const markers = Object.fromEntries(entries.filter(([key]) => isRtlMarkerKey(key)));
  const parts: StylePart[] = [
    { isAuthoredRtl: false, style: Object.fromEntries(entries.filter(([, value]) => !isStyleObject(value))) },
  ];

  for (const [key, value] of entries) {
    if (!isStyleObject(value)) {
      continue;
    }

    if ((rtl.enabled || rtl.disabled) && normalizeSelector(key) === RTL_ELEMENT_KEY) {
      parts.push({ isAuthoredRtl: true, style: value });
      continue;
    }

    for (const part of cutAuthoredRtl(value, rtl)) {
      const last = parts[parts.length - 1];

      if (part.isAuthoredRtl) {
        parts.push({ ...part, style: { [key]: part.style } });
      } else if (last.isAuthoredRtl) {
        parts.push({ ...part, style: { ...markers, [key]: part.style } });
      } else {
        parts[parts.length - 1] = { ...last, style: { ...last.style, [key]: part.style } };
      }
    }
  }

  return parts;
}

/** The top and the bottom of the families whose shorthand a minifier joins with them. */
const BLOCK_SIDE = /^(margin|padding)(?:-bottom|-top|Bottom|Top)$/u;

/** Whether a property sets the top or the bottom of the family. */
const setsBlockSide = (name: string, family: string) =>
  new RegExp(
    `^(?:all$|(?:-?webkit-?)?${family}(?:$|-?(?:after|before|block|bottom|top)))`,
    "iu",
  ).test(name);

/** The properties of a style entry, those of nested keys included. */
function readPropertyNames(key: string, value: StyleEntry): readonly string[] {
  return isStyleObject(value)
    ? Object.entries(value).flatMap(([name, entry]) => readPropertyNames(name, entry))
    : [key];
}

/**
 * The entries of a style with `$rtl`, a `paddingTop` or `paddingBottom` that follows a side of
 * `$rtl` before that side, and the same for margins. cssnano before 9, which the minimizers of
 * webpack and Next.js run, joins `padding: 8px` and a later `padding-top` at the place of the
 * latter, so that a `padding-inline-start` between them loses. In horizontal writing the two never
 * set one side of an element, so a browser gives the same in both orders.
 */
function placeBlockSides(style: StyleObject): readonly (readonly [string, StyleEntry])[] {
  const placed: (readonly [string, StyleEntry])[] = [];

  for (const entry of Object.entries(style)) {
    const family = BLOCK_SIDE.exec(entry[0])?.[1];
    let place = -1;

    if (family !== undefined) {
      const last = placed.findLastIndex(([key, value]) =>
        readPropertyNames(key, value).some((name) => setsBlockSide(name, family)),
      );
      place = placed.findIndex(
        ([key, value], index) =>
          index > last && key.startsWith(family) && isWrittenByRtl(key, value),
      );
    }

    placed.splice(place === -1 ? placed.length : place, 0, entry);
  }

  return placed;
}

const capitalize = (name: string) => `${name.charAt(0).toUpperCase()}${name.slice(1)}`;

/**
 * The name of a side in the text for the atomizer, which has to tell a side that
 * `$rtl` writes from one that the author wrote: `$rtlLeft`, in CSS `$rtl-left`.
 */
function markRtlSide(side: string): string {
  return `${RTL_MARKER}${capitalize(side)}`;
}

interface MarkedSide {
  /** The property to write: `inset-inline-start`. */
  readonly property: string;
  /** The side that the author wrote: `left`. */
  readonly side: string;
}

const MARKED_SIDES: ReadonlyMap<string, MarkedSide> = new Map(
  [...LOGICAL_SIDES].map(([side, property]) => [
    hyphenateCssProperty(markRtlSide(side)),
    { property: hyphenateCssProperty(property), side: hyphenateCssProperty(side) },
  ]),
);

/** What a CSS property that `markRtlSide` named stands for, or null for any other. */
export function readMarkedSide(property: string): MarkedSide | null {
  return MARKED_SIDES.get(property) ?? null;
}

interface Level {
  readonly forAtoms: boolean;
  /** Whether a `":global()"` block is above, where WyW drops what stands before `&`. */
  readonly inGlobalBlock: boolean;
  readonly rtl: RtlState;
}

function levelToCSS(style: StyleObject, level: Level): string {
  const rtl = nextRtlState(style, level.rtl);
  // An atom is a rule of its own, so there a minifier has nothing to join.
  const entries = rtl.enabled && !level.forAtoms ? placeBlockSides(style) : Object.entries(style);
  // stylis writes the declarations of a level before its nested keys. A build without stylis writes
  // this text, where a declaration after a nested key would win over it.
  const declarations = entries.filter(([, value]) => !isStyleObject(value));
  const nestedKeys = entries.filter(([, value]) => isStyleObject(value));

  return [...declarations, ...nestedKeys]
    .map(([key, value]) => {
      if (isRtlMarkerKey(key) || value === undefined || value === null || value === false) {
        return "";
      }

      if (value === true) {
        throw new Error(
          `dx-styles style property "${key}" cannot be true; only ${RTL_MARKER} and ${NOFLIP_MARKER} use boolean markers.`,
        );
      }

      if (isStyleHandle(value)) {
        throw new Error(
          `dx-styles style property "${key}" cannot reference a style handle; compose handles with css(handle, { ... }) instead.`,
        );
      }

      if (Array.isArray(value) && !isStyleLeafArray(value)) {
        throw new Error(`dx-styles style property "${key}" cannot use non-primitive array values.`);
      }

      if (isStyleObject(value)) {
        const nested = {
          ...level,
          inGlobalBlock: level.inGlobalBlock || key.trim() === GLOBAL_BLOCK_KEY,
          rtl: isAuthoredRtlKey(key) || isNonElementAtRule(key) ? NO_RTL : rtl,
        };

        const items = splitSelectorItems(key);

        if (items.some(dropsNestedKeys)) {
          return cutAuthoredRtl(value, rtl)
            .map(({ isAuthoredRtl, style: part }) => {
              const css = levelToCSS(part, isAuthoredRtl ? { ...nested, rtl: NO_RTL } : nested);
              return isAuthoredRtl
                ? items
                    .map((item) => (dropsNestedKeys(item) ? [RTL_ELEMENT_KEY, item] : [item, RTL_ELEMENT_KEY]))
                    .map(([outer, inner]) => `${outer}{${inner}{${css}}}`)
                    .join("")
                : `${key}{${css}}`;
            })
            .join("");
        }

        const isLostCondition = rtl.enabled && level.inGlobalBlock && isRtlAncestorKey(key);
        return `${isLostCondition ? RTL_ELEMENT_KEY : key}{${levelToCSS(value, nested)}}`;
      }

      if (!isStylePrimitive(value) && !isStyleLeafArray(value)) {
        throw new Error(
          `dx-styles style property "${key}" must be a primitive, primitive array, or nested style object.`,
        );
      }

      if (!rtl.enabled || !isWrittenByRtl(key, value)) {
        return toCSS({ [key]: value });
      }

      return key === "textAlign"
        ? toCSS({
            [key]: isStylePrimitive(value)
              ? toLogicalAlignment(value)
              : value.map(toLogicalAlignment),
          })
        : toCSS({ [level.forAtoms ? markRtlSide(key) : (LOGICAL_SIDES.get(key) ?? key)]: value });
    })
    .join("");
}

/** The CSS text of a style, or, `forAtoms`, the text for the atomizer, with the sides that `markRtlSide` names. */
export function toCSSStyle(style: StyleObject, { forAtoms = false } = {}): string {
  return levelToCSS(style, {
    forAtoms,
    inGlobalBlock: false,
    rtl: { disabled: false, enabled: false },
  });
}

// The build does not know what a `var()` holds, so it counts as vertical, and as a direction.
const VERTICAL_WRITING_MODE = /\b(?:vertical|sideways)-(?:lr|rl)\b|^\s*tb\b|\bvar\(/iu;
const OWN_DIRECTION = /\b(?:initial|ltr|rtl)\b|\bvar\(/iu;
const WRITING_MODE_PROPERTY = /writing-?mode$/iu;
const FIRST_LETTER = /:first-letter/iu;

/** A declaration that `$rtl` writes, in quotes for a message: `"paddingLeft"`, `"paddingInlineStart"`. */
export interface WrittenDeclaration {
  readonly authored: string;
  readonly logical: string;
}

/** What decides whether `$rtl` may write the sides of a style, the first of each at any level. */
export interface FlowFacts {
  alignment?: WrittenDeclaration;
  /** A `direction` other than that of the parent: `rtl`. */
  direction?: string;
  /** A padding of `::first-letter`, where Chromium does not read the flow-relative names. */
  firstLetterPadding?: WrittenDeclaration;
  side?: WrittenDeclaration;
  /** A `writing-mode` that is vertical or unknown: `vertical-rl`, `var(--acme-mode)`. */
  vertical?: string;
}

const readText = (value: StyleEntry, pattern: RegExp): string | undefined =>
  (Array.isArray(value) ? value : [value])
    .map(String)
    .find((item) => pattern.test(stripLiterals(item).trim()));

function readWrittenDeclaration(key: string, value: StyleEntry): WrittenDeclaration {
  const side = LOGICAL_SIDES.get(key);

  if (side !== undefined) {
    return { authored: `"${key}"`, logical: `"${side}"` };
  }

  const alignment = readText(value, ALIGNMENT) ?? "";
  return {
    authored: `"${key}: ${alignment}"`,
    logical: `"${key}: ${toLogicalAlignment(alignment)}"`,
  };
}

/**
 * In vertical writing the inline start is the top or the bottom, and with a `direction` of its own
 * an element does not follow the page, in left-to-right too, so the build has to know these facts
 * of a style. A key for a child counts like the others: both properties are inherited.
 */
export function readFlowFacts(
  style: StyleObject,
  facts: FlowFacts = {},
  inherited: RtlState = { disabled: false, enabled: false },
  isFirstLetter = false,
): FlowFacts {
  const rtl = nextRtlState(style, inherited);

  for (const [key, value] of Object.entries(style)) {
    if (isStyleObject(value)) {
      const keepsSides = isAuthoredRtlKey(key) || isNonElementAtRule(key);
      readFlowFacts(
        value,
        facts,
        keepsSides ? NO_RTL : rtl,
        isFirstLetter || FIRST_LETTER.test(stripLiterals(key)),
      );
    } else if (rtl.enabled && isWrittenByRtl(key, value)) {
      const name = key === "textAlign" ? "alignment" : "side";
      facts[name] ??= readWrittenDeclaration(key, value);

      if (isFirstLetter && key.startsWith("padding")) {
        facts.firstLetterPadding ??= readWrittenDeclaration(key, value);
      }
    } else if (WRITING_MODE_PROPERTY.test(key) && !key.startsWith("--")) {
      facts.vertical ??= readText(value, VERTICAL_WRITING_MODE);
    } else if (key === "direction") {
      facts.direction ??= readText(value, OWN_DIRECTION);
    }
  }

  return facts;
}
