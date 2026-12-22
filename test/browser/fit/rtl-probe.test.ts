import { describe, expect, test } from "vitest";

import { renderCase, type Frame } from "../render";
import {
  loadFixture,
  requireFeatures,
  supportedForms,
} from "./cases";

// Hand-written RTL forms in the cases where the direction comes from an ancestor, the element's own
// `dir`, `dir=auto`, the `direction` property or a shadow host. Each form sets its own non-inherited
// marker property, so `hits` lists the forms that matched the element. Every document is written
// whole, with its stylesheet in the head, and each case expects the values that Chrome 158 gave.

interface ElementRead {
  readonly direction: string;
  readonly matchesDirRtl: boolean;
  readonly inlineStartSide: string;
  readonly hits: readonly string[];
}

interface ElementRow {
  readonly name: string;
  readonly htmlAttrs: string;
  readonly body?: string;
  readonly hostAttrs?: string;
  readonly target: string;
  readonly expect: ElementRead;
}

interface SheetRow<E> {
  readonly name: string;
  readonly htmlAttrs: string;
  readonly body: string;
  readonly css: string;
  readonly checks: readonly string[];
  readonly expect: E;
}

interface SpecificityRow {
  readonly name: string;
  readonly form: string;
  readonly shadow: boolean;
  readonly checks: readonly string[];
  readonly expect: Readonly<Record<string, string>>;
}

interface ProbeFixture {
  readonly light: {
    readonly markerCss: string;
    readonly baseCss: string;
    readonly formCss: string;
    readonly forms: readonly string[];
  };
  readonly shadow: {
    readonly markerCss: string;
    readonly css: string;
    readonly forms: readonly string[];
  };
  readonly specificityHtmlAttrs: string;
  readonly checks: { readonly dir: string; readonly hostContext: string };
  readonly elements: readonly ElementRow[];
  readonly shadowElements: readonly ElementRow[];
  readonly pseudo: readonly SheetRow<{ rules: number; margins: string }>[];
  readonly sign: readonly SheetRow<{ sign: string; translate: string }>[];
  readonly mirrorVsLogical: readonly Omit<SheetRow<string>, "htmlAttrs" | "body">[];
  readonly specificity: readonly SpecificityRow[];
}

const fixture = await loadFixture<ProbeFixture>("rtl-probe.json");

/** The marker check of each form: a form whose selector the engine lacks leaves the case. */
const formChecks = (form: string) =>
  form.includes(":host-context") ? [fixture.checks.hostContext] : [];

/** Reads the element as the page does; `hits` lists the kept forms whose marker is set. */
function readElement(
  frame: Frame,
  element: Element,
  marker: string,
  forms: readonly string[],
  kept: readonly string[],
): ElementRead {
  const style = frame.window.getComputedStyle(element);
  return {
    direction: style.direction,
    matchesDirRtl: element.matches(":dir(rtl)"),
    inlineStartSide:
      style.paddingLeft === "7px"
        ? "left (ltr)"
        : style.paddingRight === "7px"
          ? "right (rtl)"
          : `? ${style.paddingLeft}/${style.paddingRight}`,
    hits: forms.filter(
      (form, i) =>
        kept.includes(form) &&
        style.getPropertyValue(`${marker}${i}`).trim() === "hit",
    ),
  };
}

/** The expected read with the forms the engine lacks taken out of `hits`. */
function expected(row: ElementRow, kept: readonly string[]): ElementRead {
  return { ...row.expect, hits: row.expect.hits.filter((hit) => kept.includes(hit)) };
}

describe("an element in the document", () => {
  const { light } = fixture;
  for (const row of fixture.elements) {
    test(row.name, async (context) => {
      await requireFeatures(context, [fixture.checks.dir, "CSSPropertyRule"]);
      const kept = (
        await supportedForms(
          context,
          light.forms.map((form) => ({ form, checks: formChecks(form) })),
        )
      ).map(({ form }) => form);
      const read = await renderCase(
        {
          order: "whole-document",
          htmlAttrs: row.htmlAttrs,
          sheets: [`${light.markerCss}\n${light.baseCss}\n\n${light.formCss}`],
          body: row.body ?? "",
        },
        (frame) => {
          const element = frame.document.querySelector(row.target);
          if (!element) throw new Error(`No element matches ${row.target}`);
          return readElement(frame, element, "--m", light.forms, kept);
        },
      );
      expect(read).toEqual(expected(row, kept));
    });
  }
});

describe("an element of a shadow tree, its forms in the shadow root's stylesheet", () => {
  const { shadow } = fixture;
  for (const row of fixture.shadowElements) {
    test(row.name, async (context) => {
      await requireFeatures(context, [fixture.checks.dir, "CSSPropertyRule"]);
      const kept = (
        await supportedForms(
          context,
          shadow.forms.map((form) => ({ form, checks: formChecks(form) })),
        )
      ).map(({ form }) => form);
      let root: ShadowRoot | undefined;
      const read = await renderCase(
        {
          order: "whole-document",
          htmlAttrs: row.htmlAttrs,
          sheets: [shadow.markerCss],
          body: `<div><div id="host" ${row.hostAttrs ?? ""}></div></div>`,
        },
        (frame) => {
          const element = root?.querySelector(row.target);
          if (!element) throw new Error(`No element matches ${row.target}`);
          return readElement(frame, element, "--s", shadow.forms, kept);
        },
        (frame) => {
          const host = frame.document.getElementById("host");
          if (!host) throw new Error("No host");
          root = host.attachShadow({ mode: "open" });
          root.innerHTML = `<style>${shadow.css}</style><span class="x">top</span><div><span class="y">nested</span></div>`;
        },
      );
      expect(read).toEqual(expected(row, kept));
    });
  }
});

describe("a mirrored ::before", () => {
  for (const row of fixture.pseudo) {
    test(row.name, async (context) => {
      await requireFeatures(context, row.checks);
      const read = await renderCase(
        { order: "whole-document", htmlAttrs: row.htmlAttrs, sheets: [row.css], body: row.body },
        (frame) => {
          const element = frame.document.querySelector(".x");
          if (!element) throw new Error("No element matches .x");
          const style = frame.window.getComputedStyle(element, "::before");
          return {
            rules: frame.document.styleSheets[0].cssRules.length,
            margins: `${style.marginLeft} / ${style.marginRight}`,
          };
        },
      );
      expect(read).toEqual(row.expect);
    });
  }
});

describe("a direction-sign custom property read in a transform", () => {
  for (const row of fixture.sign) {
    test(row.name, async (context) => {
      await requireFeatures(context, row.checks);
      const read = await renderCase(
        { order: "whole-document", htmlAttrs: row.htmlAttrs, sheets: [row.css], body: row.body },
        (frame) => {
          const element = frame.document.querySelector(".x");
          if (!element) throw new Error("No element matches .x");
          const style = frame.window.getComputedStyle(element);
          return {
            sign: style.getPropertyValue("--sign").trim() || "(unset)",
            translate: style.translate,
          };
        },
      );
      expect(read).toEqual(row.expect);
    });
  }
});

describe("a mirrored override against a logical property, under another rule's padding-left", () => {
  for (const row of fixture.mirrorVsLogical) {
    test(row.name, async (context) => {
      await requireFeatures(context, row.checks);
      const read = await renderCase(
        {
          order: "whole-document",
          htmlAttrs: 'dir="rtl"',
          sheets: [`.other { padding-left: 10px; } ${row.css}`],
          body: '<div><span class="other x">x</span></div>',
        },
        (frame) => {
          const element = frame.document.querySelector(".x");
          if (!element) throw new Error("No element matches .x");
          const style = frame.window.getComputedStyle(element);
          return `padding-left ${style.paddingLeft}, padding-right ${style.paddingRight}`;
        },
      );
      expect(read).toBe(row.expect);
    });
  }
});

// Each form against reference selectors of known specificity, written in both orders: ">" the
// form wins both ways, "<" the reference wins both ways, "=" the later rule wins.
describe("the specificity of a form against .x, .x.y and .x.y.z", () => {
  for (const row of fixture.specificity) {
    test(row.name, async (context) => {
      await requireFeatures(context, row.checks);
      const read: Record<string, string> = {};
      for (const reference of Object.keys(row.expect)) {
        let sheet: HTMLStyleElement | undefined;
        let element: Element | null = null;
        read[reference] = await renderCase(
          {
            order: "whole-document",
            htmlAttrs: fixture.specificityHtmlAttrs,
            sheets: [],
            body: '<div><span class="x y z" id="i">x</span></div><div id="host"></div>',
          },
          (frame) => {
            if (!sheet || !element) throw new Error("No sheet or element");
            sheet.textContent = `${row.form} { --w: form; } ${reference} { --w: ref; }`;
            const first = frame.window.getComputedStyle(element).getPropertyValue("--w").trim();
            sheet.textContent = `${reference} { --w: ref; } ${row.form} { --w: form; }`;
            const second = frame.window.getComputedStyle(element).getPropertyValue("--w").trim();
            if (first === "form" && second === "form") return ">";
            if (first === "ref" && second === "ref") return "<";
            if (first === "ref" && second === "form") return "=";
            return `? ${first}/${second}`;
          },
          (frame) => {
            if (row.shadow) {
              const host = frame.document.getElementById("host");
              if (!host) throw new Error("No host");
              const root = host.attachShadow({ mode: "open" });
              root.innerHTML = '<style></style><span class="x y z" id="i">x</span>';
              sheet = root.querySelector("style") ?? undefined;
              element = root.querySelector(".x");
            } else {
              sheet = frame.document.createElement("style");
              frame.document.head.appendChild(sheet);
              element = frame.document.querySelector(".x");
            }
          },
        );
      }
      expect(read).toEqual(row.expect);
    });
  }
});
