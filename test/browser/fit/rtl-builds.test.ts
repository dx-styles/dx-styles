import { describe, expect, test } from "vitest";

import { renderCase, type Frame } from "../render";
import {
  hasFeatures,
  LANG_THROUGH_HOST,
  loadFixture,
  requireFeatures,
  supportedForms,
  type Fixture,
} from "./cases";

// RTL overrides on built CSS: the output of a default Vite 8 build of an application, of builds
// with `build.cssTarget`, with `DirSelector` excluded from Lightning CSS, with `build.cssMinify` and
// with `css.transformer`, and of a default Vite 8 library build; the specificity of each element
// override in the application builds, named by the selector as written; the builds of other bundlers, of a
// utility framework and of a kit library; and an element below the top of a shadow tree. Every
// style puts `padding-left: 4px` on its element and mirrors it to `padding-right: 4px` under its RTL
// selector. Each case expects the values that Chrome 158 gave.

interface Style {
  readonly key: string;
  readonly className: string;
  readonly pseudo?: boolean;
  readonly checks: readonly string[];
}

interface BuildCase {
  readonly name: string;
  readonly sheets: readonly number[];
  readonly htmlAttrs: string;
  /** The light-DOM body, with `{E}` where the styled elements go. */
  readonly body?: string;
  /** The template of one styled element, with `{C}` for its classes. */
  readonly tpl?: string;
  /** The attributes of the shadow host, for a case in a shadow tree. */
  readonly hostAttrs?: string;
  readonly styles: number;
  readonly checks: readonly string[];
  readonly expect: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}

interface SpecificityCase {
  readonly name: string;
  readonly sheets: readonly number[];
  readonly className: string;
  readonly checks: readonly string[];
  readonly expect: string;
}

type Group = {
  readonly title: string;
  /** The extra read of the group: the element's `direction`, or the base `padding-left`. */
  readonly read?: "direction" | "base";
  readonly styleSets?: readonly (readonly Style[])[];
};

const fixture = await loadFixture<
  Fixture<BuildCase & SpecificityCase> & { readonly groups: readonly Group[] }
>("rtl-builds.json");

// The languages that the builds which rewrite `:dir()` match with `:lang()`, one per `:lang()`.
const langSelector =
  ":lang(ae),:lang(ar),:lang(arc),:lang(bcc),:lang(bqi),:lang(ckb),:lang(dv),:lang(fa),:lang(glk),:lang(he),:lang(ku),:lang(mzn),:lang(nqo),:lang(pnb),:lang(ps),:lang(sd),:lang(ug),:lang(ur),:lang(yi)";

function readStyle(
  frame: Frame,
  element: Element,
  style: Style,
  read: Group["read"],
): Record<string, unknown> {
  const { window } = frame;
  if (!read) {
    return {
      m: window.getComputedStyle(element).paddingRight === "4px",
      dir: element.matches(":dir(rtl)"),
    };
  }
  const computed = style.pseudo
    ? window.getComputedStyle(element, "::before")
    : window.getComputedStyle(element);
  const elementDirRtl = element.matches(":dir(rtl)");
  const elementLangRtl = element.matches(`:is(${langSelector})`);
  return read === "direction"
    ? {
        mirrored: computed.paddingRight === "4px",
        elementDirRtl,
        elementLangRtl,
        direction: window.getComputedStyle(element).direction,
      }
    : {
        mirrored: computed.paddingRight === "4px",
        base: computed.paddingLeft,
        elementDirRtl,
        elementLangRtl,
      };
}

// In a shadow tree of a page with `lang="ar"`, the elements have that language only through their
// host. Where the engine does not pass it on, the builds that rewrite `:dir()` to `:lang()` are not
// run, and the others leave out the `elementLangRtl` read; each records the check in `meta.skipped`.
function buildTest(group: Group, entry: BuildCase) {
  test(entry.name, async (context) => {
    const css = entry.sheets.map((index) => fixture.sheets[index]).join("");
    const shadow = entry.hostAttrs !== undefined;
    const langThroughHost = shadow && /\blang=/.test(entry.htmlAttrs);
    const rewritesDir = css.includes(":lang(");
    await requireFeatures(
      context,
      langThroughHost && rewritesDir ? [...entry.checks, LANG_THROUGH_HOST] : entry.checks,
    );
    // Only the groups with an extra read have the `elementLangRtl` read.
    const readLang =
      !langThroughHost || !group.read || (await hasFeatures(context, [LANG_THROUGH_HOST]));
    const all = group.styleSets?.[entry.styles] ?? [];
    const styles = await supportedForms(context, all);
    const marker = group.read ? "k-" : "t-";
    const classes = (style: Style) => `${style.className} ${marker}${style.key}`;
    const withoutLang = (values: Readonly<Record<string, unknown>> | undefined) => {
      if (readLang || !values) return values;
      return Object.fromEntries(
        Object.entries(values).filter(([key]) => key !== "elementLangRtl"),
      );
    };
    let root: ShadowRoot | undefined;
    const read = await renderCase(
      shadow
        ? {
            order: "whole-document",
            htmlAttrs: entry.htmlAttrs,
            sheets: [],
            body: `<div><div id="host" ${entry.hostAttrs}></div></div>`,
          }
        : {
            order: "whole-document",
            htmlAttrs: entry.htmlAttrs,
            sheets: [css],
            body: (entry.body ?? "").replace("{E}", () =>
              all
                .map((style) =>
                  (entry.tpl ?? '<span class="{C}">x</span>').replace("{C}", () => classes(style)),
                )
                .join(""),
            ),
          },
      (frame) => {
        const scope = root ?? frame.document;
        const out: Record<string, Record<string, unknown>> = {};
        for (const style of styles) {
          const element = scope.querySelector(`.${marker}${style.key}`);
          if (!element) throw new Error(`No element of ${style.key}`);
          out[style.key] = withoutLang(readStyle(frame, element, style, group.read)) ?? {};
        }
        return out;
      },
      shadow
        ? (frame) => {
            const host = frame.document.getElementById("host");
            if (!host) throw new Error("No host");
            root = host.attachShadow({ mode: "open" });
            const elements = all.map((style) => `<span class="${classes(style)}">x</span>`).join("");
            // The rows below the top of the shadow tree wrap the elements in a div.
            root.innerHTML = `<style>${css}</style>${group.read ? elements : `<div>${elements}</div>`}`;
          }
        : undefined,
    );
    expect(read).toEqual(
      Object.fromEntries(
        styles.map((style) => [style.key, withoutLang(entry.expect[style.key])]),
      ),
    );
  });
}

// The override of an element style against `.k-a.k-b{padding-right:9px}` (0,2,0), written before
// and after the build's CSS, in `<html lang="ar" dir="rtl">`: ">" the override wins both ways,
// "<" the reference wins both ways, "=" the later rule wins.
function specificityTest(entry: SpecificityCase) {
  test(entry.name, async (context) => {
    await requireFeatures(context, entry.checks);
    const css = entry.sheets.map((index) => fixture.sheets[index]).join("");
    const reference = ".k-a.k-b{padding-right:9px}";
    const sides: string[] = [];
    for (const order of [[reference, css], [css, reference]]) {
      sides.push(
        await renderCase(
          {
            order: "whole-document",
            htmlAttrs: 'lang="ar" dir="rtl"',
            sheets: [order.join(" ")],
            body: `<div><span class="${entry.className} k-a k-b">x</span></div>`,
          },
          (frame) => {
            const element = frame.document.querySelector(".k-a");
            if (!element) throw new Error("No element matches .k-a");
            return frame.window.getComputedStyle(element).paddingRight;
          },
        ),
      );
    }
    const [before, after] = sides;
    const verdict =
      before === "4px" && after === "4px"
        ? "> (0,2,0)"
        : before === "9px" && after === "9px"
          ? "< (0,2,0)"
          : before === "4px" && after === "9px"
            ? "= (0,2,0)"
            : `? ${sides.join("/")}`;
    expect(verdict).toBe(entry.expect);
  });
}

for (const group of fixture.groups) {
  describe(group.title, () => {
    for (const entry of group.cases) {
      if (typeof entry.expect === "string") {
        specificityTest(entry);
      } else {
        buildTest(group, entry);
      }
    }
  });
}
