import {
  type BaseProcessor,
  type CallParam,
  type ProcessorParams,
  type ValueCache,
} from "@wyw-in-js/processor-utils";
import { type ExpressionValue, type ICSSRule, ValueType } from "@wyw-in-js/shared";
import { dirname, isAbsolute, relative, resolve } from "node:path";

import {
  cloneStyleObject,
  createStyleHandleRegistry,
  DX_STYLES_DESCRIPTOR_KEY,
  hasCssDescriptorMarker,
  hashString,
  isPlainObject,
  isStyleLeafArray,
  isStyleObject,
  isStylePrimitive,
  readCssDescriptorStyle,
  readStyleHandleClassName,
  stableStringify,
  type STYLE_HANDLE_DESCRIPTOR_KIND,
  type StyleEntry,
  type StyleObject,
  type StylePrimitive,
} from "../style-primitives.js";
import { ATOM_CLASS_NAME_PATTERN, composeAtomicClassNames } from "../src/style-handle-contract.js";
import {
  type DxStylesExplainArtifactName,
  type DxStylesExplainEntry,
  type DxStylesExplainPayload,
} from "./explain-schema.js";
import {
  atomizeStyle,
  type AtomizedStyle,
  readRegisteredAtomDeclarations,
} from "./atomic.js";
import { type CascadePart, checkAtomicCascade } from "./atomic-cascade.js";
import { toCSS } from "./serialization.js";
import {
  type CascadeConfig,
  type CascadeRole,
  cascadeStatement,
  checkCascadeStyleKeys,
  isCssLayerName,
  isNonElementAtRule,
  parseCascadeOption,
  readGlobalItem,
  roleLayer,
} from "./cascade.js";
import { resolveCascadeAfter } from "./cascade-after.js";
import { DxStylesBaseProcessor } from "./default-salt.js";

export {
  buildTokenContract,
  createRuntimeClassName,
  flattenContractAssignments,
  isPlainObject,
  mergeStyleObjects,
  stableStringify,
} from "../style-primitives.js";

export type { StyleObject };
export type { TokenContractObject } from "../style-primitives.js";

type SourceLocation = {
  readonly start?: ICSSRule["start"];
} | null;

export const DX_STYLES_EXPLAIN_ARTIFACT: DxStylesExplainArtifactName = "dx-styles:explain";
const RTL_MARKER = "$rtl";
const NOFLIP_MARKER = "$noflip";
const RTL_SELECTOR = ":dir(rtl) &";
const extractedStyleHandleRegistry = createStyleHandleRegistry();

function setRecordEntry(record: object, key: string, value: unknown): void {
  Object.defineProperty(record, key, {
    configurable: true,
    enumerable: true,
    value,
    writable: true,
  });
}

interface CssDescriptorValue {
  readonly [DX_STYLES_DESCRIPTOR_KEY]: {
    readonly className: string;
    readonly classNameRefs?: readonly string[];
    readonly kind: "css";
    readonly style: StyleObject;
  };
}

interface StyleHandleValue {
  readonly [DX_STYLES_DESCRIPTOR_KEY]: {
    readonly className: string;
    readonly kind: typeof STYLE_HANDLE_DESCRIPTOR_KIND;
  };
}

interface ThemeDescriptorValue {
  readonly [DX_STYLES_DESCRIPTOR_KEY]: {
    readonly kind: "theme";
  };
}

interface LooseCompoundVariant {
  readonly css?: unknown;
  readonly [key: string]: unknown;
}

interface LooseRecipeConfig {
  readonly base?: unknown;
  readonly compoundVariants?: readonly LooseCompoundVariant[];
  readonly defaultVariants?: Readonly<Record<string, boolean | string>>;
  readonly variants?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}

interface LooseSlotRecipeConfig {
  readonly slots: readonly string[];
  readonly base?: Readonly<Record<string, unknown>>;
  readonly compoundVariants?: readonly LooseCompoundVariant[];
  readonly defaultVariants?: Readonly<Record<string, boolean | string>>;
  readonly variants?: Readonly<
    Record<string, Readonly<Record<string, Readonly<Record<string, unknown>>>>>
  >;
}

interface RuntimeRecipeCompoundVariant {
  readonly className: string;
  readonly matches: Record<string, string>;
}

interface RuntimeRecipeDefinition {
  readonly baseClassName?: string;
  readonly compoundVariants: readonly RuntimeRecipeCompoundVariant[];
  readonly defaultVariants: Record<string, string>;
  readonly variantOrder: readonly string[];
  readonly variants: Record<string, Record<string, string>>;
}

interface RuntimeSlotRecipeCompoundVariant {
  readonly classNames: Record<string, string>;
  readonly matches: Record<string, string>;
}

interface RuntimeSlotRecipeDefinition {
  readonly baseClassNames: Record<string, string>;
  readonly compoundVariants: readonly RuntimeSlotRecipeCompoundVariant[];
  readonly defaultVariants: Record<string, string>;
  readonly slots: readonly string[];
  readonly variantOrder: readonly string[];
  readonly variants: Record<string, Record<string, Record<string, string>>>;
}

export type DxStylesExplainArtifact = [
  name: typeof DX_STYLES_EXPLAIN_ARTIFACT,
  data: DxStylesExplainPayload,
];

export type { DxStylesExplainEntry } from "./explain-schema.js";

export function isCssDescriptor(value: unknown): value is CssDescriptorValue {
  return readCssDescriptorStyle(value) !== null && readCssDescriptorClassName(value) !== null;
}

function isStyleHandle(value: unknown): value is StyleHandleValue {
  return readStyleHandleClassName(value) !== null;
}

function readCssDescriptorClassName(value: unknown): null | string {
  if (!isPlainObject(value)) {
    return null;
  }

  const descriptor = value[DX_STYLES_DESCRIPTOR_KEY];
  if (
    !isPlainObject(descriptor) ||
    descriptor.kind !== "css" ||
    typeof descriptor.className !== "string"
  ) {
    return null;
  }

  return descriptor.className;
}

export function isThemeDescriptor(value: unknown): value is ThemeDescriptorValue {
  if (!isPlainObject(value)) {
    return false;
  }

  const descriptor = value[DX_STYLES_DESCRIPTOR_KEY];
  return isPlainObject(descriptor) && descriptor.kind === "theme";
}

export function registerExtractedStyle(className: string, style: StyleObject): void {
  extractedStyleHandleRegistry.registerStyle(className, cloneStyleObject(style));
}

export function normalizeStyleParts(parts: readonly unknown[]): StyleObject {
  return extractedStyleHandleRegistry.normalizeStyleParts(parts);
}

function hasDefinedStylePart(part: unknown): boolean {
  return part !== undefined && part !== null && part !== false;
}

const logicalPropertySuggestions = new Map<string, string>([
  ["left", "insetInlineStart"],
  ["right", "insetInlineEnd"],
  ["marginLeft", "marginInlineStart"],
  ["marginRight", "marginInlineEnd"],
  ["paddingLeft", "paddingInlineStart"],
  ["paddingRight", "paddingInlineEnd"],
  ["borderLeft", "borderInlineStart"],
  ["borderRight", "borderInlineEnd"],
  ["borderLeftColor", "borderInlineStartColor"],
  ["borderRightColor", "borderInlineEndColor"],
  ["borderLeftStyle", "borderInlineStartStyle"],
  ["borderRightStyle", "borderInlineEndStyle"],
  ["borderLeftWidth", "borderInlineStartWidth"],
  ["borderRightWidth", "borderInlineEndWidth"],
]);

const logicalValueSuggestions = new Map<string, ReadonlyMap<string, string>>([
  [
    "float",
    new Map([
      ["left", "inline-start"],
      ["right", "inline-end"],
    ]),
  ],
  [
    "textAlign",
    new Map([
      ["left", "start"],
      ["right", "end"],
    ]),
  ],
]);

interface RtlTransformState {
  readonly disabled: boolean;
  readonly enabled: boolean;
}

interface RtlPropertyPair {
  readonly left: string;
  readonly resetValue: StylePrimitive;
  readonly right: string;
}

const rtlPropertyPairs: readonly RtlPropertyPair[] = [
  { left: "left", resetValue: "auto", right: "right" },
  { left: "marginLeft", resetValue: 0, right: "marginRight" },
  { left: "paddingLeft", resetValue: 0, right: "paddingRight" },
];

const rtlHandledProperties = new Set(rtlPropertyPairs.flatMap(({ left, right }) => [left, right]));

const rtlValueTransforms = new Map<string, ReadonlyMap<string, string>>([
  [
    "textAlign",
    new Map([
      ["left", "right"],
      ["right", "left"],
    ]),
  ],
]);

function isRtlMarkerKey(key: string): boolean {
  return key === RTL_MARKER || key === NOFLIP_MARKER;
}

function createRtlTransformState(
  style: StyleObject,
  inheritedState: RtlTransformState,
): RtlTransformState {
  const disabled = inheritedState.disabled || style[NOFLIP_MARKER] === true;

  return {
    disabled,
    enabled: !disabled && (inheritedState.enabled || style[RTL_MARKER] === true),
  };
}

function createDiagnosticContext(context: string, path: readonly string[]): string {
  const pathText = path.length === 0 ? "" : ` at ${path.join(".")}`;

  return `${context}${pathText}`;
}

function reportPhysicalPropertyDiagnostic(
  processor: Pick<BaseProcessor, "addDiagnostic">,
  property: string,
  suggestion: string,
  context: string,
): void {
  processor.addDiagnostic({
    category: "dx-styles/physical-direction-property",
    message: `Use logical CSS property "${suggestion}" instead of "${property}" in ${context} so the style follows document direction.`,
    severity: "warning",
  });
}

function reportPhysicalValueDiagnostic(
  processor: Pick<BaseProcessor, "addDiagnostic">,
  property: string,
  value: string,
  suggestion: string,
  context: string,
): void {
  processor.addDiagnostic({
    category: "dx-styles/physical-direction-value",
    message: `Use ${property}: "${suggestion}" instead of "${value}" in ${context} so the style follows document direction.`,
    severity: "warning",
  });
}

function isHandledByRtlTransform(
  key: string,
  value: StyleEntry,
  state: RtlTransformState,
): boolean {
  if (!state.enabled || state.disabled) {
    return false;
  }

  if (isStylePrimitive(value) && rtlHandledProperties.has(key)) {
    return true;
  }

  if (typeof value !== "string") {
    return false;
  }

  return rtlValueTransforms.get(key)?.has(value) ?? false;
}

function reportStyleObjectDiagnostics(
  processor: Pick<BaseProcessor, "addDiagnostic">,
  style: StyleObject,
  context: string,
  path: readonly string[],
  inheritedState: RtlTransformState,
): void {
  const state = createRtlTransformState(style, inheritedState);

  if (state.disabled) {
    return;
  }

  for (const [key, value] of Object.entries(style)) {
    if (isRtlMarkerKey(key)) {
      continue;
    }

    if (value === undefined || value === null || value === false) {
      continue;
    }

    const diagnosticContext = createDiagnosticContext(context, [...path, key]);
    const propertySuggestion = logicalPropertySuggestions.get(key);

    if (propertySuggestion !== undefined && !isHandledByRtlTransform(key, value, state)) {
      reportPhysicalPropertyDiagnostic(processor, key, propertySuggestion, diagnosticContext);
    }

    const valueSuggestions = logicalValueSuggestions.get(key);
    const values = isStyleLeafArray(value) ? value : [value];

    if (valueSuggestions !== undefined) {
      values.forEach((entry) => {
        if (typeof entry === "string") {
          const valueSuggestion = valueSuggestions.get(entry);

          if (valueSuggestion !== undefined && !isHandledByRtlTransform(key, entry, state)) {
            reportPhysicalValueDiagnostic(
              processor,
              key,
              entry,
              valueSuggestion,
              diagnosticContext,
            );
          }
        }
      });
    }

    if (isStyleObject(value) && !hasCssDescriptorMarker(value) && !isStyleHandle(value)) {
      reportStyleObjectDiagnostics(processor, value, context, [...path, key], state);
    }
  }
}

export function reportStylePartDiagnostics(
  processor: Pick<BaseProcessor, "addDiagnostic">,
  part: unknown,
  context: string,
): void {
  if (
    !hasDefinedStylePart(part) ||
    hasCssDescriptorMarker(part) ||
    isStyleHandle(part) ||
    !isStyleObject(part)
  ) {
    return;
  }

  reportStyleObjectDiagnostics(processor, part, context, [], { disabled: false, enabled: false });
}

export function expectSlotStyleMap(
  styles: unknown,
  slots: readonly string[],
  context: string,
): Record<string, unknown> {
  if (!isPlainObject(styles)) {
    throw new Error(`dx-styles slotRecipe() ${context} must be a slot style object.`);
  }

  const knownSlots = new Set(slots);

  Object.entries(styles).forEach(([slot, style]) => {
    if (!knownSlots.has(slot)) {
      throw new Error(`dx-styles slotRecipe() ${context} references unknown slot "${slot}".`);
    }

    if (hasDefinedStylePart(style)) {
      normalizeStyleParts([style]);
    }
  });

  return styles;
}

function hasEntries(value: Readonly<Record<string, unknown>>): boolean {
  return Object.keys(value).length > 0;
}

export function hasStyleEntries(style: StyleObject): boolean {
  return hasEntries(style);
}

function createRtlOverride(style: StyleObject): StyleObject {
  const override: Record<string, StyleEntry> = {};

  rtlPropertyPairs.forEach(({ left, resetValue, right }) => {
    const leftValue = style[left];
    const rightValue = style[right];
    const hasLeftValue = isStylePrimitive(leftValue);
    const hasRightValue = isStylePrimitive(rightValue);

    if (hasLeftValue && hasRightValue) {
      override[left] = rightValue;
      override[right] = leftValue;
      return;
    }

    if (hasLeftValue) {
      override[left] = resetValue;
      override[right] = leftValue;
      return;
    }

    if (hasRightValue) {
      override[left] = rightValue;
      override[right] = resetValue;
    }
  });

  const textAlignValue = style.textAlign;
  if (typeof textAlignValue === "string") {
    const flippedTextAlign = rtlValueTransforms.get("textAlign")?.get(textAlignValue);

    if (flippedTextAlign !== undefined) {
      override.textAlign = flippedTextAlign;
    }
  }

  return override;
}

const GLOBAL_BLOCK_KEY = ":global()";
const RTL_ELEMENT_KEY = "&:dir(rtl)";
const LEGACY_PSEUDO_ELEMENTS = new Set([":after", ":before", ":first-letter", ":first-line"]);

function normalizeSelectorKey(key: string): string {
  return key.trim().replace(/\s+/gu, " ");
}

/**
 * An authored `&:dir(rtl)`, or `&:dir(rtl)` right before a pseudo-element
 * (`&:dir(rtl)::before`): it merges with the generated override and is not
 * mirrored.
 */
function isAuthoredElementRtlKey(key: string): boolean {
  return splitSelectorItems(key).every((item) => {
    const normalized = normalizeSelectorKey(item);

    if (!normalized.startsWith(RTL_ELEMENT_KEY)) {
      return false;
    }

    const rest = normalized.slice(RTL_ELEMENT_KEY.length);
    return rest === "" || findPseudoElement(rest) === 0;
  });
}

/** An authored `:dir(rtl) &` keeps its selector and comes after the generated override. */
function isAuthoredAncestorRtlKey(key: string): boolean {
  return normalizeSelectorKey(key) === RTL_SELECTOR;
}

/** An item that ends in `& :global(<selector>)`, as `& :global(.acme-dark)` or `.acme-page & :global(.acme-dark)`. */
function isAncestorGlobalItem(item: string): boolean {
  const global = readGlobalItem(item);
  return (
    global !== null &&
    global.inner !== "" &&
    global.after === "" &&
    /&\s+$/u.test(global.before)
  );
}

/** An item that holds a non-empty `:global(<selector>)` in any other form. */
function isOtherGlobalItem(item: string): boolean {
  return /:global\(\s*[^\s)]/u.test(item) && !isAncestorGlobalItem(item);
}

/** The index of the last character of the comment that starts at `start`. */
function findCommentEnd(selector: string, start: number): number {
  const end = selector.indexOf("*/", start + 2);
  return end === -1 ? selector.length : end + 1;
}

/** The items of a selector list, split at its top-level commas. */
function splitSelectorItems(selector: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let quote: null | string = null;
  let start = 0;

  for (let index = 0; index < selector.length; index += 1) {
    const char = selector[index];

    if (quote !== null) {
      if (char === "\\") {
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
    } else if (char === "\\") {
      index += 1;
    } else if (char === "/" && selector[index + 1] === "*") {
      index = findCommentEnd(selector, index);
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "(" || char === "[") {
      depth += 1;
    } else if (char === ")" || char === "]") {
      depth = Math.max(0, depth - 1);
    } else if (char === "," && depth === 0) {
      items.push(selector.slice(start, index));
      start = index + 1;
    }
  }

  items.push(selector.slice(start));
  return items;
}

/** The index of the first pseudo-element of a selector, or -1. */
function findPseudoElement(selector: string): number {
  let depth = 0;
  let quote: null | string = null;

  for (let index = 0; index < selector.length; index += 1) {
    const char = selector[index];

    if (quote !== null) {
      if (char === "\\") {
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
    } else if (char === "\\") {
      index += 1;
    } else if (char === "/" && selector[index + 1] === "*") {
      index = findCommentEnd(selector, index);
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "(" || char === "[") {
      depth += 1;
    } else if (char === ")" || char === "]") {
      depth = Math.max(0, depth - 1);
    } else if (char === ":" && depth === 0) {
      if (selector[index + 1] === ":") {
        return index;
      }

      const name = /^:[\w-]+/u.exec(selector.slice(index))?.[0].toLowerCase() ?? "";
      if (LEGACY_PSEUDO_ELEMENTS.has(name)) {
        return index;
      }
    }
  }

  return -1;
}

/**
 * Splices `:dir(rtl)` into the last compound of each item of a selector list,
 * before any pseudo-element: `&::before` gives `&:dir(rtl)::before`.
 */
function spliceRtlCondition(selector: string): string {
  return splitSelectorItems(selector)
    .map((item) => {
      const trimmed = item.trim();
      const at = findPseudoElement(trimmed);

      return at === -1
        ? `${trimmed}:dir(rtl)`
        : `${trimmed.slice(0, at)}:dir(rtl)${trimmed.slice(at)}`;
    })
    .join(", ");
}

/** The declarations and rules of a style in the order they are written; two rules may share a key. */
type StyleNodes = StyleNode[];
type StyleNode = StyleDeclaration | StyleRule;

interface StyleDeclaration {
  readonly key: string;
  readonly value: StylePrimitive | StylePrimitive[];
}

interface StyleRule {
  readonly key: string;
  readonly nodes: StyleNodes;
  /** The override of `$rtl`, or an authored `&:dir(rtl)` in a style that `$rtl` mirrors. */
  readonly rtl?: boolean;
}

interface StyleLevel {
  /** Whether the level is the `":global()"` block itself, whose keys are whole selectors. */
  readonly isGlobalBlock?: boolean;
  /** Whether a `":global()"` block is above, where WyW drops what stands before `&`. */
  readonly inGlobalBlock?: boolean;
  /** Whether a `:global(<selector>)` key is above, whose rules all style that selector alone. */
  readonly inGlobalSelector?: boolean;
}

const NO_RTL: RtlTransformState = { disabled: true, enabled: false };
const MIRRORED_FAMILY = /^(?:inset|left$|margin|padding|right$|textAlign$)/u;

function isRule(node: StyleNode): node is StyleRule {
  return "nodes" in node;
}

function normalizeSelectorList(selector: string): string {
  return splitSelectorItems(selector).map(normalizeSelectorKey).join(", ");
}

/** The generated declarations that the author did not set, then the author's nodes in their order. */
function mergeRtlNodes(generated: StyleNodes, authored: StyleNodes): StyleNodes {
  const authoredKeys = new Set(authored.map(({ key }) => key));
  return [...generated.filter(({ key }) => !authoredKeys.has(key)), ...authored];
}

/**
 * Writes the override of a level's own declarations where 1.x wrote it: at the
 * first authored `:dir(rtl) &`, else last. It joins an authored `&:dir(rtl)`
 * right before that place; one further up keeps its place, and the override
 * repeats what it sets of the mirrored properties, in its at-rules too, so
 * that the author wins.
 */
function insertOverride(nodes: StyleNodes, override: StyleNodes): void {
  const ancestor = nodes.findIndex(
    (node) => isRule(node) && isAuthoredAncestorRtlKey(node.key),
  );
  const index = ancestor === -1 ? nodes.length : ancestor;
  const authored = nodes
    .slice(0, index)
    .filter(
      (node): node is StyleRule =>
        isRule(node) &&
        splitSelectorItems(node.key)
          .map(normalizeSelectorKey)
          .includes(RTL_ELEMENT_KEY),
    );
  const previous = nodes[index - 1];

  if (previous !== undefined && isRule(previous) && previous.rtl === true) {
    nodes[index - 1] = {
      ...previous,
      nodes: mergeRtlNodes(override, previous.nodes),
    };
    return;
  }

  const repeated = authored.flatMap((rule) => readMirroredNodes(rule.nodes));
  nodes.splice(index, 0, {
    key: RTL_ELEMENT_KEY,
    nodes: mergeRtlNodes(override, repeated),
    rtl: true,
  });
}

/** The declarations of the mirrored properties among `nodes`, with the at-rules that hold such declarations. */
function readMirroredNodes(nodes: StyleNodes): StyleNodes {
  return nodes.flatMap((node): StyleNodes => {
    if (!isRule(node)) {
      return MIRRORED_FAMILY.test(node.key) ? [node] : [];
    }

    if (!node.key.trim().startsWith("@") || isNonElementAtRule(node.key)) {
      return [];
    }

    const mirrored = readMirroredNodes(node.nodes);
    return mirrored.length === 0 ? [] : [{ key: node.key, nodes: mirrored }];
  });
}

/** Mirrors a style: each level gets its override as a nested `&:dir(rtl)` rule, in the place of 1.x. */
function mirrorStyle(
  style: StyleObject,
  inheritedState: RtlTransformState,
  level: StyleLevel,
): StyleNodes {
  const state = createRtlTransformState(style, inheritedState);
  const nodes: StyleNodes = [];

  for (const [key, value] of Object.entries(style)) {
    if (isRtlMarkerKey(key)) {
      continue;
    }

    if (value === undefined || value === null || value === false) {
      continue;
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
      throw new Error(
        `dx-styles style property "${key}" cannot use non-primitive array values.`,
      );
    }

    if (isStyleObject(value)) {
      const isAncestorKey = isAuthoredAncestorRtlKey(key);

      if (isAncestorKey || isAuthoredElementRtlKey(key)) {
        const isElementKey = isAncestorKey
          ? level.inGlobalBlock === true
          : normalizeSelectorList(key) === RTL_ELEMENT_KEY;
        const rtl =
          state.enabled && level.inGlobalSelector !== true && isElementKey;
        nodes.push({
          key: rtl ? RTL_ELEMENT_KEY : key,
          nodes: mirrorStyle(value, NO_RTL, {}),
          ...(rtl ? { rtl } : {}),
        });
        continue;
      }

      const isAtRule = key.trim().startsWith("@");
      const items = isAtRule ? [] : splitSelectorItems(key);
      const isGlobalBlock = key.trim() === GLOBAL_BLOCK_KEY;
      // WyW drops such a key of the block whole, which would leave `:dir(rtl)` alone.
      const isDropped =
        level.isGlobalBlock === true &&
        items.some((item) => /^&(?![\s>+~])/u.test(item.trim()));
      nodes.push({
        key,
        nodes: mirrorStyle(
          value,
          isDropped || isNonElementAtRule(key) ? NO_RTL : state,
          {
            inGlobalBlock: level.inGlobalBlock === true || isGlobalBlock,
            inGlobalSelector:
              level.inGlobalSelector === true || items.some(isOtherGlobalItem),
            isGlobalBlock:
              isGlobalBlock || (isAtRule && level.isGlobalBlock === true),
          },
        ),
      });
      continue;
    }

    if (isStyleLeafArray(value)) {
      nodes.push({ key, value: [...value] });
      continue;
    }

    if (!isStylePrimitive(value)) {
      throw new Error(
        `dx-styles style property "${key}" must be a primitive, primitive array, or nested style object.`,
      );
    }

    nodes.push({ key, value });
  }

  if (!state.enabled || state.disabled || level.isGlobalBlock === true) {
    return nodes;
  }

  const override = Object.entries(createRtlOverride(style)).map(
    ([key, value]) => ({ key, value: value as StylePrimitive }),
  );

  if (override.length === 0) {
    return nodes;
  }

  if (level.inGlobalSelector === true) {
    // WyW writes a `:global(<selector>)` rule with that selector alone, so these keys keep the rules of 1.x.
    const index = nodes.findIndex(
      (node) => isRule(node) && isAuthoredAncestorRtlKey(node.key),
    );
    const authored = nodes[index];
    const merged = {
      key: RTL_SELECTOR,
      nodes: mergeRtlNodes(
        override,
        authored !== undefined && isRule(authored) ? authored.nodes : [],
      ),
    };
    nodes.splice(index === -1 ? nodes.length : index, 1, merged);
    return nodes;
  }

  insertOverride(nodes, override);
  return nodes;
}

/** A run of a key's nodes: rules that stay in the key, or one right-to-left rule that leaves it. */
interface StylePart {
  readonly hasAncestorRule: boolean;
  readonly nodes: StyleNodes;
  readonly rtl: boolean;
}

function toAncestorForm(nodes: StyleNodes): StyleNodes {
  return nodes.map((node) =>
    isRule(node)
      ? {
          key: node.rtl === true ? RTL_SELECTOR : node.key,
          nodes: toAncestorForm(node.nodes),
        }
      : node,
  );
}

/**
 * Takes the right-to-left rules out of a key that cannot hold them. Each goes
 * before the key, which it beats from there; after an authored
 * `:dir(rtl) &`, of the same specificity, the key is cut in its place. The
 * key's own declarations stay in its first part.
 */
function cutRtlRules(nodes: StyleNodes): StylePart[] {
  const cuts: {
    hasAncestorRule: boolean;
    own: StyleNodes;
    rtl: StyleNodes[];
  }[] = [{ hasAncestorRule: false, own: [], rtl: [] }];

  const add = (part: StylePart) => {
    let last = cuts[cuts.length - 1];

    if (part.rtl) {
      if (last.hasAncestorRule) {
        last = { hasAncestorRule: false, own: [], rtl: [] };
        cuts.push(last);
      }

      last.rtl.push(part.nodes);
      return;
    }

    last.own.push(...part.nodes);
    last.hasAncestorRule ||= part.hasAncestorRule;
  };

  for (const node of nodes) {
    if (!isRule(node)) {
      cuts[0].own.push(node);
    } else if (node.rtl === true) {
      add({ hasAncestorRule: false, nodes: node.nodes, rtl: true });
    } else if (node.key.trim() === GLOBAL_BLOCK_KEY) {
      add({ hasAncestorRule: false, nodes: placeRtlRules([node]), rtl: false });
    } else if (node.key.trim() === "@layer") {
      // Two anonymous layers are two layers, so this block stays whole.
      add({
        hasAncestorRule: false,
        nodes: [{ key: node.key, nodes: toAncestorForm(node.nodes) }],
        rtl: false,
      });
    } else if (isAuthoredAncestorRtlKey(node.key)) {
      add({ hasAncestorRule: true, nodes: [node], rtl: false });
    } else {
      cutRtlRules(node.nodes).forEach((part) =>
        add({ ...part, nodes: [{ key: node.key, nodes: part.nodes }] }),
      );
    }
  }

  return cuts.flatMap(({ hasAncestorRule, own, rtl }, index) => [
    ...rtl.map((rule) => ({ hasAncestorRule: false, nodes: rule, rtl: true })),
    ...(own.length > 0 || index === 0
      ? [{ hasAncestorRule, nodes: own, rtl: false }]
      : []),
  ]);
}

/**
 * Moves the right-to-left rules out of the keys that cannot hold them: below a
 * pseudo-element, `:dir(rtl)` goes before it in a sibling key; below
 * `& :global(<selector>)`, after which WyW drops everything, the key goes into
 * a sibling `&:dir(rtl)`.
 */
function placeRtlRules(nodes: StyleNodes): StyleNodes {
  return nodes.flatMap((node): StyleNodes => {
    if (!isRule(node)) {
      return [node];
    }

    const items = node.key.trim().startsWith("@")
      ? []
      : splitSelectorItems(node.key);

    if (items.some(isOtherGlobalItem)) {
      return [node];
    }

    const ancestorItems = items.filter(isAncestorGlobalItem);
    const ownItems = items.filter((item) => !isAncestorGlobalItem(item));

    if (
      ancestorItems.length === 0 &&
      !ownItems.some((item) => findPseudoElement(item) !== -1)
    ) {
      return [{ key: node.key, nodes: placeRtlRules(node.nodes) }];
    }

    return cutRtlRules(node.nodes).flatMap((part): StyleNodes => {
      if (!part.rtl) {
        return [{ key: node.key, nodes: part.nodes }];
      }

      return [
        ...(ownItems.length === 0
          ? []
          : [
              {
                key: spliceRtlCondition(ownItems.join(",")),
                nodes: part.nodes,
              },
            ]),
        ...(ancestorItems.length === 0
          ? []
          : [
              {
                key: RTL_ELEMENT_KEY,
                nodes: [
                  {
                    key: ancestorItems.map((item) => item.trim()).join(", "),
                    nodes: part.nodes,
                  },
                ],
              },
            ]),
      ];
    });
  });
}

function nodesToCSS(nodes: StyleNodes): string {
  return nodes
    .map((node) =>
      isRule(node) ? `${node.key}{${nodesToCSS(node.nodes)}}` : toCSS({ [node.key]: node.value }),
    )
    .join("");
}

export function toCSSStyle(style: StyleObject): string {
  return nodesToCSS(placeRtlRules(mirrorStyle(style, { disabled: false, enabled: false }, {})));
}

export function collectComposeRefs(parts: readonly unknown[]): string[] {
  const seen = new Set<string>();

  const addClassName = (className: string) => {
    if (className.length > 0) {
      seen.add(className);
    }
  };

  parts.forEach((part) => {
    if (typeof part === "string") {
      part
        .split(/\s+/u)
        .filter((token) => token.length > 0)
        .forEach(addClassName);
      return;
    }

    const className = readCssDescriptorClassName(part);
    if (className !== null) {
      addClassName(className);
      return;
    }

    const styleHandleClassName = readStyleHandleClassName(part);
    if (styleHandleClassName !== null) {
      styleHandleClassName
        .split(/\s+/u)
        .filter((token) => token.length > 0)
        .forEach(addClassName);
    }
  });

  return [...seen];
}

export function collectStyleHandleClassNames(parts: readonly unknown[]): string[] {
  return extractedStyleHandleRegistry.collectStyleHandleClassNames(parts);
}

export function composeClassNames(
  ...classNames: readonly (false | null | string | undefined)[]
): string {
  const tokens = classNames.flatMap((token) => {
    return typeof token === "string"
      ? token.split(/\s+/u).filter((className) => className.length > 0)
      : [];
  });

  return Array.from(new Set(tokens)).join(" ");
}

export function shouldEmitLocalStyleRule(
  style: StyleObject,
  styleHandleClassNames: readonly string[],
): boolean {
  return hasStyleEntries(style) || styleHandleClassNames.length === 0;
}

export function createStylePartRuntimeClassName(
  localClassName: string,
  parts: readonly unknown[],
): string {
  const styleHandleClassNames = collectStyleHandleClassNames(parts);
  const style = normalizeStyleParts(parts);

  return composeClassNames(
    ...styleHandleClassNames,
    shouldEmitLocalStyleRule(style, styleHandleClassNames) ? localClassName : undefined,
  );
}

export type CssArtifact = ["css", [Record<string, ICSSRule>, []]];

// The at-keyword ends where its name does, so a comment may follow it directly.
const KEYFRAMES_STATEMENT_PATTERN =
  /^(?:\s|\/\*[\s\S]*?\*\/)*@(?:-[a-z]+-)?keyframes(?![\w\u0080-\u{10FFFF}\\-])/iu;
const URL_FUNCTION_NAME_PATTERN = /(?:^|[^\w\u0080-\u{10FFFF}\\-])url$/iu;

/**
 * The index of the ")" that closes an unquoted url() whose "(" is at
 * `openIndex`, or -1 when the bracket opens anything else. Inside an unquoted
 * URL, "/*", quotes and brackets are a part of the URL.
 */
function findUnquotedUrlEnd(cssText: string, openIndex: number): number {
  if (!URL_FUNCTION_NAME_PATTERN.test(cssText.slice(Math.max(0, openIndex - 4), openIndex))) {
    return -1;
  }

  let index = openIndex + 1;
  while (/\s/u.test(cssText[index] ?? "")) {
    index += 1;
  }

  if (cssText[index] === '"' || cssText[index] === "'") {
    return -1;
  }

  for (; index < cssText.length; index += 1) {
    if (cssText[index] === "\\") {
      index += 1;
    } else if (cssText[index] === ")") {
      return index;
    }
  }

  return -1;
}

/**
 * Splits nested CSS text into its top-level statements: declarations, rules and
 * at-rules, with brackets, strings, unquoted URLs, escapes and comments inside
 * them kept whole. The statements join back into the text.
 */
function splitTopLevelStatements(cssText: string): string[] {
  const statements: string[] = [];
  let braceDepth = 0;
  let parenDepth = 0;
  let quote: null | string = null;
  let start = 0;

  for (let index = 0; index < cssText.length; index += 1) {
    const char = cssText[index];

    if (quote !== null) {
      if (char === "\\") {
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
    } else if (char === "\\") {
      index += 1;
    } else if (char === "/" && cssText[index + 1] === "*") {
      const commentEnd = cssText.indexOf("*/", index + 2);
      index = commentEnd === -1 ? cssText.length : commentEnd + 1;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "(") {
      const urlEnd = findUnquotedUrlEnd(cssText, index);

      if (urlEnd === -1) {
        parenDepth += 1;
      } else {
        index = urlEnd;
      }
    } else if (char === ")") {
      parenDepth = Math.max(0, parenDepth - 1);
    } else if (parenDepth === 0 && char === "{") {
      braceDepth += 1;
    } else if (parenDepth === 0 && char === "}") {
      braceDepth -= 1;

      if (braceDepth === 0) {
        statements.push(cssText.slice(start, index + 1));
        start = index + 1;
      }
    } else if (parenDepth === 0 && braceDepth === 0 && char === ";") {
      statements.push(cssText.slice(start, index + 1));
      start = index + 1;
    }
  }

  if (start < cssText.length) {
    statements.push(cssText.slice(start));
  }

  return statements;
}

/**
 * Puts the CSS text of a rule into the cascade layer. Top-level @keyframes
 * stay after the layer: WyW scopes keyframes inline in a style, and the
 * references to them, only among the top-level statements of the rule. A
 * statement, when given, goes directly before the layer block.
 */
function wrapInLayer(layer: string, cssText: string, statement = ""): string {
  const statements = splitTopLevelStatements(cssText);
  const keyframes = statements.filter((statement) => KEYFRAMES_STATEMENT_PATTERN.test(statement));
  const layered = statements
    .filter((statement) => !KEYFRAMES_STATEMENT_PATTERN.test(statement))
    .join("");

  return `${layered.trim().length > 0 ? `${statement}@layer ${layer}{${layered}}` : ""}${keyframes.join("")}`;
}

/** The file a processor compiles, as WyW gives it. */
export interface ProcessorFileContext {
  readonly filename?: null | string;
}

/**
 * The order statement of a build with `cascade`: its chain from
 * `cascade.after`, then its own sublayers. Resolved once per package.
 */
function readCascadeStatement(cascade: CascadeConfig, context: ProcessorFileContext): string {
  const { chain } = resolveCascadeAfter({
    after: cascade.after,
    filename: context.filename,
    layer: cascade.layer,
    sublayers: cascade.sublayers,
  });

  return cascadeStatement(cascade, chain);
}

/**
 * The css artifact of the rules.
 *
 * With `cascade`, each rule goes into the sublayer of its role, written in full
 * with dots (`@layer acme.components{…}`); the order statement comes first,
 * as a verbatim rule of its own and, with `cascade.preprocessor: "stylis"`,
 * also directly before each layer block. `keyframes()` passes the role
 * `"none"`: its rules stay outside layers and carry the verbatim statement.
 *
 * With the 1.x `layer` option each rule goes into that cascade layer, so that
 * unlayered application styles override it whatever their specificity and the
 * order of the stylesheets.
 */
export function createCssArtifact(
  options: unknown,
  context: ProcessorFileContext,
  rules: Record<string, ICSSRule>,
  role: CascadeRole,
): CssArtifact {
  const cascade = readCascade(options);

  if (cascade !== undefined) {
    const statement = readCascadeStatement(cascade, context);
    const target = roleLayer(cascade, role);
    const [first] = Object.values(rules);
    const statementRule: ICSSRule = {
      atom: true,
      className: "",
      cssText: statement,
      displayName: first?.displayName ?? "",
      start: first?.start ?? { column: 0, line: 1 },
    };
    const carrier = cascade.preprocessor === "stylis" ? statement : "";

    return [
      "css",
      [
        {
          [statement]: statementRule,
          ...(target === undefined
            ? rules
            : Object.fromEntries(
                Object.entries(rules).map(([selector, rule]) => [
                  selector,
                  { ...rule, cssText: wrapInLayer(target, rule.cssText, carrier) },
                ]),
              )),
        },
        [],
      ],
    ];
  }

  const layer = readCssLayer(options);

  if (layer === undefined || role === "none") {
    return ["css", [rules, []]];
  }

  return [
    "css",
    [
      Object.fromEntries(
        Object.entries(rules).map(([selector, rule]) => [
          selector,
          { ...rule, cssText: wrapInLayer(layer, rule.cssText) },
        ]),
      ),
      [],
    ],
  ];
}

export function createExplainArtifact(
  entries: readonly DxStylesExplainEntry[],
): DxStylesExplainArtifact {
  return [
    DX_STYLES_EXPLAIN_ARTIFACT,
    {
      entries,
      version: 1,
    },
  ];
}

export function collectStringMatches(
  value: Readonly<Record<string, unknown>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key, entry]) =>
          key !== "css" && (typeof entry === "boolean" || typeof entry === "string"),
      )
      .map(([key, entry]) => [key, String(entry)]),
  ) as Record<string, string>;
}

function isVariantSelectionRecord(value: unknown): value is Record<string, boolean | string> {
  return (
    isPlainObject(value) &&
    Object.values(value).every(
      (entry) => typeof entry === "boolean" || typeof entry === "string",
    )
  );
}

function isLooseCompoundVariantEntry(value: unknown): value is LooseCompoundVariant {
  return isPlainObject(value);
}

function isLooseCompoundVariant(value: unknown): value is LooseCompoundVariant {
  if (!isPlainObject(value) || !Object.hasOwn(value, "css") || value.css === undefined) {
    return false;
  }

  return Object.entries(value).every(([key, entry]) => {
    return key === "css" || typeof entry === "boolean" || typeof entry === "string";
  });
}

function isLooseRecipeConfig(value: unknown): value is LooseRecipeConfig {
  if (!isPlainObject(value)) {
    return false;
  }

  if (value.defaultVariants !== undefined && !isVariantSelectionRecord(value.defaultVariants)) {
    return false;
  }

  if (
    value.compoundVariants !== undefined &&
    (!Array.isArray(value.compoundVariants) ||
      !value.compoundVariants.every(isLooseCompoundVariantEntry))
  ) {
    return false;
  }

  if (
    value.variants !== undefined &&
    (!isPlainObject(value.variants) || !Object.values(value.variants).every(isPlainObject))
  ) {
    return false;
  }

  return true;
}

function isSlotVariantAxis(
  value: unknown,
): value is Readonly<Record<string, Readonly<Record<string, unknown>>>> {
  return isPlainObject(value) && Object.values(value).every(isPlainObject);
}

function isLooseSlotRecipeConfig(value: unknown): value is LooseSlotRecipeConfig {
  if (!isPlainObject(value)) {
    return false;
  }

  if (!Array.isArray(value.slots) || !value.slots.every((slot) => typeof slot === "string")) {
    return false;
  }

  if (value.base !== undefined && !isPlainObject(value.base)) {
    return false;
  }

  if (value.defaultVariants !== undefined && !isVariantSelectionRecord(value.defaultVariants)) {
    return false;
  }

  if (
    value.compoundVariants !== undefined &&
    (!Array.isArray(value.compoundVariants) ||
      !value.compoundVariants.every(isLooseCompoundVariantEntry))
  ) {
    return false;
  }

  if (
    value.variants !== undefined &&
    (!isPlainObject(value.variants) || !Object.values(value.variants).every(isSlotVariantAxis))
  ) {
    return false;
  }

  return true;
}

export function resolveExpressionValue(expression: ExpressionValue, values: ValueCache): unknown {
  if ("value" in expression) {
    return expression.value;
  }

  return values.get(expression.ex.name);
}

export function createPreevalArgumentNode(
  astService: BaseProcessor["astService"],
  expression: ExpressionValue,
): ReturnType<BaseProcessor["astService"]["callExpression"]> | ExpressionValue["ex"] {
  if (expression.kind === ValueType.CONST) {
    return expression.ex;
  }

  return astService.callExpression(expression.ex, []);
}

export function createPreevalCallNode(
  astService: BaseProcessor["astService"],
  callee: ReturnType<BaseProcessor["astService"]["identifier"]>,
  expressions: readonly ExpressionValue[],
): ReturnType<BaseProcessor["astService"]["callExpression"]> {
  return astService.callExpression(
    callee,
    expressions.map((expression) => createPreevalArgumentNode(astService, expression)),
  );
}

export function createImportedPreevalCallNode(
  astService: BaseProcessor["astService"],
  importName: string,
  expressions: readonly ExpressionValue[],
): ReturnType<BaseProcessor["astService"]["callExpression"]> {
  return createPreevalCallNode(
    astService,
    astService.addNamedImport(importName, "dx-styles/preeval-runtime", importName),
    expressions,
  );
}

export function collectDependencies(
  target: { readonly dependencies: ExpressionValue[] },
  expressions: readonly ExpressionValue[],
): void {
  expressions.forEach((expression) => {
    if (expression.kind !== ValueType.CONST) {
      target.dependencies.push(expression);
    }
  });
}

export function getCallExpressions(params: ProcessorParams[0]): ExpressionValue[] {
  const callParam = params.find((param): param is CallParam => param[0] === "call");
  if (!callParam) {
    throw new Error("dx-styles processors require call expressions.");
  }

  const [, ...expressions] = callParam;
  return expressions;
}

export function ruleForSelector(
  className: string,
  displayName: string,
  cssText: string,
  location: SourceLocation | null,
): Record<string, ICSSRule> {
  return {
    [`.${className}`]: {
      className,
      cssText,
      displayName,
      start: location?.start,
    },
  };
}

// The `@keyframes ${name}` key is used verbatim by the extractor, so the rule
// compiles as a top-level at-rule instead of a class selector. `className`
// still names the animation for source maps and the explain index.
export function ruleForKeyframes(
  name: string,
  displayName: string,
  cssText: string,
  location: SourceLocation | null,
): Record<string, ICSSRule> {
  return {
    [`@keyframes ${name}`]: {
      className: name,
      cssText,
      displayName,
      start: location?.start,
    },
  };
}

function expectCompoundVariantEntry(
  entry: LooseCompoundVariant,
  componentName: "recipe" | "slotRecipe",
  index: number,
  allowedAxes: ReadonlySet<string>,
): {
  readonly css: unknown;
  readonly matches: Record<string, string>;
} {
  if (!isLooseCompoundVariant(entry)) {
    throw new Error(
      `dx-styles ${componentName}() compound variant #${index} must include css and string or boolean match values.`,
    );
  }

  const matches = Object.entries(entry).reduce<Record<string, string>>((acc, [key, value]) => {
    if (key !== "css") {
      if (!allowedAxes.has(key)) {
        throw new Error(
          `dx-styles ${componentName}() compound variant #${index} references unknown variant axis "${key}".`,
        );
      }

      setRecordEntry(acc, key, String(value));
    }

    return acc;
  }, {});

  return {
    css: entry.css,
    matches,
  };
}

export function expectRecipeConfig(value: unknown): LooseRecipeConfig {
  if (!isLooseRecipeConfig(value)) {
    throw new Error("dx-styles recipe() requires a statically analyzable recipe config object.");
  }

  if (hasDefinedStylePart(value.base)) {
    normalizeStyleParts([value.base]);
  }

  const allowedAxes = new Set(Object.keys(value.variants ?? {}));
  (value.compoundVariants ?? []).forEach((entry, index) => {
    expectCompoundVariantEntry(entry, "recipe", index, allowedAxes);
  });

  return value;
}

export function expectSlotRecipeConfig(value: unknown): LooseSlotRecipeConfig {
  if (!isLooseSlotRecipeConfig(value)) {
    throw new Error(
      "dx-styles slotRecipe() requires a statically analyzable slot recipe config object.",
    );
  }

  if (value.base !== undefined) {
    expectSlotStyleMap(value.base, value.slots, "base");
  }

  Object.entries(value.variants ?? {}).forEach(([axis, values]) => {
    Object.entries(values).forEach(([variantValue, styles]) => {
      expectSlotStyleMap(styles, value.slots, `variant "${axis}.${variantValue}"`);
    });
  });

  const allowedAxes = new Set(Object.keys(value.variants ?? {}));
  (value.compoundVariants ?? []).forEach((entry, index) => {
    const { css } = expectCompoundVariantEntry(entry, "slotRecipe", index, allowedAxes);
    expectSlotStyleMap(css, value.slots, `compound variant #${index} css`);
  });

  return value;
}

function sanitizeClassNameLabelSegment(value: number | string): string {
  return String(value)
    .replace(/[^0-9A-Za-z_-]+/gu, "-")
    .replace(/-{2,}/gu, "-")
    .replace(/^-+|-+$/gu, "");
}

interface ScopedClassNameRequest {
  /**
   * Tuple hashed for minified names and readable-collision fallbacks. Its shape
   * is part of the shipped class-name contract: changing it changes every
   * minified class name.
   */
  readonly hashParts: readonly (number | string)[];
  /** Human-readable segments joined into the non-minified suffix. */
  readonly labelParts: readonly (number | string)[];
}

// Non-minified names read as `${className}__${label}` (e.g.
// `button__appearance-primary`). Label sanitizing is lossy, so distinct tuples
// can collapse to the same label; any label that ends up empty, reserved, or
// claimed by more than one tuple deterministically falls back to the tuple hash
// (the exact hash minified mode always uses) so names stay collision-free
// without giving up readability in the common case. Hashes are fed
// `stableStringify` (not a delimiter join) so tuples like {"a":{"b c":…}} and
// {"a b":{"c":…}} stay distinct.
function createScopedClassNames(
  className: string,
  minify: boolean,
  requests: readonly ScopedClassNameRequest[],
  reservedLabels: readonly string[],
): readonly string[] {
  const hashes = requests.map(({ hashParts }) => hashString(stableStringify(hashParts)));

  if (minify) {
    return hashes.map((hash) => `${className}_${hash}`);
  }

  const labels = requests.map(({ labelParts }) =>
    labelParts
      .map(sanitizeClassNameLabelSegment)
      .filter((segment) => segment.length > 0)
      .join("-"),
  );
  const labelCounts = new Map<string, number>();
  [...reservedLabels, ...labels].forEach((label) => {
    labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
  });

  const names = labels.map((label, index) => {
    if (label.length > 0 && labelCounts.get(label) === 1) {
      return `${className}__${label}`;
    }

    return `${className}__${label.length > 0 ? `${label}-` : ""}${hashes[index]}`;
  });

  const allNames = [...reservedLabels.map((label) => `${className}__${label}`), ...names];
  if (new Set(allNames).size !== allNames.length) {
    throw new Error(
      `dx-styles could not derive unique scoped class names for "${className}"; rename the conflicting variant axis, value, or slot names.`,
    );
  }

  return names;
}

function createScopedClassNameLookup(
  className: string,
  minify: boolean,
  requests: readonly ScopedClassNameRequest[],
  reservedLabels: readonly string[],
): (...hashParts: readonly (number | string)[]) => string {
  const names = createScopedClassNames(className, minify, requests, reservedLabels);
  const namesByHashParts = new Map(
    requests.map((request, index) => [stableStringify(request.hashParts), names[index]]),
  );

  return (...hashParts) => {
    const name = namesByHashParts.get(stableStringify(hashParts));

    if (name === undefined) {
      throw new Error(`dx-styles scoped class name request was not registered: ${hashParts.join(", ")}.`);
    }

    return name;
  };
}

export function shouldMinifyClassNames(options: unknown): boolean {
  return readDxStylesOptions(options).minifyClassNames === true;
}

export type DxStylesOutputModel = "atomic" | "semantic";

const KNOWN_DX_STYLES_OPTIONS = ["minifyClassNames", "layer", "output", "cascade"];

/**
 * The processor options under `processors.dxStyles`, the object that only
 * dx-styles reads. An unknown key there is a build error; WyW's top-level
 * processor options are never checked.
 */
export function readDxStylesOptions(options: unknown): Record<string, unknown> {
  if (!isPlainObject(options) || !isPlainObject(options.processors)) {
    return {};
  }

  const { dxStyles } = options.processors;

  if (!isPlainObject(dxStyles)) {
    return {};
  }

  for (const key of Object.keys(dxStyles)) {
    if (!KNOWN_DX_STYLES_OPTIONS.includes(key)) {
      throw new Error(
        `dx-styles: processors.dxStyles has an unknown key "${key}". Known keys: ${KNOWN_DX_STYLES_OPTIONS.join(", ")}. Remove or correct the key.`,
      );
    }
  }

  return dxStyles;
}

export function readOutputModel(options: unknown): DxStylesOutputModel {
  const { output } = readDxStylesOptions(options);

  if (output === undefined || output === "semantic") {
    return "semantic";
  }

  if (output === "atomic") {
    return "atomic";
  }

  throw new Error(
    `dx-styles processors.dxStyles.output must be "semantic" or "atomic", got ${JSON.stringify(output)}.`,
  );
}

export function readCssLayer(options: unknown): string | undefined {
  const { layer } = readDxStylesOptions(options);

  if (layer === undefined) {
    return undefined;
  }

  if (!isCssLayerName(layer)) {
    throw new Error(
      `dx-styles processors.dxStyles.layer must be a CSS layer name such as "dx" or "dx.components", got ${JSON.stringify(layer)}.`,
    );
  }

  if (readOutputModel(options) === "atomic") {
    throw new Error(
      `dx-styles processors.dxStyles.layer is not available with output: "atomic". Atom class names are shared between builds, so an atom in the layer and the same atom of a build without it would apply to one element at once. Remove layer, or build with output: "semantic".`,
    );
  }

  return layer;
}

/** The `cascade` option of the processor options; undefined without it. */
export function readCascade(options: unknown): CascadeConfig | undefined {
  return parseCascadeOption(readDxStylesOptions(options), readOutputModel(options));
}

/**
 * Fails the build on invalid processor options, also for calls that emit no
 * rule: an unknown key under `processors.dxStyles`, an invalid `layer`, and
 * the errors of `cascade` and its `after`.
 */
export function assertDxStylesOptions(options: unknown, context: ProcessorFileContext): void {
  readCssLayer(options);
  const cascade = readCascade(options);

  if (cascade !== undefined) {
    readCascadeStatement(cascade, context);
  }
}

/** Whether `$rtl` would mirror a declaration of this style object. */
function mirrorsUnderRtl(style: StyleObject): boolean {
  return hasEntries(createRtlOverride(style));
}

/**
 * The CSS text of a style of the semantic output. Under `cascade` it first
 * checks the keys that the build cannot carry, naming the module file and
 * `place` (`src/button.styles.ts: css() "button"`), as the atomic output's
 * errors do.
 */
export function toCascadeCSSStyle(
  options: unknown,
  context: AtomicStylePartRequest["context"],
  style: StyleObject,
  place: string,
): string {
  const cascade = readCascade(options);

  if (cascade !== undefined) {
    checkCascadeStyleKeys(style, {
      cascade,
      mirrorsUnderRtl,
      nextRtlState: createRtlTransformState,
      place: `${readModuleFile(context)}: ${place}`,
    });
  }

  return toCSSStyle(style);
}

/**
 * `cx` treats any class name of the atom shape as an atom in either model, so a
 * class name that the WyW option `classNameSlug` turns into that shape would be
 * dropped against real atoms.
 */
export function assertNotAtomShapedClassName(className: string): void {
  if (ATOM_CLASS_NAME_PATTERN.test(className)) {
    throw new Error(
      `dx-styles: the WyW option classNameSlug produced the class name "${className}", which has the shape of a dx-styles atom (dx-<key>_<value>). cx would merge it with atoms; remove the "dx-" prefix or the "_" from classNameSlug.`,
    );
  }
}

export interface AtomicStylePartRequest {
  /** The class of the part in the semantic model. */
  readonly className: string;
  readonly context: { readonly filename?: null | string; readonly root?: null | string };
  readonly displayName: string;
  readonly location: SourceLocation | null;
  readonly minify: boolean;
  readonly node?: CascadePart["node"];
  readonly parts: readonly unknown[];
  readonly place: string;
}

export interface AtomicStylePart {
  /** The atoms of the class string, those of its style handles included. */
  readonly atoms: readonly string[];
  /** The parts of the order check: known style handles first, then the style itself. */
  readonly cascadeParts: readonly CascadePart[];
  readonly className: string;
  readonly rules: Record<string, ICSSRule>;
}

export function readModuleFile(context: AtomicStylePartRequest["context"]): string {
  const filename = context.filename ?? "unknown";

  if (!isAbsolute(filename)) {
    // A virtual module of a framework: its name is not a path.
    return filename.replace(/^\0/u, "");
  }

  return context.root ? relative(context.root, filename) : filename;
}

const emptyAtomizedStyle: AtomizedStyle = {
  atoms: [],
  declarations: [],
  needsStyleClass: false,
  rules: {},
};

/** Builds one style part (a css() result or a recipe node) in the atomic output. */
export function createAtomicStylePart(request: AtomicStylePartRequest): AtomicStylePart {
  const styleHandleClassNames = collectStyleHandleClassNames(request.parts);
  const style = normalizeStyleParts(request.parts);
  const atomized = hasStyleEntries(style)
    ? atomizeStyle({
        className: request.className,
        cssText: toCSSStyle(style),
        displayName: request.displayName,
        location: request.location,
        // The absolute directory: the same relative path under two build roots
        // names two different resources.
        moduleDirectory: dirname(resolve(request.context.filename ?? "unknown")),
        place: `${readModuleFile(request.context)}: ${request.place}`,
      })
    : emptyAtomizedStyle;
  // Each argument keeps its own part: the build of a handle checked the pairs
  // inside it, and the pairs between two handles are checked here.
  const handleParts: CascadePart[] = request.parts
    .map((part) =>
      collectStyleHandleClassNames([part])
        .flatMap((className) => className.split(/\s+/u))
        .flatMap((token) => readRegisteredAtomDeclarations(token) ?? []),
    )
    .filter((declarations) => declarations.length > 0)
    .map((declarations, index, all) => ({
      checkWithin: false,
      declarations,
      place: `${all.length > 1 ? `style handle #${index + 1}` : "a style handle"} of ${request.place}`,
    }));
  const hasLocalStyle = shouldEmitLocalStyleRule(style, styleHandleClassNames);
  const styleClassName =
    atomized.needsStyleClass || (hasLocalStyle && !request.minify) ? request.className : undefined;
  const className =
    composeAtomicClassNames(...styleHandleClassNames, styleClassName, ...atomized.atoms) ||
    request.className;

  return {
    // The atoms the element gets, its style handles' included, so that explain
    // finds every source of an atom.
    atoms: className.split(" ").filter((token) => ATOM_CLASS_NAME_PATTERN.test(token)),
    cascadeParts: [
      ...handleParts,
      {
        checkWithin: true,
        declarations: atomized.declarations,
        node: request.node,
        place: request.place,
      },
    ],
    className,
    rules: atomized.rules,
  };
}

export function checkAtomicStyleOrder(
  context: AtomicStylePartRequest["context"],
  parts: readonly CascadePart[],
  canMeet?: (left: number, right: number) => boolean,
): void {
  checkAtomicCascade(readModuleFile(context), parts, canMeet);
}

export interface AtomicRecipeNode {
  /** The class of the node in the semantic model. */
  readonly className: string;
  readonly displayName: string;
  readonly matches?: Readonly<Record<string, string>>;
  readonly node: NonNullable<CascadePart["node"]>;
  readonly place: string;
  readonly style: unknown;
  readonly variant?: { readonly axis: string; readonly value: string };
}

function canRecipeNodesMeet(left: AtomicRecipeNode, right: AtomicRecipeNode): boolean {
  if (left === right) {
    return true;
  }

  const leftSelection = left.variant
    ? { [left.variant.axis]: left.variant.value }
    : (left.matches ?? {});
  const rightSelection = right.variant
    ? { [right.variant.axis]: right.variant.value }
    : (right.matches ?? {});

  return Object.entries(leftSelection).every(
    ([axis, value]) => !Object.hasOwn(rightSelection, axis) || rightSelection[axis] === value,
  );
}

/**
 * Builds the nodes of one recipe element (a recipe, or one slot of a slot
 * recipe) in the atomic output, in the order of their classes: base, variants
 * by axis, compound variants. Checks the order of every pair of nodes that can
 * be selected together.
 */
export function createAtomicRecipeNodes(
  context: AtomicStylePartRequest["context"],
  location: SourceLocation | null,
  minify: boolean,
  nodes: readonly AtomicRecipeNode[],
): { readonly parts: readonly AtomicStylePart[]; readonly rules: Record<string, ICSSRule> } {
  const parts = nodes.map((node) =>
    createAtomicStylePart({
      className: node.className,
      context,
      displayName: node.displayName,
      location,
      minify,
      node: node.node,
      parts: [node.style],
      place: node.place,
    }),
  );
  const cascadeNodes = parts.flatMap((part, index) => part.cascadeParts.map(() => nodes[index]));

  checkAtomicStyleOrder(
    context,
    parts.flatMap((part) => part.cascadeParts),
    (left, right) => canRecipeNodesMeet(cascadeNodes[left], cascadeNodes[right]),
  );

  return {
    parts,
    rules: Object.assign({}, ...parts.map((part) => part.rules)) as Record<string, ICSSRule>,
  };
}

export function createRecipeRuntimeDefinition(
  className: string,
  config: LooseRecipeConfig,
  minify: boolean,
): RuntimeRecipeDefinition {
  const variants = config.variants ?? {};
  const variantOrder = Object.keys(variants);
  const compoundEntries = (config.compoundVariants ?? []).map((entry, index) =>
    expectCompoundVariantEntry(entry, "recipe", index, new Set(variantOrder)),
  );
  const scopedClassName = createScopedClassNameLookup(
    className,
    minify,
    [
      ...compoundEntries.map((_entry, index) => ({
        hashParts: ["compound", index],
        labelParts: ["compound", index],
      })),
      ...variantOrder.flatMap((axis) =>
        Object.keys(variants[axis] ?? {}).map((value) => ({
          hashParts: ["variant", axis, value],
          labelParts: [axis, value],
        })),
      ),
    ],
    // `${className}__base` is allocated outside the lookup; reserving its label
    // keeps variants that sanitize to "base" from colliding with it.
    ["base"],
  );

  return {
    baseClassName: hasDefinedStylePart(config.base) ? `${className}__base` : undefined,
    compoundVariants: compoundEntries.map(({ matches }, index) => {
      return {
        className: scopedClassName("compound", index),
        matches,
      };
    }),
    defaultVariants: Object.fromEntries(
      Object.entries(config.defaultVariants ?? {}).map(([axis, value]) => [axis, String(value)]),
    ),
    variantOrder,
    variants: Object.fromEntries(
      variantOrder.map((axis) => [
        axis,
        Object.fromEntries(
          Object.keys(variants[axis] ?? {}).map((value) => [
            value,
            scopedClassName("variant", axis, value),
          ]),
        ),
      ]),
    ),
  };
}

export function createSlotRecipeRuntimeDefinition(
  className: string,
  config: LooseSlotRecipeConfig,
  minify: boolean,
): RuntimeSlotRecipeDefinition {
  const variants = config.variants ?? {};
  const variantOrder = Object.keys(variants);
  const baseStyles =
    config.base === undefined ? {} : expectSlotStyleMap(config.base, config.slots, "base");
  const compoundEntries = (config.compoundVariants ?? []).map((entry, index) => {
    const { css, matches } = expectCompoundVariantEntry(
      entry,
      "slotRecipe",
      index,
      new Set(variantOrder),
    );

    return {
      cssBySlot: expectSlotStyleMap(css, config.slots, `compound variant #${index} css`),
      matches,
    };
  });
  const variantEntries = variantOrder.map((axis) => ({
    axis,
    values: Object.entries(variants[axis] ?? {}).map(([value, styles]) => ({
      value,
      slotStyles: expectSlotStyleMap(styles, config.slots, `variant "${axis}.${value}"`),
    })),
  }));
  const scopedClassName = createScopedClassNameLookup(
    className,
    minify,
    [
      ...config.slots
        .filter((slot) => hasDefinedStylePart(baseStyles[slot]))
        .map((slot) => ({
          hashParts: ["base-slot", slot],
          labelParts: [slot],
        })),
      ...compoundEntries.flatMap(({ cssBySlot }, index) =>
        config.slots
          .filter((slot) => hasDefinedStylePart(cssBySlot[slot]))
          .map((slot) => ({
            hashParts: ["compound-slot", index, slot],
            labelParts: [slot, "compound", index],
          })),
      ),
      ...variantEntries.flatMap(({ axis, values }) =>
        values.flatMap(({ value, slotStyles }) =>
          config.slots
            .filter((slot) => hasDefinedStylePart(slotStyles[slot]))
            .map((slot) => ({
              hashParts: ["slot-variant", axis, value, slot],
              labelParts: [slot, axis, value],
            })),
        ),
      ),
    ],
    [],
  );

  return {
    baseClassNames: Object.fromEntries(
      config.slots.map((slot) => [
        slot,
        hasDefinedStylePart(baseStyles[slot]) ? scopedClassName("base-slot", slot) : "",
      ]),
    ),
    compoundVariants: compoundEntries.map(({ cssBySlot, matches }, index) => {
      return {
        classNames: Object.fromEntries(
          config.slots.map((slot) => [
            slot,
            hasDefinedStylePart(cssBySlot[slot])
              ? scopedClassName("compound-slot", index, slot)
              : "",
          ]),
        ),
        matches,
      };
    }),
    defaultVariants: Object.fromEntries(
      Object.entries(config.defaultVariants ?? {}).map(([axis, value]) => [axis, String(value)]),
    ),
    slots: config.slots,
    variantOrder,
    variants: Object.fromEntries(
      variantEntries.map(({ axis, values }) => [
        axis,
        Object.fromEntries(
          values.map(({ value, slotStyles }) => {
            return [
              value,
              Object.fromEntries(
                config.slots.map((slot) => [
                  slot,
                  hasDefinedStylePart(slotStyles[slot])
                    ? scopedClassName("slot-variant", axis, value, slot)
                    : "",
                ]),
              ),
            ];
          }),
        ),
      ]),
    ),
  };
}

export { DxStylesBaseProcessor as BaseProcessor };
