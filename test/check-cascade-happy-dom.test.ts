import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  spyOn,
} from "bun:test";

import { GlobalRegistrator } from "happy-dom-registrator-21.0";
import { version } from "happy-dom-registrator-21.0/package.json";

import type { CheckCascadeOptions } from "../src/diagnostics";
import { checkCascade } from "../src/diagnostics";
import { optionErrors } from "./check-cascade-options";

/**
 * `checkCascade()` where Bun's tests of a component library call it: without a DOM, and under
 * happy-dom registered as `test/setup.ts` registers it. Neither has the CSSOM of cascade layers, so
 * the check returns the unsupported report and prints nothing.
 *
 * Run it in a `bun test` process of its own, since it registers a DOM for the whole process.
 */

const unsupported = {
  order: [],
  problems: [],
  supported: false,
  unreadable: [],
};

/** A layered library, and an unlayered reset that a browser's check would report. */
const css = `
@layer theme, base, acme, components, utilities;
@layer acme.components { .acme-button { color: rgb(0, 0, 255) } }
button { padding: 0 }`;

const options: CheckCascadeOptions = {
  anchors: { after: ["theme", "base"], before: ["components", "utilities"] },
  layer: "acme",
};

let warn: ReturnType<typeof spyOn<Console, "warn">>;

beforeEach(() => {
  warn = spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  warn.mockRestore();
});

describe("without a DOM", () => {
  it("returns the unsupported report and prints nothing", () => {
    expect(typeof document).toBe("undefined");
    expect(checkCascade(options)).toEqual(unsupported);
    expect(checkCascade({ ...options, output: "console" })).toEqual(
      unsupported,
    );
    expect(checkCascade({ ...options, output: "return" })).toEqual(unsupported);
    expect(warn).not.toHaveBeenCalled();
  });

  for (const { message, name, options: refused } of optionErrors) {
    it(`throws a TypeError for ${name}`, () => {
      expect(() => checkCascade(refused as CheckCascadeOptions)).toThrow(
        new TypeError(message),
      );
    });
  }
});

describe("under happy-dom 21.0.4", () => {
  let shadowRoot: ShadowRoot;

  beforeAll(() => {
    GlobalRegistrator.register();

    document.head.innerHTML = `<style>${css}</style>`;
    document.body.innerHTML = `<button class="acme-button"></button><div id="host"></div>`;
    shadowRoot = document
      .getElementById("host")!
      .attachShadow({ mode: "open" });
    shadowRoot.innerHTML = `<style>${css}</style><button class="acme-button"></button>`;
  });

  afterAll(async () => {
    await GlobalRegistrator.unregister();
  });

  it("is the version that this file names", () => {
    expect(version).toBe("21.0.4");
  });

  // What a walk of its stylesheets would misread, and why the check stops at the missing classes.
  it("drops every layer block and answers true to any CSS.supports query", () => {
    expect(
      "CSSLayerBlockRule" in window || "CSSLayerStatementRule" in window,
    ).toBe(false);
    expect(document.styleSheets).toHaveLength(1);
    const rules = Array.from(
      document.styleSheets[0].cssRules,
      (rule) => rule.cssText,
    ).join("\n");
    expect(rules).not.toContain("acme-button");
    expect(
      getComputedStyle(document.querySelector(".acme-button")!).color,
    ).not.toBe("rgb(0, 0, 255)");
    expect(CSS.supports("display", "no-such-value")).toBe(true);
  });

  it("returns the unsupported report for the document and prints nothing", () => {
    expect(checkCascade(options)).toEqual(unsupported);
    expect(
      checkCascade({ ...options, output: "console", root: document }),
    ).toEqual(unsupported);
    expect(warn).not.toHaveBeenCalled();
  });

  it("returns the unsupported report for a shadow root and prints nothing", () => {
    expect(
      checkCascade({ ...options, output: "console", root: shadowRoot }),
    ).toEqual(unsupported);
    expect(warn).not.toHaveBeenCalled();
  });

  it("still checks the options first", () => {
    expect(() =>
      checkCascade(optionErrors[0].options as CheckCascadeOptions),
    ).toThrow(new TypeError(optionErrors[0].message));
  });
});
