import { isPlainObject, isStyleObject, type StyleObject } from "../style-primitives.js";

/**
 * The `cascade` option of the processors: its parsing and errors, the roles and
 * their ranges, the order statement, and the checks of the keys of a style that
 * a build under `cascade` cannot carry. Only the build reads it.
 */

/** The roles that dx-styles fixes, in ascending priority. */
export const ROLE_SUBLAYERS: readonly string[] = ["tokens", "themes", "components"];

/** The sublayer a call routes to, by role name; `"none"` for calls outside layers. */
export type CascadeRole = "components" | "none" | "themes";

export type CascadePreprocessor = "none" | "stylis";

export interface CascadeConfig {
  readonly after: readonly string[];
  readonly layer: string;
  readonly preprocessor: CascadePreprocessor;
  readonly sublayers: readonly string[];
}

const KNOWN_CASCADE_KEYS = ["layer", "sublayers", "after", "preprocessor"];
const APPLICATION_LAYER_KEYS = new Set(["anchors", "placement"]);

// Dot-separated CSS identifiers, without escapes.
const IDENTIFIER_PATTERN = /^(?:--|-?[A-Za-z_\u0080-\u{10FFFF}])[\w\u0080-\u{10FFFF}-]*$/u;
// A CSS-wide keyword in a layer name makes the whole @layer rule invalid, and
// the browser would drop every style inside it.
const CSS_WIDE_KEYWORDS = new Set(["inherit", "initial", "revert", "revert-layer", "revert-rule", "unset"]);

function isLayerSegment(value: string): boolean {
  return IDENTIFIER_PATTERN.test(value) && !CSS_WIDE_KEYWORDS.has(value.toLowerCase());
}

/** A CSS layer name: CSS identifiers joined by dots, none a CSS-wide keyword. */
export function isCssLayerName(value: unknown): value is string {
  return typeof value === "string" && value.split(".").every(isLayerSegment);
}

/** A sublayer name: one CSS identifier without dots, not a CSS-wide keyword. */
export function isSublayerName(value: unknown): value is string {
  return typeof value === "string" && isLayerSegment(value);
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
      `dx-styles: cascade.sublayers is empty. cascade always declares the roles "tokens", "themes" and "components": leave sublayers out for those three, add your own names around them, or use the 1.x layer option for one layer without sublayers.`,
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
      `dx-styles: processors.dxStyles sets both layer and cascade. cascade.layer takes the name of the 1.x layer option and adds the roles and the order statement: remove layer, or remove cascade to keep the 1.x output.`,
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

/** The full names of a build's own sublayers, in their order. */
export function sublayerNames(cascade: Pick<CascadeConfig, "layer" | "sublayers">): string[] {
  return cascade.sublayers.map((sublayer) => `${cascade.layer}.${sublayer}`);
}

/**
 * The order statement of a build: every library layer below this kit (its
 * chain), base first, then the build's own sublayers in full.
 */
export function cascadeStatement(
  cascade: Pick<CascadeConfig, "layer" | "sublayers">,
  chain: readonly string[],
): string {
  return `@layer ${[...chain, ...sublayerNames(cascade)].join(", ")};`;
}

/** The layer a call of a role routes to, in full; undefined outside layers. */
export function roleLayer(cascade: Pick<CascadeConfig, "layer">, role: CascadeRole): string | undefined {
  return role === "none" ? undefined : `${cascade.layer}.${role}`;
}

export type ThemeCall = "createGlobalTheme" | "createTheme";

/**
 * The range rule of the theme calls: `createGlobalTheme()` may name any
 * declared sublayer before `components`; `createTheme()` may name `themes` or
 * a declared sublayer between `themes` and `components`. Throws an error that
 * names the range otherwise.
 */
export function checkSublayerRange(
  call: ThemeCall,
  sublayer: string,
  sublayers: readonly string[] = ROLE_SUBLAYERS,
): void {
  const themes = sublayers.indexOf("themes");
  const components = sublayers.indexOf("components");
  const range =
    call === "createGlobalTheme"
      ? sublayers.slice(0, components)
      : sublayers.slice(themes, components);

  if (!range.includes(sublayer)) {
    const description =
      call === "createGlobalTheme"
        ? `a sublayer declared before "components"`
        : `"themes", or a sublayer declared between "themes" and "components"`;
    throw new Error(
      `dx-styles: ${call}() names the sublayer ${JSON.stringify(sublayer)}, outside its range: ${description} (here: ${range.join(", ")}).`,
    );
  }
}

// ---------------------------------------------------------------------------
// The keys of a style under `cascade`.
// ---------------------------------------------------------------------------

/** The at-rules a style may hold nested under `cascade.preprocessor: "none"`. */
const NESTABLE_AT_RULES = new Set(["container", "layer", "media", "starting-style", "supports"]);
/** The at-rules whose block holds no rules of the styled element: `$rtl` mirrors nothing inside them. */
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
const GLOBAL_PATTERN = /:global\(/u;
/** The key that `$rtl` reads as `&:dir(rtl)` inside a `":global()"` block. */
const RTL_ANCESTOR_KEY = ":dir(rtl) &";
// What a selector holds as text: an escaped character, a comment, a quoted string.
const SELECTOR_LITERAL_PATTERN = /\\.|\/\*.*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/gsu;

/** The `$rtl` state of a style object, as the transform keeps it: `$noflip` disables every level below it. */
export interface RtlState {
  readonly disabled: boolean;
  readonly enabled: boolean;
}

export interface StyleKeyCheck {
  readonly cascade: Pick<CascadeConfig, "layer" | "preprocessor">;
  /** Whether `$rtl` would mirror a declaration of this style object (its override is a nested key). */
  readonly mirrorsUnderRtl: (style: StyleObject) => boolean;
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

/**
 * The index after the ")" that closes the bracket opened at `open`, or null
 * when none does. It reads a comment as text on purpose: WyW and stylis do, so
 * a quote or a bracket in a comment moves the end for them as it does here.
 */
function findClosingBracket(text: string, open: number): null | number {
  let depth = 0;
  let quote: null | string = null;

  for (let index = open; index < text.length; index += 1) {
    const char = text[index];

    if (quote !== null) {
      if (char === "\\") {
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
    } else if (char === "\\") {
      index += 1;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;

      if (depth === 0) {
        return index + 1;
      }
    }
  }

  return null;
}

interface GlobalItem {
  /** The text after the first `:global(…)`, trimmed. */
  readonly after: string;
  /** The text before the first `:global(`, with the white space on its right. */
  readonly before: string;
  /** Whether the bracket of the first `:global(` closes. */
  readonly closed: boolean;
  /** The selector inside the first `:global(…)`, trimmed. */
  readonly inner: string;
}

export function readGlobalItem(item: string): GlobalItem | null {
  const trimmed = item.trim();
  const at = trimmed.indexOf(":global(");

  if (at === -1) {
    return null;
  }

  const open = at + ":global".length;
  const close = findClosingBracket(trimmed, open);
  const end = close ?? trimmed.length;

  return {
    after: trimmed.slice(end).trim(),
    before: trimmed.slice(0, at),
    closed: close !== null,
    inner: trimmed.slice(open + 1, end - 1).trim(),
  };
}

/** Whether an entry of a style object that is no nested style writes a declaration. */
function isDeclaration(key: string, value: unknown): boolean {
  return !key.startsWith("$") && !key.startsWith("@") && value !== undefined && value !== null && value !== false;
}

/** Whether a selector key lies below this style object, through at-rule keys other than `@keyframes`. */
function hasNestedSelectorKey(style: StyleObject): boolean {
  return Object.entries(style).some(([key, value]) => {
    if (!isNestedStyle(value)) {
      return false;
    }

    if (!key.trim().startsWith("@")) {
      return true;
    }

    return readAtRuleKey(key)?.name !== "keyframes" && hasNestedSelectorKey(value);
  });
}

/** Whether the transform mirrors a declaration of this style object or of an at-rule key below it. */
function mirrorsAtAnyAtRuleDepth(style: StyleObject, inherited: RtlState, check: StyleKeyCheck): boolean {
  const state = check.nextRtlState(style, inherited);

  return (
    (state.enabled && check.mirrorsUnderRtl(style)) ||
    Object.entries(style).some(
      ([key, value]) =>
        key.trim().startsWith("@") &&
        !isNonElementAtRule(key) &&
        isNestedStyle(value) &&
        mirrorsAtAnyAtRuleDepth(value, state, check),
    )
  );
}

interface WalkState {
  /**
   * Where the style object stands to a `":global()"` block: outside one, in it
   * with no selector key between (`"top"`), or below a selector key of it.
   */
  readonly globalBlock: "nested" | "outside" | "top";
  /** The key above with a `:global() <selector>` item, below which WyW reads `&` only at the start of a selector. */
  readonly globalSelectorKey: null | string;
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

function globalKeyMessage(place: string, key: string): string {
  return `dx-styles: ${place} uses "${key}". WyW keeps only the selector inside :global(…) and drops the rest of the key and every selector nested under it, so the rule styles the wrong element. Write the selectors as keys inside a ":global()" block ({ ":global()": { ".acme-chip": { … } } }), or, for a condition on an ancestor of this style's element, a key without :global() (".acme-dark &").`;
}

/** The selector without its comments, and with `_` for each escaped character and quoted string. */
function stripLiterals(selector: string): string {
  return selector.replace(SELECTOR_LITERAL_PATTERN, (literal) => (literal.startsWith("/*") ? "" : "_"));
}

/** Whether `&` stands in a selector outside comments and quoted strings. */
function hasAmpersand(selector: string): boolean {
  return stripLiterals(selector).includes("&");
}

/** Whether an item of a selector key has an `&` past its start, which WyW misreads below a global selector. */
function hasAmpersandPastStart(key: string): boolean {
  return splitSelectorItems(key).some((item) => stripLiterals(item).trim().includes("&", 1));
}

/** Whether a selector key is `:dir(rtl) &`, with any white space. */
function isRtlAncestorKey(key: string): boolean {
  return key.trim().replace(/\s+/gu, " ") === RTL_ANCESTOR_KEY;
}

/** Whether an item of a selector list is `:global() <selector>`: a global selector, as a key of a block is. */
function isGlobalSelectorItem(item: string): boolean {
  return /^:global\(\)\s(?!.*:global\()/su.test(item.trim());
}

/** Whether a quote or a round bracket in a comment inside `:global(…)` moves the end of the brackets. */
function isBrokenByComment(item: string, global: GlobalItem): boolean {
  const text = global.closed ? global.inner : item.trim().slice(global.before.length + ":global(".length);
  const rest = stripLiterals(text);

  if (rest.includes("/*")) {
    return true;
  }

  if (!global.closed) {
    return (text.match(SELECTOR_LITERAL_PATTERN) ?? []).some((literal) => /^\/\*.*["'()]/su.test(literal));
  }

  // The brackets closed with the comments read as text: without them the quotes and brackets must still pair.
  return findClosingBracket(`(${rest})`, 0) !== rest.length + 2;
}

/** Checks a selector key inside a `":global()"` block, where WyW reads `&` only at the start of a nested key. */
function checkGlobalBlockKey(key: string, state: WalkState, rtl: RtlState, place: string): void {
  if (GLOBAL_PATTERN.test(key)) {
    throw new Error(
      `dx-styles: ${place} uses "${key}" inside a ":global()" block. The keys of a ":global()" block are already global selectors, and WyW leaves a :global() in them as text, which browsers drop. Write the selector without :global() (".acme-chip" instead of ":global(.acme-chip)").`,
    );
  }

  const isTop = state.globalBlock === "top";

  if (isTop && hasAmpersand(key)) {
    throw new Error(
      `dx-styles: ${place} uses "${key}" directly inside a ":global()" block. The block has no element for & to stand for, and WyW drops the & with the text next to it. Write the whole selector without & (".acme-chip").`,
    );
  }

  if (isTop || (rtl.enabled && isRtlAncestorKey(key))) {
    return;
  }

  // The second test refuses a comment before `&` as well: `$rtl` does not know
  // `/* x */ &:dir(rtl)` as the right-to-left key and would mirror its values.
  if (hasAmpersandPastStart(key) || splitSelectorItems(key).some((item) => hasAmpersand(item.trim().slice(1)))) {
    throw new Error(
      `dx-styles: ${place} uses "${key}" inside "${nearestSelectorKey(state.path)}" in a ":global()" block. WyW reads & in the keys of that block only at the start of a selector: it drops the text before it and breaks a second &. Write the whole selector as a key of the block (".acme-dark .acme-chip").`,
    );
  }
}

function checkGlobalKey(
  key: string,
  value: StyleObject,
  state: WalkState,
  rtl: RtlState,
  check: StyleKeyCheck,
): void {
  if (state.globalBlock !== "outside") {
    checkGlobalBlockKey(key, state, rtl, check.place);
    return;
  }

  if (state.underSelector && GLOBAL_PATTERN.test(key)) {
    throw new Error(
      `dx-styles: ${check.place} uses "${key}" inside "${nearestSelectorKey(state.path)}". WyW drops the parent selector of a :global() rule, so the rule applies without its condition. Write the condition into the selectors of a ":global()" block at the top level of the style.`,
    );
  }

  if (state.globalSelectorKey !== null && hasAmpersandPastStart(key)) {
    if (rtl.enabled && isRtlAncestorKey(key)) {
      throw new Error(
        `dx-styles: ${check.place} uses "${key}" below "${state.globalSelectorKey}" in a style with $rtl. $rtl reads ":dir(rtl) &" as "&:dir(rtl)" only in a ":global()" block; here WyW drops the text before &, so the right-to-left rule also applies in left-to-right. Write "&:dir(rtl)".`,
      );
    }

    throw new Error(
      `dx-styles: ${check.place} uses "${key}" below "${state.globalSelectorKey}". WyW reads & below a ":global() <selector>" key only at the start of a selector: it drops the text before it and breaks a second &. Write the whole selector as a key of a ":global()" block (".acme-dark .acme-chip"), or, if it needs & for this style's element, as a key without :global() (".acme-page .acme-dark &").`,
    );
  }

  if (key.trim() === GLOBAL_BLOCK_KEY) {
    return;
  }

  let form: string | undefined;

  for (const item of splitSelectorItems(key)) {
    const global = readGlobalItem(item);

    if (global === null) {
      continue;
    }

    if (isBrokenByComment(item, global)) {
      throw new Error(
        `dx-styles: ${check.place} uses "${key}". WyW reads a quote or a round bracket in a comment inside :global(…) as part of the selector, so it drops the whole style or writes CSS that does not parse and breaks the rules after it. Remove the comment from the brackets, or the quote or bracket from the comment.`,
      );
    }

    if (!global.closed) {
      throw new Error(
        `dx-styles: ${check.place} uses "${key}", whose :global( has no closing bracket. WyW then drops the whole style or leaves the bracket open in the CSS, and the rules after it are lost. Close the bracket (":global(.acme-chip)").`,
      );
    }

    const before = global.before.trim();
    const isBlockSelector = isGlobalSelectorItem(item);

    if (global.inner.length === 0 && !isBlockSelector) {
      throw new Error(
        `dx-styles: ${check.place} uses "${key}". WyW reads :global() as a block of global selectors only when it is the whole key. Write the selectors as keys inside a ":global()" block ({ ":global()": { ".acme-chip": { … } } }).`,
      );
    }

    if (hasAmpersand(global.inner)) {
      throw new Error(
        `dx-styles: ${check.place} uses "${key}". WyW leaves & inside :global(…) as text, and browsers read it there as the root element, so the rule styles the wrong element. Write & outside the brackets: ".acme-dark &" for a condition on an ancestor of this style's element, "&.acme-on" for a state of it.`,
      );
    }

    if (!isBlockSelector && (global.after.length > 0 || (before !== "" && before !== "&"))) {
      throw new Error(globalKeyMessage(check.place, key));
    }

    if (global.before === "&") {
      throw new Error(
        `dx-styles: ${check.place} uses "${key}". WyW drops an & with no space after it before :global(…), so the rule applies to every element that matches the selector. Write the selector after & without :global() ("&.acme-on").`,
      );
    }

    if (before === "&" && splitSelectorItems(global.inner).length > 1) {
      throw new Error(
        `dx-styles: ${check.place} uses "${key}". Of a list inside & :global(…) WyW joins only the last selector to this style's element, so the others apply to the whole page. Write an item for each selector ("& :global(.acme-dark), & :global(.acme-dim)").`,
      );
    }

    form ??= before;

    if (form !== before) {
      throw new Error(
        `dx-styles: ${check.place} uses "${key}". WyW gives every :global(…) of a selector list the form of the first one, with or without &, so the others style the wrong element. Write a key for each form.`,
      );
    }

    if (!isBlockSelector && (hasNestedSelectorKey(value) || mirrorsAtAnyAtRuleDepth(value, rtl, check))) {
      throw new Error(globalKeyMessage(check.place, key));
    }
  }
}

function checkAtRuleKeys(style: StyleObject, state: WalkState, check: StyleKeyCheck): void {
  const rtl = check.nextRtlState(style, state.rtl);
  const componentsLayer = `${check.cascade.layer}.components`;

  for (const [key, value] of Object.entries(style)) {
    if (!isNestedStyle(value)) {
      if (state.globalBlock === "top" && check.cascade.preprocessor === "stylis" && isDeclaration(key, value)) {
        throw new Error(
          `dx-styles: ${check.place} sets "${key}" directly inside a ":global()" block. The block has no selector of its own, so browsers drop the rule. Write the declaration under a selector ({ ":global()": { ".acme-chip": { … } } }).`,
        );
      }

      continue;
    }

    const atRule = readAtRuleKey(key);

    if (atRule !== null) {
      if (check.cascade.preprocessor === "none") {
        if (!NESTABLE_AT_RULES.has(atRule.name)) {
          throw new Error(noneMessage(check.place, key, atRule.name, componentsLayer));
        }
      } else if (atRule.name === "font-feature-values") {
        throw new Error(
          `dx-styles: ${check.place} uses "${key}". WyW's stylis preprocessor drops its @styleset, @stylistic and @swash blocks, and the rule when no other block is left. Write it in a CSS file inside @layer ${componentsLayer} { … }.`,
        );
      } else if (
        atRule.name === "keyframes" &&
        state.path.length > 0 &&
        !isGlobalName(atRule.prelude)
      ) {
        throw new Error(
          `dx-styles: ${check.place} uses "${key}" inside "${state.path[state.path.length - 1]}". WyW renames a @keyframes rule there but not the animations that use it, so they never run. Write the key at the top level of the style, or use keyframes().`,
        );
      }

      if (atRule.name === "keyframes") {
        continue;
      }
    } else if (check.cascade.preprocessor === "stylis") {
      checkGlobalKey(key, value, state, rtl, check);
    }

    const isGlobalBlock = key.trim() === GLOBAL_BLOCK_KEY;
    const globalBlock =
      isGlobalBlock ? "top"
      : state.globalBlock === "top" && atRule === null ? "nested"
      : state.globalBlock;
    const isNonElement = isNonElementAtRule(key);
    const globalSelectorKey =
      atRule === null && splitSelectorItems(key).some(isGlobalSelectorItem) ? key : state.globalSelectorKey;
    checkAtRuleKeys(
      value,
      {
        // The descriptors of @font-face or @page need no selector.
        globalBlock: isNonElement ? "outside" : globalBlock,
        globalSelectorKey: isNonElement ? null : globalSelectorKey,
        path: [...state.path, key],
        rtl,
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
  check: StyleKeyCheck,
): void {
  for (const [key, value] of Object.entries(style)) {
    const atRule = readAtRuleKey(key);

    if (atRule?.name === "layer") {
      const reason = nestedLayerReason(atRule.prelude, insideReset, isNestedStyle(value));

      if (reason !== null) {
        throw new Error(
          `dx-styles: ${check.place} uses "${key}". Under cascade a style may open one nested layer, @layer reset { … }, which lands in ${check.cascade.layer}.components.reset and ranks below the component rules; ${reason}. Rename the layer reset if it normalizes the library's own parts, or keep the 1.x layer option, without cascade, for free nested layer names.`,
        );
      }
    }

    if (isNestedStyle(value) && atRule?.name !== "keyframes") {
      checkNestedLayers(value, [...path, key], insideReset || atRule?.name === "layer", check);
    }
  }
}

/**
 * Checks the keys of a style under `cascade`: first the at-rule keys (under
 * `"none"` every key but five; under stylis the two keys that stylis breaks)
 * and the `:global()` keys that WyW breaks, then the nested layers, of which
 * only `@layer reset` is allowed.
 */
export function checkCascadeStyleKeys(style: StyleObject, check: StyleKeyCheck): void {
  checkAtRuleKeys(
    style,
    {
      globalBlock: "outside",
      globalSelectorKey: null,
      path: [],
      rtl: { disabled: false, enabled: false },
      underSelector: false,
    },
    check,
  );
  checkNestedLayers(style, [], false, check);
}
