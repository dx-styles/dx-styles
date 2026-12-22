import { describe, expect, test } from "vitest";

import { renderCase, type Frame } from "../render";
import { element, loadFixture, requireFeatures, type Fixture } from "./cases";

// Anchor positioning with global names: @position-try of a popup in the library layer, a global
// view-transition-group rule, one anchor name used by several instances (anchor-scope, per-instance
// names, the implicit anchor of a popover), one @position-try name in two places, and
// @starting-style with ::backdrop. Each case renders its sheets as the probe page does (a 640×300
// iframe, the sheets, the body, a style recalc), runs the page's actions and expects the reads that
// Chrome 158 gave. The @position-try rules are compared whole as the page serializes them.
//
// Two cases are not from the probe page. "absolute like their triggers" had fixed popups there, and
// engines differ on those: with no positioned ancestor, Firefox lets a fixed popup anchor to every
// absolutely positioned trigger of the page and takes the last one, as css-position-3 orders the
// viewport and the initial containing block (w3c/csswg-drafts#13468); Chromium and WebKit take the
// nearest trigger before the popup. "triggers in the flow" is new: there Chromium takes the last
// trigger, as the anchor code of Firefox and WebKit reads too, so the order in the document does not
// keep a popup on its own trigger. The values of both were confirmed in the suite's Chromium.
//
// In the test names, the verbatim rule is the first, top-level part of a module's CSS, outside every
// style rule, and the layer block is the library's layer block of one style,
// `@layer acme.components{…}`.

interface AnchorRead {
  readonly k: string;
  readonly kind: string;
  readonly a?: string;
  readonly e?: string;
  readonly s?: string;
  readonly p?: string;
  readonly text?: string;
  readonly how?: "show" | "showModal";
}

type Action = readonly [kind: string, ...selectors: string[]];

interface AnchorCase {
  readonly name: string;
  readonly sheets: readonly number[];
  readonly body: string;
  readonly act?: readonly Action[];
  readonly reads: readonly AnchorRead[];
  readonly checks: readonly string[];
  readonly expect: Readonly<Record<string, string>>;
}

function rect(frame: Frame, selector: string | undefined) {
  const r = element(frame.document, selector).getBoundingClientRect();
  return {
    t: Math.round(r.top),
    b: Math.round(r.bottom),
    l: Math.round(r.left),
  };
}

type AnyRule = CSSRule & {
  readonly cssRules?: CSSRuleList;
  readonly selectorText?: string;
};

function walk(rules: CSSRuleList, out: AnyRule[]): AnyRule[] {
  for (const rule of Array.from(rules) as AnyRule[]) {
    out.push(rule);
    if (rule.cssRules) walk(rule.cssRules, out);
  }
  return out;
}

function allRules(frame: Frame): AnyRule[] {
  return Array.from(frame.document.styleSheets).flatMap((sheet) =>
    walk(sheet.cssRules, []),
  );
}

const reads: Record<string, (frame: Frame, read: AnchorRead) => string> = {
  gapAbove: (frame, read) =>
    String(rect(frame, read.a).t - rect(frame, read.e).b),
  below(frame, read) {
    const a = rect(frame, read.a);
    const e = rect(frame, read.e);
    return `${e.t - a.b},${e.l - a.l}`;
  },
  prop: (frame, read) =>
    frame.window
      .getComputedStyle(element(frame.document, read.s))
      .getPropertyValue(read.p ?? "")
      .trim(),
  ptRules: (frame) =>
    JSON.stringify(
      allRules(frame)
        .filter((rule) => rule.constructor.name === "CSSPositionTryRule")
        .map((rule) => rule.cssText),
    ),
  hasText: (frame, read) =>
    allRules(frame).some(
      (rule) =>
        rule.constructor.name === "CSSStyleRule" &&
        (rule.selectorText ?? "").includes(read.text ?? ""),
    )
      ? "yes"
      : "no",
  dialogOpen(frame, read) {
    const dialog = element<HTMLDialogElement>(frame.document, read.s);
    void frame.window.getComputedStyle(dialog).opacity;
    if (read.how === "showModal") dialog.showModal();
    else dialog.show();
    const style = frame.window.getComputedStyle(dialog);
    const backdrop = frame.window.getComputedStyle(dialog, "::backdrop");
    return `opacity ${Number(style.opacity).toFixed(2)}; backdrop ${backdrop.backgroundColor}`;
  },
};

const actions: Record<string, (frame: Frame, ...selectors: string[]) => void> =
  {
    showPopover: (frame, selector) => element(frame.document, selector).showPopover(),
    showPopoverSource: (frame, selector, source) =>
      element(frame.document, selector).showPopover({
        source: element(frame.document, source),
      } as ShowPopoverOptions),
    click: (frame, selector) => element(frame.document, selector).click(),
  };

function run(frame: Frame, entry: AnchorCase): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (const [kind, ...selectors] of entry.act ?? []) {
      const act = actions[kind];
      if (!act) {
        throw new Error(`Unknown action ${kind}`);
      }
      act(frame, ...selectors);
    }
  } catch (error) {
    out.actError = String(error);
  }
  for (const read of entry.reads) {
    try {
      const kind = reads[read.kind];
      if (!kind) {
        throw new Error(`Unknown read ${read.kind}`);
      }
      out[read.k] = kind(frame, read);
    } catch (error) {
      out[read.k] = `ERR ${String(error)}`;
    }
  }
  return out;
}

const fixture = await loadFixture<Fixture<AnchorCase>>("anchors.json");

for (const group of fixture.groups) {
  describe(group.title, () => {
    for (const entry of group.cases) {
      test(entry.name, async (context) => {
        await requireFeatures(context, entry.checks);
        const values = await renderCase(
          {
            order: "sheets-body-recalc",
            sheets: entry.sheets.map((index) => fixture.sheets[index]),
            body: entry.body,
            bodyAttrs: 'style="margin:0"',
            frameStyle: "width:640px;height:300px;border:0;display:block",
          },
          (frame) => run(frame, entry),
        );
        expect(values).toEqual(entry.expect);
      });
    }
  });
}
