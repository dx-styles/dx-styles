import { describe, expect, test } from "vitest";

import { renderCase, type Frame } from "../render";
import { element, loadFixture, requireFeatures, type Fixture } from "./cases";

// Newer CSS through the extraction and the minifiers: @starting-style on a style, a popover and a
// dialog, @position-try, anchor names with position-area, anchor() and anchor-size(), anchor-scope
// and view transitions, then overlapping anchor-positioning declarations. Each case renders its
// sheets as the probe pages do (a 600×300 iframe, the sheets, a style recalc, then the body) and
// expects the reads that Chrome 158 gave. Of the stylesheet object model a case compares only
// whether a rule text is present, as the pages read it. The control "absolute like their triggers"
// had fixed popups on the probe page; anchors.test.ts says why it changed.
//
// In the test names, the statement is the library's role statement in full names,
// `@layer acme.tokens,acme.themes,acme.components;`, and the verbatim rule is the first, top-level
// part of a module's CSS, outside every style rule. The combinations whose CSS Lightning CSS
// refused to parse are left out.

interface AtRuleRead {
  readonly key: string;
  readonly kind: string;
  readonly sel?: string;
  readonly action?: string;
  readonly text?: string;
  readonly anchor?: string;
  readonly el?: string;
  readonly prop?: string;
}

interface AtRuleCase {
  readonly name: string;
  readonly sheets: readonly number[];
  readonly body: string;
  readonly reads: readonly AtRuleRead[];
  readonly checks: readonly string[];
  readonly expect: Readonly<Record<string, string>>;
}

interface Box {
  readonly t: number;
  readonly b: number;
  readonly l: number;
  readonly w: number;
}

function rect(frame: Frame, selector: string | undefined): Box {
  const r = element(frame.document, selector).getBoundingClientRect();
  return {
    t: Math.round(r.top),
    b: Math.round(r.bottom),
    l: Math.round(r.left),
    w: Math.round(r.width),
  };
}


type AnyRule = CSSRule & {
  readonly cssRules?: CSSRuleList;
  readonly name?: string;
  readonly nameList?: readonly string[];
  readonly selectorText?: string;
  readonly style?: CSSStyleDeclaration;
};

// The probe pages' own text of the stylesheet object model, searched for a rule text.
function dump(rules: CSSRuleList): string[] {
  const out: string[] = [];
  for (const rule of Array.from(rules) as AnyRule[]) {
    const type = rule.constructor.name;
    let head: string;
    if (type === "CSSStyleRule") {
      head = `${rule.selectorText}{${rule.style?.cssText}}`;
    } else if (type === "CSSLayerStatementRule") {
      head = `@layer ${[...(rule.nameList ?? [])].join(",")};`;
    } else if (type === "CSSLayerBlockRule") {
      head = `@layer ${rule.name}`;
    } else if (type === "CSSStartingStyleRule") {
      head = "@starting-style";
    } else if (type === "CSSPositionTryRule") {
      head = `@position-try ${rule.name}{${rule.style?.cssText}}`;
    } else if (type === "CSSNestedDeclarations") {
      head = `{${rule.style?.cssText}}`;
    } else {
      head = `${type}:${String(rule.cssText || "").slice(0, 120)}`;
    }
    const children = rule.cssRules;
    out.push(
      head + (children && children.length ? `[${dump(children).join(" ")}]` : ""),
    );
  }
  return out;
}

function dumpAll(frame: Frame): string[] {
  return Array.from(frame.document.styleSheets).map((sheet) =>
    dump(sheet.cssRules).join(" "),
  );
}

const reads: Record<string, (frame: Frame, read: AtRuleRead) => string> = {
  opacity(frame, read) {
    const e = element(frame.document, read.sel);
    void frame.window.getComputedStyle(e).opacity;
    if (read.action === "showPopover") e.showPopover();
    if (read.action === "show") element<HTMLDialogElement>(frame.document, read.sel).show();
    return Number(frame.window.getComputedStyle(e).opacity).toFixed(2);
  },
  // anchor.top - el.bottom: the gap when the element sits above the anchor
  gapAbove(frame, read) {
    const a = rect(frame, read.anchor);
    const e = rect(frame, read.el);
    return String(a.t - e.b);
  },
  // el.top - anchor.bottom, el.left - anchor.left: 0,0 when the element sits below the anchor
  below(frame, read) {
    const a = rect(frame, read.anchor);
    const e = rect(frame, read.el);
    return `${e.t - a.b},${e.l - a.l}`;
  },
  width(frame, read) {
    return String(rect(frame, read.el).w);
  },
  showPopovers(frame) {
    const all = Array.from(
      frame.document.querySelectorAll<HTMLElement>("[popover]"),
    );
    all.forEach((e) => void frame.window.getComputedStyle(e).opacity);
    all.forEach((e) => e.showPopover());
    return String(all.length);
  },
  prop(frame, read) {
    return frame.window
      .getComputedStyle(element(frame.document, read.sel))
      .getPropertyValue(read.prop ?? "")
      .trim();
  },
  hasRule(frame, read) {
    return JSON.stringify(dumpAll(frame)).includes(read.text ?? "")
      ? "yes"
      : "no";
  },
};

function readAll(
  frame: Frame,
  list: readonly AtRuleRead[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const read of list) {
    try {
      const kind = reads[read.kind];
      if (!kind) {
        throw new Error(`Unknown read ${read.kind}`);
      }
      out[read.key] = kind(frame, read);
    } catch (error) {
      out[read.key] = `ERR ${String(error)}`;
    }
  }
  return out;
}

const fixture = await loadFixture<Fixture<AtRuleCase>>("at-rules.json");

for (const group of fixture.groups) {
  describe(group.title, () => {
    for (const entry of group.cases) {
      test(entry.name, async (context) => {
        await requireFeatures(context, entry.checks);
        const values = await renderCase(
          {
            order: "sheets-recalc-body",
            sheets: entry.sheets.map((index) => fixture.sheets[index]),
            body: entry.body,
            bodyAttrs: 'style="margin:0"',
            frameStyle: "width:600px;height:300px;border:0;display:block",
          },
          (frame) => readAll(frame, entry.reads),
        );
        expect(values).toEqual(entry.expect);
      });
    }
  });
}
