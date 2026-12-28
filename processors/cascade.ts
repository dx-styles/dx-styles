import { isSublayerName, ROLE_SUBLAYERS } from "../src/theme-core.js";
import { isPlainObject, isStyleObject, type StyleObject } from "../style-primitives.js";

/**
 * The `cascade` option of the processors: its parsing and errors, the order
 * statement, and the checks of the keys of a style that a build under `cascade`
 * cannot carry. Only the build reads it.
 */

export type CascadePreprocessor = "none" | "stylis";

export interface CascadeConfig {
  readonly after: readonly string[];
  readonly layer: string;
  readonly preprocessor: CascadePreprocessor;
  readonly sublayers: readonly string[];
}

const KNOWN_CASCADE_KEYS = ["layer", "sublayers", "after", "preprocessor"];
const APPLICATION_LAYER_KEYS = new Set(["anchors", "placement"]);

/** A CSS layer name: CSS identifiers joined by dots, none a CSS-wide keyword. */
export function isCssLayerName(value: unknown): value is string {
  return typeof value === "string" && value.split(".").every(isSublayerName);
}

function describe(value: unknown): string {
  return value === undefined ? "undefined" : JSON.stringify(value);
}

function readSublayers(value: unknown): readonly string[] {
  if (value === undefined) {
    return ROLE_SUBLAYERS;
  }

  if (!Array.isArray(value)) {
    throw new Error(
      `dx-styles: cascade.sublayers must be a list of sublayer names such as ["tokens", "themes", "components"], got ${describe(value)}.`,
    );
  }

  if (value.length === 0) {
    throw new Error(
      `dx-styles: cascade.sublayers is empty. cascade always declares the roles "tokens", "themes" and "components": leave sublayers out for those three, add your own names around them, or use the layer option for one layer without sublayers.`,
    );
  }

  const seen = new Set<string>();
  for (const name of value as readonly unknown[]) {
    if (!isSublayerName(name)) {
      throw new Error(
        `dx-styles: cascade.sublayers names ${describe(name)}, which is not a sublayer name: each sublayer is one CSS identifier without dots and not a CSS-wide keyword, such as "contrast".`,
      );
    }

    if (seen.has(name)) {
      throw new Error(`dx-styles: cascade.sublayers lists "${name}" twice. List each sublayer once.`);
    }

    seen.add(name);
  }

  const names = value as readonly string[];
  const missing = ROLE_SUBLAYERS.filter((role) => !seen.has(role));
  if (missing.length > 0) {
    throw new Error(
      `dx-styles: cascade.sublayers ${JSON.stringify(names)} lacks the role${missing.length > 1 ? "s" : ""} ${missing.map((role) => `"${role}"`).join(" and ")}. cascade always declares the roles "tokens", "themes" and "components", in that order, and extra names may go anywhere around them: add ${missing.length > 1 ? "them" : "it"} to the list.`,
    );
  }

  const roles = names.filter((name) => ROLE_SUBLAYERS.includes(name));
  if (roles.some((role, index) => role !== ROLE_SUBLAYERS[index])) {
    throw new Error(
      `dx-styles: cascade.sublayers ${JSON.stringify(names)} lists the roles out of order. cascade always declares the roles "tokens", "themes" and "components", in that order, and extra names may go anywhere around them: list them as ${JSON.stringify(roles.toSorted((left, right) => ROLE_SUBLAYERS.indexOf(left) - ROLE_SUBLAYERS.indexOf(right)))}.`,
    );
  }

  return [...names];
}

function readAfter(value: unknown): readonly string[] {
  if (value === undefined) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new Error(
      `dx-styles: cascade.after must be a list of the layers of the kits this build is built on, such as ["acme"], got ${describe(value)}.`,
    );
  }

  return [...(value as readonly string[])];
}

function readPreprocessor(value: unknown): CascadePreprocessor {
  if (value === undefined || value === "stylis") {
    return "stylis";
  }

  if (value === "none") {
    return "none";
  }

  throw new Error(
    `dx-styles: cascade.preprocessor must be "stylis" or "none", got ${describe(value)}. Set "none" when WyW runs with preprocessor: "none" or with a custom preprocessor that leaves nested statements in place; otherwise leave it out.`,
  );
}

/**
 * Parses the `cascade` option of the dx-styles processor options; undefined
 * without it. Throws the option's build errors.
 */
export function parseCascadeOption(
  dxStyles: Readonly<Record<string, unknown>>,
  output: "atomic" | "semantic",
): CascadeConfig | undefined {
  const { cascade } = dxStyles;

  if (cascade === undefined) {
    return undefined;
  }

  if (!isPlainObject(cascade)) {
    throw new Error(
      `dx-styles: processors.dxStyles.cascade must be an object such as { layer: "acme" }, got ${describe(cascade)}.`,
    );
  }

  for (const key of Object.keys(cascade)) {
    if (APPLICATION_LAYER_KEYS.has(key)) {
      throw new Error(
        `dx-styles: cascade.${key} is not an option: the library's CSS never names the application's layers. Applications write the statement that orders their layers and yours (see "The application's statement" in the dx-styles docs), and checkCascade({ anchors }) reports a wrong order in development.`,
      );
    }

    if (!KNOWN_CASCADE_KEYS.includes(key)) {
      throw new Error(
        `dx-styles: cascade has an unknown key "${key}". Known keys: ${KNOWN_CASCADE_KEYS.join(", ")}.`,
      );
    }
  }

  if (!isCssLayerName(cascade.layer)) {
    throw new Error(
      `dx-styles: cascade.layer must be a CSS layer name such as "acme" or "vendor.acme" (CSS identifiers joined by dots, none a CSS-wide keyword), got ${describe(cascade.layer)}.`,
    );
  }

  if (dxStyles.layer !== undefined) {
    throw new Error(
      `dx-styles: processors.dxStyles sets both layer and cascade. cascade.layer takes the name of the layer option and adds the roles and the order statement: remove layer, or remove cascade to keep one layer without sublayers.`,
    );
  }

  if (output === "atomic") {
    throw new Error(
      `dx-styles: cascade is not available with output: "atomic". An atom's name carries no layer, so a layered build and an unlayered build would share atoms on one page. A library that wants layers ships the semantic output: remove output: "atomic", or remove cascade.`,
    );
  }

  return {
    after: readAfter(cascade.after),
    layer: cascade.layer,
    preprocessor: readPreprocessor(cascade.preprocessor),
    sublayers: readSublayers(cascade.sublayers),
  };
}

/**
 * The order statement of a build: every library layer below this kit (its
 * chain), base first, then the build's own sublayers, inside a block of its
 * layer. The block matters where CSS files are joined: cssnano may move the
 * rules after it into an earlier block, and what then ends the file has to end
 * by itself. PostCSS prints a statement at the end of a file without its
 * semicolon, which breaks the next file.
 */
export function cascadeStatement(
  cascade: Pick<CascadeConfig, "layer" | "sublayers">,
  chain: readonly string[],
): string {
  const below = chain.length > 0 ? `@layer ${chain.join(", ")}; ` : "";

  return `${below}@layer ${cascade.layer} { @layer ${cascade.sublayers.join(", ")}; }`;
}

// ---------------------------------------------------------------------------
// The keys of a style under `cascade`.
// ---------------------------------------------------------------------------

/** The at-rules a style may hold nested under `cascade.preprocessor: "none"`. */
const NESTABLE_AT_RULES = new Set(["container", "layer", "media", "starting-style", "supports"]);
/** The at-rules whose block holds no rules of the styled element: `$rtl` writes nothing inside them. */
const NON_ELEMENT_AT_RULES = new Set([
  "counter-style",
  "font-face",
  "font-feature-values",
  "font-palette-values",
  "keyframes",
  "page",
  "position-try",
  "property",
  "view-transition",
]);
/** The at-rules that dx-styles knows; any other gets the message for an unknown at-rule. */
const KNOWN_AT_RULES = new Set([...NESTABLE_AT_RULES, ...NON_ELEMENT_AT_RULES, "scope"]);

const GLOBAL_BLOCK_KEY = ":global()";
/** The key that `$rtl` reads as `&:dir(rtl)` inside a `":global()"` block. */
const RTL_ANCESTOR_KEY = ":dir(rtl) &";
// What a selector holds as text: an escaped character, a comment, a quoted string.
const SELECTOR_LITERAL_PATTERN = /\\.|\/\*.*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/gsu;

/** The `$rtl` state of a style object, as the transform keeps it: `$noflip` disables every level below it. */
export interface RtlState {
  readonly disabled: boolean;
  readonly enabled: boolean;
}

/** The state of a style object whose sides stay as the author wrote them. */
export const NO_RTL: RtlState = { disabled: true, enabled: false };

export interface StyleKeyCheck {
  /** Undefined for the atomic output, which only needs the check of the `:global()` keys. */
  readonly cascade?: Pick<CascadeConfig, "layer" | "preprocessor">;
  /** The `$rtl` state of a style object below a parent of the given state, by the transform's rule. */
  readonly nextRtlState: (style: StyleObject, inherited: RtlState) => RtlState;
  /** The call and its node, as the errors name it: `css() "button"`. */
  readonly place: string;
}

interface AtRuleKey {
  /** The at-keyword in lower case, without a vendor prefix: `keyframes`. */
  readonly name: string;
  /** The text after the at-keyword, trimmed. */
  readonly prelude: string;
}

function readAtRuleKey(key: string): AtRuleKey | null {
  const match = /^@(?:-[a-z]+-)?([\w-]+)(.*)$/isu.exec(key.trim());
  return match === null ? null : { name: match[1].toLowerCase(), prelude: match[2].trim() };
}

/** Whether a key is an at-rule whose block holds no rules of the styled element, such as `@keyframes`. */
export function isNonElementAtRule(key: string): boolean {
  const atRule = readAtRuleKey(key);
  return atRule !== null && NON_ELEMENT_AT_RULES.has(atRule.name);
}

function isGlobalName(prelude: string): boolean {
  return /^:global\(.*\)$/su.test(prelude);
}

function isNestedStyle(value: unknown): value is StyleObject {
  return isStyleObject(value);
}

function noneMessage(place: string, key: string, name: string, componentsLayer: string): string {
  const fileRoute = `write the rule in a CSS file inside @layer ${componentsLayer} { … }.`;
  const stays =
    "With cascade.preprocessor \"none\" the rule stays inside the style rule, where CSS does not allow it, and browsers drop it.";

  if (name === "keyframes") {
    return `dx-styles: ${place} uses "${key}". ${stays} Use keyframes(), or build with WyW's stylis preprocessor and write the key at the top level of the style.`;
  }

  if (name === "scope") {
    return `dx-styles: ${place} uses "${key}". With cascade.preprocessor "none" the rule stays nested in the style rule, where it styles matching elements inside the styled element, not the styled element inside a scope root as with stylis. Build with WyW's stylis preprocessor, or ${fileRoute}`;
  }

  if (name === "font-feature-values" || !KNOWN_AT_RULES.has(name)) {
    return `dx-styles: ${place} uses "${key}". ${stays} Write the rule in a CSS file inside @layer ${componentsLayer} { … }.`;
  }

  return `dx-styles: ${place} uses "${key}". ${stays} Build with WyW's stylis preprocessor, or ${fileRoute}`;
}

/** The index of the last character of the comment that starts at `start`. */
export function findCommentEnd(selector: string, start: number): number {
  const end = selector.indexOf("*/", start + 2);
  return end === -1 ? selector.length : end + 1;
}

/** The items of a selector list, split at its top-level commas. */
export function splitSelectorItems(selector: string): string[] {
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

/** Whether an entry of a style object that is no nested style writes a declaration. */
function isDeclaration(key: string, value: unknown): boolean {
  return !key.startsWith("$") && !key.startsWith("@") && value !== undefined && value !== null && value !== false;
}

interface WalkState {
  /**
   * Where the style object stands to a `":global()"` block: outside one, in it
   * with no selector key between (`"top"`), or below a selector key of it.
   */
  readonly globalBlock: "nested" | "outside" | "top";
  /** The keys above this style object, outermost first. */
  readonly path: readonly string[];
  /** The `$rtl` state of the style object that holds the keys. */
  readonly rtl: RtlState;
  /** Whether a selector key is among the keys above. */
  readonly underSelector: boolean;
}

/** The nearest selector key above, or the innermost key when none is a selector. */
function nearestSelectorKey(path: readonly string[]): string | undefined {
  return [...path].reverse().find((key) => !key.trim().startsWith("@")) ?? path[path.length - 1];
}

/** A selector or a value without its comments, and with `_` for each escaped character and quoted string. */
export function stripLiterals(text: string): string {
  return text.replace(SELECTOR_LITERAL_PATTERN, (literal) => (literal.startsWith("/*") ? "" : "_"));
}

/** A selector without its comments. */
function stripComments(selector: string): string {
  return selector.replace(SELECTOR_LITERAL_PATTERN, (literal) => (literal.startsWith("/*") ? "" : literal));
}

/**
 * Whether a key holds `:global(`, also with a comment or white space in the name, which stylis takes out
 * before WyW reads the key, and also in a comment or a string, where some versions of WyW read it too.
 */
function hasGlobal(key: string): boolean {
  return [key, stripComments(key)].some((text) => /:\s*global\(/u.test(text));
}

/** A selector as the keys for right-to-left are compared: with single spaces and one spelling of `:dir(rtl)`. */
export function normalizeSelector(selector: string): string {
  return stripLiterals(selector)
    .trim()
    .replace(/\s+/gu, " ")
    .replace(/:dir\( ?rtl ?\)/giu, ":dir(rtl)");
}

/** Whether `&` stands in a selector outside comments and quoted strings. */
function hasAmpersand(selector: string): boolean {
  return stripLiterals(selector).includes("&");
}

/** Whether an item of a selector key has an `&` past its start, which WyW before 2.9 misreads below a global selector. */
function hasAmpersandPastStart(key: string): boolean {
  return splitSelectorItems(key).some((item) => stripLiterals(item).trim().includes("&", 1));
}

/** Whether a selector is `:dir(rtl) &`. */
export function isRtlAncestorKey(selector: string): boolean {
  return normalizeSelector(selector) === RTL_ANCESTOR_KEY;
}

/**
 * Whether a key holds what the author wrote for right-to-left, which keeps its
 * sides: `:dir(rtl) &`, or `&:dir(rtl)`, also right before a pseudo-element.
 */
export function isAuthoredRtlKey(key: string): boolean {
  return splitSelectorItems(key).every(
    (item) =>
      isRtlAncestorKey(item) ||
      /^&:dir\(rtl\)(?:$|::|:(?:after|before|first-letter|first-line))/u.test(
        normalizeSelector(item),
      ),
  );
}

/**
 * Whether an item of a global selector is empty, or has a combinator with nothing before or after
 * it. Depending on its version, WyW writes the item as it is, cuts it off or drops the rule.
 */
function hasOpenEnd(selector: string): boolean {
  return splitSelectorItems(selector).some((item) => /^(?:$|[+>~])|[+>~]$/u.test(stripLiterals(item).trim()));
}

/** Checks a selector key inside a `":global()"` block, where WyW before 2.9 reads `&` only at the start of a nested key. */
function checkGlobalBlockKey(key: string, state: WalkState, rtl: RtlState, place: string): void {
  if (hasGlobal(key)) {
    throw new Error(
      `dx-styles: ${place} uses "${key}" inside a ":global()" block. The keys of a ":global()" block are already global selectors, and WyW before 2.9 leaves a :global() in them as text, which browsers drop. Write the selector without :global() (".acme-chip" instead of ":global(.acme-chip)").`,
    );
  }

  const isTop = state.globalBlock === "top";

  if (isTop && hasAmpersand(key)) {
    throw new Error(
      `dx-styles: ${place} uses "${key}" directly inside a ":global()" block. The block has no element for & to stand for, so the rule styles nothing or too much. Move a rule of this style's element out of the block ("& > .acme-chip"), and write a rule of the whole page without & (".acme-chip").`,
    );
  }

  if (isTop && hasOpenEnd(key)) {
    throw new Error(
      `dx-styles: ${place} uses "${key}" directly inside a ":global()" block. An item of the selector is empty, or has a combinator with nothing before or after it. Depending on the version of WyW, the rule is lost or applies to more elements. Move a rule of this style's element out of the block ("& > .acme-chip"), and write a rule of the whole page as the whole selector (".acme-list > .acme-chip", or ":scope > .acme-chip" in @scope).`,
    );
  }

  if (isTop || (rtl.enabled && isRtlAncestorKey(key))) {
    return;
  }

  if (hasAmpersandPastStart(key)) {
    throw new Error(
      `dx-styles: ${place} uses "${key}" inside "${nearestSelectorKey(state.path)}" in a ":global()" block. WyW before 2.9 reads & in the keys of that block only at the start of a selector: it drops the text before it and breaks a second &. Write the whole selector as a key of the block (".acme-dark .acme-chip").`,
    );
  }
}

/** Checks a selector key: outside a `":global()"` block it holds no `:global(`, unless it is the key of the block. */
function checkGlobalKey(key: string, state: WalkState, rtl: RtlState, place: string): void {
  if (state.globalBlock !== "outside") {
    checkGlobalBlockKey(key, state, rtl, place);
  } else if (hasGlobal(key) && state.underSelector) {
    throw new Error(
      `dx-styles: ${place} uses "${key}" inside "${nearestSelectorKey(state.path)}". WyW can drop the selector around a :global() rule, which then applies without its condition. Write one key without :global(): ".acme-dark &:hover" for an element around this one, "&:hover .acme-chip" for an element inside it.`,
    );
  } else if (hasGlobal(key) && key.trim() !== GLOBAL_BLOCK_KEY) {
    throw new Error(
      `dx-styles: ${place} uses "${key}". Versions of WyW read :global() keys in different ways, so one form builds: the whole key ":global()", at the top level of a style or inside an at-rule key, with selectors of the whole page as its keys ({ ":global()": { ".acme-chip": { … } } }). A rule of this style's element needs no :global(), since class names in a key stay as you write them: ".acme-dark &" (also in place of "& :global(.acme-dark)"), "&.acme-on", "& > .acme-chip".`,
    );
  }
}

/** Checks an at-rule key under `cascade`; the atomic output carries every at-rule as the semantic one does. */
function checkAtRuleKey(
  key: string,
  atRule: AtRuleKey,
  path: readonly string[],
  place: string,
  cascade: Pick<CascadeConfig, "layer" | "preprocessor">,
): void {
  const componentsLayer = `${cascade.layer}.components`;

  if (cascade.preprocessor === "none") {
    if (!NESTABLE_AT_RULES.has(atRule.name)) {
      throw new Error(noneMessage(place, key, atRule.name, componentsLayer));
    }
  } else if (atRule.name === "font-feature-values") {
    throw new Error(
      `dx-styles: ${place} uses "${key}". WyW's stylis preprocessor drops its @styleset, @stylistic and @swash blocks, and the rule when no other block is left. Write it in a CSS file inside @layer ${componentsLayer} { … }.`,
    );
  } else if (atRule.name === "keyframes" && path.length > 0 && !isGlobalName(atRule.prelude)) {
    throw new Error(
      `dx-styles: ${place} uses "${key}" inside "${path[path.length - 1]}". WyW renames a @keyframes rule there but not the animations that use it, so they never run. Write the key at the top level of the style, or use keyframes().`,
    );
  }
}

function checkStyleKeys(style: StyleObject, state: WalkState, check: StyleKeyCheck): void {
  const rtl = check.nextRtlState(style, state.rtl);
  // The atomic output takes WyW's stylis preprocessor for granted.
  const isStylis = check.cascade?.preprocessor !== "none";

  for (const [key, value] of Object.entries(style)) {
    if (!isNestedStyle(value)) {
      if (state.globalBlock === "top" && isStylis && isDeclaration(key, value)) {
        throw new Error(
          `dx-styles: ${check.place} sets "${key}" directly inside a ":global()" block. The block has no selector of its own, so the rule is lost. Write the declaration under a selector ({ ":global()": { ".acme-chip": { … } } }).`,
        );
      }

      continue;
    }

    const atRule = readAtRuleKey(key);

    if (atRule !== null) {
      if (check.cascade !== undefined) {
        checkAtRuleKey(key, atRule, state.path, check.place, check.cascade);
      }

      if (atRule.name === "keyframes") {
        continue;
      }
    } else if (isStylis) {
      checkGlobalKey(key, state, rtl, check.place);
    }

    const isGlobalBlock = key.trim() === GLOBAL_BLOCK_KEY;
    const globalBlock =
      isGlobalBlock ? "top"
      : state.globalBlock === "top" && atRule === null ? "nested"
      : state.globalBlock;
    const isNonElement = isNonElementAtRule(key);
    checkStyleKeys(
      value,
      {
        // The descriptors of @font-face or @page need no selector.
        globalBlock: isNonElement ? "outside" : globalBlock,
        path: [...state.path, key],
        rtl: isAuthoredRtlKey(key) || isNonElement ? NO_RTL : rtl,
        underSelector: state.underSelector || (atRule === null && !isGlobalBlock),
      },
      check,
    );
  }
}

function nestedLayerReason(prelude: string, insideReset: boolean, isBlock: boolean): string | null {
  if (!isBlock) {
    return "a @layer statement is not allowed in a style";
  }

  if (insideReset) {
    return "a @layer inside reset is not allowed";
  }

  if (prelude.length === 0) {
    return "an anonymous @layer is not allowed";
  }

  if (prelude.includes(",") || prelude.includes(".")) {
    return "a dotted name or a name list is not allowed";
  }

  return prelude === "reset" ? null : "another name is not allowed";
}

function checkNestedLayers(
  style: StyleObject,
  path: readonly string[],
  insideReset: boolean,
  check: StyleKeyCheck & Required<Pick<StyleKeyCheck, "cascade">>,
): void {
  for (const [key, value] of Object.entries(style)) {
    const atRule = readAtRuleKey(key);

    if (atRule?.name === "layer") {
      const reason = nestedLayerReason(atRule.prelude, insideReset, isNestedStyle(value));

      if (reason !== null) {
        throw new Error(
          `dx-styles: ${check.place} uses "${key}". Under cascade a style may open one nested layer, @layer reset { … }, which lands in ${check.cascade.layer}.components.reset and ranks below the component rules; ${reason}. Rename the layer reset if it normalizes the library's own parts, or keep the layer option, without cascade, for free nested layer names.`,
        );
      }
    }

    if (isNestedStyle(value) && atRule?.name !== "keyframes") {
      checkNestedLayers(value, [...path, key], insideReset || atRule?.name === "layer", check);
    }
  }
}

/**
 * Checks the `:global()` keys of a style alone. A form that passes, with valid selectors, selects the
 * same elements on every WyW from 2.7.2 on with stylis 4.4, and the atomizer reads it as WyW does.
 */
export function checkGlobalStyleKeys(style: StyleObject, check: StyleKeyCheck): void {
  checkStyleKeys(
    style,
    {
      globalBlock: "outside",
      path: [],
      rtl: { disabled: false, enabled: false },
      underSelector: false,
    },
    check,
  );
}

/**
 * Checks the keys of a style under `cascade`: first the at-rule keys (under
 * `"none"` every key but five; under stylis the two keys that stylis breaks)
 * and the `:global()` keys that not every WyW reads as written, then the nested layers, of which
 * only `@layer reset` is allowed.
 */
export function checkCascadeStyleKeys(
  style: StyleObject,
  check: StyleKeyCheck & Required<Pick<StyleKeyCheck, "cascade">>,
): void {
  checkGlobalStyleKeys(style, check);
  checkNestedLayers(style, [], false, check);
}
