// `checkCascade()` on the documents and shadow roots of five jsdom versions, passed as `root` with
// nothing registered globally. jsdom got the CSSOM of cascade layers in parts, so the check runs
// only where all of it is there; elsewhere it returns the unsupported report, and it never throws.
import { createRequire } from "node:module";

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { checkCascade } from "../../src/diagnostics";

type JsdomWindow = Window & typeof globalThis;

interface Jsdom {
  readonly JSDOM: new (html: string) => { readonly window: JsdomWindow };
}

const load = createRequire(import.meta.url);

/** Where the check runs, for a document and for a shadow root. */
interface Supported {
  readonly document: boolean;
  readonly shadowRoot: boolean;
}

const nowhere: Supported = { document: false, shadowRoot: false };
const everywhere: Supported = { document: true, shadowRoot: true };

interface Version {
  readonly module: string;
  readonly version: string;
  readonly plain: Supported;
  readonly stubbed: Supported;
  /** What `getComputedStyle` gives an element whose color only a layered rule sets. */
  readonly layeredRules: "applied" | "ignored";
}

const versions: readonly Version[] = [
  // The version that jest-environment-jsdom 30.5 installs: no layer classes.
  {
    layeredRules: "ignored",
    module: "jsdom",
    plain: nowhere,
    stubbed: nowhere,
    version: "26.1.0",
  },
  // The first with layer classes: no `CSS.supports`.
  {
    layeredRules: "ignored",
    module: "jsdom-27.2",
    plain: nowhere,
    stubbed: nowhere,
    version: "27.2.0",
  },
  // `CSS.supports` is there, `matchMedia` and the stylesheets of a shadow root are not.
  {
    layeredRules: "ignored",
    module: "jsdom-30.1",
    plain: nowhere,
    stubbed: { document: true, shadowRoot: false },
    version: "30.1.3",
  },
  // The last without `matchMedia`.
  {
    layeredRules: "applied",
    module: "jsdom-31.0",
    plain: nowhere,
    stubbed: everywhere,
    version: "31.0.1",
  },
  {
    layeredRules: "applied",
    module: "jsdom-31.3",
    plain: everywhere,
    stubbed: everywhere,
    version: "31.3.0",
  },
];

const css = `
@layer theme, base, acme, utilities;
@media (min-width: 1px) { @layer in-media { .x { color: rgb(1, 1, 1) } } }
@supports (display: grid) { @layer in-supports { .x { color: rgb(2, 2, 2) } } }
@layer acme.components { .acme-button { color: rgb(0, 0, 255) } }
button { padding: 0 }`;
const adoptedCss = `@layer adopted { .x { color: rgb(3, 3, 3) } }`;
const button = `<button class="acme-button"></button>`;

/** The stub that the documentation of Jest gives for jsdom: no query matches. */
function stubMatchMedia(window: JsdomWindow): void {
  Object.defineProperty(window, "matchMedia", {
    value: (query: string) => ({
      addEventListener: () => undefined,
      addListener: () => undefined,
      dispatchEvent: () => false,
      matches: false,
      media: query,
      onchange: null,
      removeEventListener: () => undefined,
      removeListener: () => undefined,
    }),
    writable: true,
  });
}

/** Adopts a stylesheet where jsdom has `adoptedStyleSheets`; says whether it does. */
function adopt(root: Document | ShadowRoot, window: JsdomWindow): boolean {
  if (!("adoptedStyleSheets" in root)) {
    return false;
  }
  const sheet = new window.CSSStyleSheet();
  sheet.replaceSync(adoptedCss);
  root.adoptedStyleSheets = [sheet];
  return true;
}

const warn = vi.spyOn(console, "warn");

beforeEach(() => {
  warn.mockImplementation(() => undefined);
});

afterEach(() => {
  warn.mockReset();
});

describe.each(versions)(
  "jsdom $version",
  ({ layeredRules, module, plain, stubbed, version }) => {
    const { JSDOM } = load(module) as Jsdom;

    // The document and the shadow root are of two windows: in jsdom 30 the stylesheets of a shadow
    // root are also in `document.styleSheets`.
    const roots = {
      document: () => {
        const { window } = new JSDOM(
          `<!doctype html><style>${css}</style>${button}`,
        );
        return { root: window.document, window };
      },
      shadowRoot: () => {
        const { window } = new JSDOM(`<!doctype html><div id="host"></div>`);
        const root = window.document
          .getElementById("host")!
          .attachShadow({ mode: "open" });
        root.innerHTML = `<style>${css}</style>${button}`;
        return { root, window };
      },
    };

    test("is the version of the installed module", () => {
      expect(
        (load(`${module}/package.json`) as { readonly version: string })
          .version,
      ).toBe(version);
    });

    test(`has a layered rule ${layeredRules} in computed styles`, () => {
      const { root, window } = roots.document();
      const { color } = window.getComputedStyle(
        root.querySelector(".acme-button")!,
      );

      expect(color === "rgb(0, 0, 255)").toBe(layeredRules === "applied");
      // The rule is in the CSSOM either way.
      const rules = Array.from(
        root.styleSheets[0].cssRules,
        (rule) => rule.cssText,
      ).join("\n");
      expect(rules).toMatch(/@layer acme\.components\s*\{\s*\.acme-button/u);
    });

    for (const stub of [false, true]) {
      const supported = stub ? stubbed : plain;
      const setup = stub
        ? "with the matchMedia stub of Jest's documentation"
        : "without a matchMedia stub";

      for (const kind of ["document", "shadowRoot"] as const) {
        test(`${supported[kind] ? "checks" : "does not check"} a ${kind} ${setup}`, () => {
          const { root, window } = roots[kind]();
          if (stub) {
            stubMatchMedia(window);
          }
          const adopted = adopt(root, window);

          const report = checkCascade({
            anchors: { after: ["theme", "base"], before: ["utilities"] },
            layer: "acme",
            root,
          });

          if (!supported[kind]) {
            expect(report).toEqual({
              order: [],
              problems: [],
              supported: false,
              unreadable: [],
            });
            expect(warn).not.toHaveBeenCalled();
            return;
          }

          // The stub answers false to every query, so the layer inside `@media` counts only without it.
          const order = [
            "theme",
            "base",
            "acme",
            "utilities",
            ...(stub ? [] : ["in-media"]),
            "in-supports",
          ];
          expect(report).toMatchObject({
            order: [...order, ...(adopted ? ["adopted"] : [])],
            problems: [
              {
                href: null,
                kind: "unlayered-reset",
                properties: ["padding"],
                selector: "button",
              },
            ],
            supported: true,
            unreadable: [],
          });
          expect(warn.mock.calls).toEqual(
            report.problems.map(({ message }) => [message]),
          );
        });
      }
    }
  },
);
