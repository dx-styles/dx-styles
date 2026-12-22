import { describe, expect, test, type TestContext } from "vitest";
import { commands } from "vitest/browser";

import { renderCase, type Frame } from "../render";
import { element, loadFixture, requireFeatures, startCase, type Fixture } from "./cases";

/** A read of the probe page; `kind` names the function of `READS` that takes it. */
interface KeyRead {
  readonly key: string;
  readonly kind: keyof typeof READS;
  readonly sel?: string;
  readonly el?: string;
  readonly anchor?: string;
  readonly control?: string;
  readonly family?: string;
  readonly text?: string;
  readonly prop?: string;
  readonly action?: string;
}

interface KeyCase {
  readonly name: string;
  readonly sheets: readonly number[];
  readonly body: string;
  readonly reads: readonly KeyRead[];
  readonly checks?: readonly string[];
  /** A text-width case: its reads are judged by the predicate of the page, not by the raw width. */
  readonly widths?: "font" | "counter";
  readonly expect: Readonly<Record<string, string>>;
}

// At-rule keys of a style (`@keyframes`, `@font-face`, `@property`, `@counter-style`, `@page`,
// `@font-feature-values`, `@position-try`, `@font-palette-values`) and the group rules CSS allows
// inside a style rule (`@media`, `@supports`, `@container`, `@layer`, `@scope`, `@starting-style`),
// through each extraction path and minifier, the same at-rules written by hand, and what a nested
// `@scope` means against the form stylis writes. Each case renders its sheets into an empty
// 600x300 document before its body, as the probe pages do, and expects Chrome 158's reads.
//
// In the test names, the role statement is the library's
// `@layer acme.tokens,acme.themes,acme.components;`, and an at-rule hoisted out of the style follows
// the style rule at the top level instead of sitting inside it. The combinations whose CSS
// Lightning CSS refused to parse are left out.
const fixture = await loadFixture<
  Fixture<KeyCase> & { readonly fontPlaceholder: string }
>("at-rule-keys.json");

// The font of the `@font-face` cases comes from the installed `next`; the command checks its sha1.
let font: Promise<string> | undefined;
async function sheetsOf(entry: KeyCase): Promise<string[]> {
  const sheets = entry.sheets.map((index) => fixture.sheets[index]);
  if (!sheets.some((css) => css.includes(fixture.fontPlaceholder))) {
    return sheets;
  }
  font ??= commands.fontBase64();
  const data = await font;
  return sheets.map((css) => css.replaceAll(fixture.fontPlaceholder, data));
}

interface Box {
  readonly t: number;
  readonly b: number;
  readonly w: number;
}

function rect(document: Document, selector: string | undefined): Box {
  const element = document.querySelector(selector ?? "");
  if (!element) {
    throw new Error(`No element matches ${selector}`);
  }
  const box = element.getBoundingClientRect();
  return {
    t: Math.round(box.top),
    b: Math.round(box.bottom),
    w: Math.round(box.width),
  };
}

// The fields of the CSSOM rules that the page's dump reads, by the name of each rule's interface.
interface DumpedRule {
  readonly constructor: { readonly name: string };
  readonly cssText: string;
  readonly cssRules?: CSSRuleList;
  readonly selectorText?: string;
  readonly style?: CSSStyleDeclaration;
  readonly nameList?: ArrayLike<string>;
  readonly name?: string;
  readonly keyText?: string;
  readonly syntax?: string;
  readonly inherits?: boolean;
  readonly initialValue?: string | null;
  readonly system?: string;
  readonly symbols?: string;
  readonly fontFamily?: string;
  readonly basePalette?: string;
  readonly conditionText?: string;
  readonly start?: string;
}

/** The page's own dump of the CSSOM, which `hasRule` searches. */
function dump(rules: CSSRuleList): string[] {
  const out: string[] = [];
  for (const rule of Array.from(rules)) {
    const x = rule as unknown as DumpedRule;
    const t = x.constructor.name;
    const css = x.style?.cssText ?? "";
    let head: string;
    if (t === "CSSStyleRule") head = `${x.selectorText}{${css}}`;
    else if (t === "CSSLayerStatementRule")
      head = `@layer ${Array.from(x.nameList ?? []).join(",")};`;
    else if (t === "CSSLayerBlockRule") head = `@layer ${x.name}`;
    else if (t === "CSSKeyframesRule")
      head = `@keyframes ${x.name}{${Array.from(x.cssRules ?? [])
        .map((k) => {
          const frame = k as unknown as DumpedRule;
          return `${frame.keyText}{${frame.style?.cssText ?? ""}}`;
        })
        .join("")}}`;
    else if (t === "CSSFontFaceRule")
      head = `@font-face{${css.replace(/base64,[A-Za-z0-9+/=]+/g, "base64,…")}}`;
    else if (t === "CSSPropertyRule")
      head = `@property ${x.name}{syntax:${x.syntax};inherits:${x.inherits};initial-value:${String(x.initialValue)}}`;
    else if (t === "CSSCounterStyleRule")
      head = `@counter-style ${x.name}{system:${x.system};symbols:${x.symbols}}`;
    else if (t === "CSSPageRule") head = `@page ${x.selectorText}{${css}}`;
    // White space is collapsed to one space, as in Chrome's form of this rule: Firefox's
    // serialization of a feature block (Stylo's `font_feature_values_rule.rs`) puts line breaks
    // around its declarations.
    else if (t === "CSSFontFeatureValuesRule")
      head = `@font-feature-values ${x.fontFamily}{${String(x.cssText)
        .replace(/\s+/g, " ")
        .replace(/^[^{]*\{/, "")
        .slice(0, 100)}`;
    else if (t === "CSSFontPaletteValuesRule")
      head = `@font-palette-values ${x.name}{font-family:${x.fontFamily};base-palette:${x.basePalette}}`;
    else if (t === "CSSPositionTryRule") head = `@position-try ${x.name}{${css}}`;
    else if (t === "CSSStartingStyleRule") head = "@starting-style";
    else if (t === "CSSNestedDeclarations") head = `{${css}}`;
    else if (t === "CSSMediaRule") head = `@media ${x.conditionText}`;
    else if (t === "CSSSupportsRule") head = `@supports ${x.conditionText}`;
    else if (t === "CSSContainerRule") head = `@container ${x.conditionText}`;
    else if (t === "CSSScopeRule") head = `@scope (${x.start})`;
    else head = `${t}:${String(x.cssText || "").slice(0, 120)}`;
    out.push(
      head +
        (x.cssRules && x.cssRules.length && t !== "CSSKeyframesRule"
          ? `[${dump(x.cssRules).join(" ")}]`
          : ""),
    );
  }
  return out;
}

function dumpAll(document: Document): string[] {
  return Array.from(document.styleSheets).map((sheet) =>
    dump(sheet.cssRules).join(" "),
  );
}

// The reads of the probe page, in the order and with the waits the page has.
const READS = {
  // A paused animation at -50s of 100s from opacity 0 to 1: 0.50 when the keyframes apply.
  anim({ document, window }: Frame, r: KeyRead): string {
    const target = element(document, r.sel);
    const opacity = Number(window.getComputedStyle(target).opacity).toFixed(2);
    const names = target
      .getAnimations()
      .map((a) => (a as CSSAnimation).animationName)
      .join(",");
    return `${opacity}|anims=${names || "none"}`;
  },
  // Loads the family, then the width of the element against a fallback-only control.
  async font({ document }: Frame, r: KeyRead): Promise<string> {
    let loaded: string;
    try {
      loaded = String((await document.fonts.load(`20px ${r.family}`)).length);
    } catch (error) {
      loaded = `ERR ${String(error)}`;
    }
    await document.fonts.ready;
    return `faces=${loaded}|w=${rect(document, r.sel).w}|fallback=${rect(document, r.control).w}`;
  },
  width({ document }: Frame, r: KeyRead): string {
    return String(rect(document, r.el).w);
  },
  gapAbove({ document }: Frame, r: KeyRead): string {
    return String(rect(document, r.anchor).t - rect(document, r.el).b);
  },
  prop({ document, window }: Frame, r: KeyRead): string {
    return window
      .getComputedStyle(element(document, r.sel))
      .getPropertyValue(r.prop ?? "")
      .trim();
  },
  opacity({ document, window }: Frame, r: KeyRead): string {
    const target = element(document, r.sel);
    void window.getComputedStyle(target).opacity;
    if (r.action === "showPopover") target.showPopover();
    return Number(window.getComputedStyle(target).opacity).toFixed(2);
  },
  // Searches the page's own dump of the CSSOM; the dump itself is not compared.
  hasRule({ document }: Frame, r: KeyRead): string {
    return JSON.stringify(dumpAll(document)).includes(r.text ?? "")
      ? "yes"
      : "no";
  },
};

async function readAll(
  frame: Frame,
  reads: readonly KeyRead[],
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const r of reads) {
    try {
      out[r.key] = await READS[r.kind](frame, r);
    } catch (error) {
      out[r.key] = `ERR ${String(error)}`;
    }
  }
  return out;
}

// The predicates by which the page judges its text-width reads.
const FONT_READ = /^faces=(\d+)\|w=(\d+)\|fallback=(\d+)$/;
function fontApplied(read: string | undefined): boolean {
  const m = FONT_READ.exec(String(read));
  return Boolean(m) && Number(m?.[1]) >= 1 && m?.[2] !== m?.[3];
}
function fontWidths(read: string | undefined): Record<string, number> {
  const parts = Object.fromEntries(
    String(read)
      .split("|")
      .map((part) => part.split("=")),
  ) as Record<string, string | undefined>;
  return {
    faces: Number(parts.faces),
    w: Number(parts.w),
    fallback: Number(parts.fallback),
  };
}
const counterApplied = (read: string | undefined) => Number(read) > 60;

async function runCase(context: TestContext, entry: KeyCase) {
  if (entry.checks) {
    await requireFeatures(context, entry.checks);
  } else {
    await startCase(context);
  }
  const values = await renderCase(
    {
      order: "sheets-recalc-body",
      sheets: await sheetsOf(entry),
      body: entry.body,
      bodyAttrs: 'style="margin:0"',
      frameStyle: "width:600px;height:300px;border:0;display:block",
    },
    (frame) => readAll(frame, entry.reads),
  );
  // A read that failed would judge as "not applied": each width read must be a measurement first.
  if (entry.widths === "font") {
    context.task.meta.widths = fontWidths(values.font);
    expect(values.font).toMatch(FONT_READ);
    expect(fontApplied(values.font)).toBe(fontApplied(entry.expect.font));
  } else if (entry.widths === "counter") {
    context.task.meta.widths = { width: Number(values.width) };
    expect(Number(values.width)).toBeGreaterThan(0);
    expect(counterApplied(values.width)).toBe(
      counterApplied(entry.expect.width),
    );
  } else {
    expect(values).toEqual(entry.expect);
  }
}

for (const group of fixture.groups) {
  describe(group.title, () => {
    for (const entry of group.cases) {
      test(entry.name, (context) => runCase(context, entry));
    }
  });
}
