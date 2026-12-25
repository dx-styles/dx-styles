// One reading of built CSS for every row of the pipeline matrix. A row looks at the rules of the
// parsed CSS, never at substrings of the file, and never counts rules: a build may repeat a block
// of rules, and a minifier may drop the repeats.
import { parse, type AtRule, type Container, type Rule } from "postcss";

export interface CssRule {
  /** The selectors of the rule's selector list, whitespace collapsed. */
  readonly selectors: readonly string[];
  /** Declarations without a vendor prefix in the property or the value, by property. */
  readonly declarations: ReadonlyMap<string, string>;
  /** The enclosing at-rules, outermost first, as `@name params` with whitespace removed. */
  readonly atRules: readonly string[];
  /** The rule's position over all files, in file order. */
  readonly index: number;
}

const vendorPrefix = /(^|[\s,(])-(webkit|moz|ms|o)-/i;

function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of selector) {
    if (char === "(" || char === "[") depth += 1;
    if (char === ")" || char === "]") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter((part) => part !== "");
}

function enclosingAtRules(rule: Rule): string[] {
  const atRules: string[] = [];
  let parent: Container | undefined = rule.parent as Container | undefined;
  while (parent && parent.type !== "root") {
    if (parent.type === "atrule") {
      const atRule = parent as AtRule;
      atRules.unshift(
        `@${atRule.name.toLowerCase()}${atRule.params.replace(/\s+/g, "")}`,
      );
    }
    parent = parent.parent as Container | undefined;
  }
  return atRules;
}

/** The style rules of the files, in order. */
export function readRules(files: readonly string[]): CssRule[] {
  const rules: CssRule[] = [];
  for (const text of files) {
    parse(text).walkRules((rule) => {
      const declarations = new Map<string, string>();
      rule.each((node) => {
        if (node.type !== "decl") return;
        const property = node.prop.toLowerCase();
        if (vendorPrefix.test(property) || vendorPrefix.test(node.value))
          return;
        declarations.set(property, node.value.trim());
      });
      rules.push({
        selectors: splitSelectorList(rule.selector),
        declarations,
        atRules: enclosingAtRules(rule),
        index: rules.length,
      });
    });
  }
  return rules;
}

/** `rgb(1, 2, 3)`, `rgb(1 2 3)`, `#010203` and `#123` as `1,2,3`; other values unchanged. */
export function normalizeColor(value: string): string {
  const text = value.trim().toLowerCase();
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/.exec(text);
  if (rgb) return `${Number(rgb[1])},${Number(rgb[2])},${Number(rgb[3])}`;
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(text);
  if (long)
    return [long[1], long[2], long[3]]
      .map((hex) => parseInt(hex, 16))
      .join(",");
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(text);
  if (short)
    return [short[1], short[2], short[3]]
      .map((hex) => parseInt(hex + hex, 16))
      .join(",");
  return text;
}

/** Whether `selector` holds a class whose name starts with `prefix`. */
export function hasClass(selector: string, prefix: string): boolean {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
  return new RegExp(`\\.${escaped}[\\w-]*`).test(selector);
}

export const webkitThumb = "::-webkit-slider-thumb";
export const mozThumb = "::-moz-range-thumb";

/**
 * Problems with the engine pseudo-element rules of one style: the rules whose selectors hold a
 * class starting with `classPrefix` and one of the two thumbs. Empty when no rule holds both thumbs
 * in its selector list and each thumb has a rule that declares `color` as `color`.
 */
export function pseudoElementProblems(
  rules: readonly CssRule[],
  classPrefix: string,
  color: string,
): string[] {
  const problems: string[] = [];
  const own = rules.filter((rule) =>
    rule.selectors.some((selector) => hasClass(selector, classPrefix)),
  );
  for (const rule of own) {
    const hasWebkit = rule.selectors.some((selector) =>
      selector.includes(webkitThumb),
    );
    const hasMoz = rule.selectors.some((selector) =>
      selector.includes(mozThumb),
    );
    if (hasWebkit && hasMoz) {
      problems.push(`one rule holds both thumbs: ${rule.selectors.join(", ")}`);
    }
  }
  for (const thumb of [webkitThumb, mozThumb]) {
    const found = own.some(
      (rule) =>
        rule.selectors.some((selector) => selector.includes(thumb)) &&
        normalizeColor(rule.declarations.get("color") ?? "") ===
          normalizeColor(color),
    );
    if (!found)
      problems.push(`no ${classPrefix} rule for ${thumb} with color ${color}`);
  }
  return problems;
}

/** Whether a rule of the style selects `::picker(select)` inside `@supports (appearance: base-select)`. */
export function hasPickerRuleInSupports(
  rules: readonly CssRule[],
  classPrefix: string,
): boolean {
  return rules.some(
    (rule) =>
      rule.selectors.some(
        (selector) =>
          hasClass(selector, classPrefix) &&
          selector.includes("::picker(select)"),
      ) &&
      rule.atRules.some(
        (atRule) => atRule === "@supports(appearance:base-select)",
      ),
  );
}

/**
 * Problems with the order of a recipe's rules: by first and by last occurrence, the base comes
 * before every listed axis rule and every axis rule before the compound variant. `recipeClass` is
 * the recipe's class prefix (`button_`), the parts are its suffixes (`__base`).
 * Another recipe of the same name counts only when it has the compound variant too: the CSS files
 * of a build come here in the order of their names, not in their load order.
 */
export function recipeOrderProblems(
  rules: readonly CssRule[],
  recipeClass: string,
  parts: {
    readonly base: string;
    readonly axes: readonly string[];
    readonly compound: string;
  },
): string[] {
  const names = new Set(
    rules.flatMap((rule) =>
      rule.selectors.flatMap((selector) =>
        [...selector.matchAll(new RegExp(`\\.(${recipeClass}[a-z0-9]+)${parts.compound}(?![\\w-])`, "gu"))].map(
          ([, name]) => name,
        ),
      ),
    ),
  );
  const recipeName = names.size === 0 ? `${recipeClass}[a-z0-9]+` : `(?:${[...names].join("|")})`;
  const positions = (suffix: string) => {
    const pattern = new RegExp(`\\.${recipeName}${suffix}(?![\\w-])`);
    return rules
      .filter((rule) =>
        rule.selectors.some((selector) => pattern.test(selector)),
      )
      .map((rule) => rule.index);
  };
  const problems: string[] = [];
  const base = positions(parts.base);
  const compound = positions(parts.compound);
  if (base.length === 0) problems.push(`no ${parts.base} rule`);
  if (compound.length === 0) problems.push(`no ${parts.compound} rule`);
  for (const axis of parts.axes) {
    const axisPositions = positions(axis);
    if (axisPositions.length === 0) {
      problems.push(`no ${axis} rule`);
      continue;
    }
    if (base.length === 0 || compound.length === 0) continue;
    for (const [label, pick] of [
      ["first", (list: number[]) => Math.min(...list)],
      ["last", (list: number[]) => Math.max(...list)],
    ] as const) {
      if (
        !(
          pick(base) < pick(axisPositions) &&
          pick(axisPositions) < pick(compound)
        )
      ) {
        problems.push(
          `${label} occurrences out of order: base ${pick(base)}, ${axis} ${pick(axisPositions)}, compound ${pick(compound)}`,
        );
      }
    }
  }
  return problems;
}

export type SideForm = "language" | "logical" | "other";

/**
 * How the build wrote the side of a `$rtl` style: `logical` when one rule of the class declares
 * `padding-inline-start` and none a left or right padding, `language` when every rule with a side
 * asks for the language of the page.
 */
export function sideForm(rules: readonly CssRule[], classPrefix: string): SideForm {
  const sides = ["padding-inline-start", "padding-left", "padding-right"].map((property) =>
    rules
      .filter((rule) => rule.declarations.get(property) === "4px")
      .flatMap((rule) => rule.selectors.filter((selector) => hasClass(selector, classPrefix))),
  );
  const [logical, ...physical] = sides;
  if (logical.length === 1 && !logical[0].includes(":") && physical.flat().length === 0) return "logical";
  return logical.length === 0 && physical.every((selectors) => selectors.length > 0 && selectors.every((selector) => selector.includes(":lang(")))
    ? "language"
    : "other";
}

export type DirectionForm = "kept" | "rewritten" | "missing" | "other";

/**
 * How the build wrote the right-to-left rule of a style: the rule whose selectors hold a class
 * starting with `classPrefix` and that declares `padding-right`. `kept` when every such selector
 * still uses `:dir(rtl)`, `rewritten` when it became `:is(:lang(…))` and no `:dir(` is left.
 */
export function directionForm(
  rules: readonly CssRule[],
  classPrefix: string,
): DirectionForm {
  const selectors = rules
    .filter((rule) => rule.declarations.get("padding-right") === "4px")
    .flatMap((rule) =>
      rule.selectors.filter((selector) => hasClass(selector, classPrefix)),
    );
  if (selectors.length === 0) return "missing";
  if (selectors.every((selector) => selector.includes(":dir(rtl)")))
    return "kept";
  if (
    selectors.every(
      (selector) =>
        selector.includes(":is(:lang(") && !selector.includes(":dir("),
    )
  )
    return "rewritten";
  return "other";
}
