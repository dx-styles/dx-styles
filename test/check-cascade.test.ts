import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";

import type { CascadeProblem, CheckCascadeOptions } from "../src/diagnostics";
import { checkCascade } from "../src/diagnostics";
import { cssomLike } from "./cssom-like";

/**
 * The replay of the layer order and the problems of `checkCascade()`, on objects shaped like the
 * CSSOM. The browser suite runs the check on real stylesheets and compares its order with the
 * cascade; here are the cases that a browser page cannot set up, or that need no browser.
 */

const tailwindAnchors = {
  after: ["theme", "base"],
  before: ["components", "utilities"],
};
const unsupported = {
  order: [],
  problems: [],
  supported: false,
  unreadable: [],
};

const dom = cssomLike({
  media: ["(min-width: 1px)"],
  supports: ["(display: grid)", "display: grid"],
});
const {
  block,
  container,
  importRule,
  media,
  scope,
  sheet,
  statement,
  style,
  supports,
} = dom;

/** The report on a document whose stylesheets hold these rules, one sheet per list. */
function check(
  sheets: readonly (readonly object[])[],
  options: Partial<CheckCascadeOptions> = {},
) {
  return checkCascade({
    layer: "acme",
    output: "return",
    root: dom.document(sheets.map((rules) => sheet(rules))),
    ...options,
  });
}

const kinds = (problems: readonly CascadeProblem[]) =>
  problems.map((problem) => problem.kind);

/** The statement of the one `layer-order` problem of a report. */
function statementOf(problems: readonly CascadeProblem[]): string | null {
  const found = problems.filter((problem) => problem.kind === "layer-order");
  expect(found).toHaveLength(1);
  return found[0].statement;
}

const acmeRules = block("acme.components", style(".acme-button"));
const tailwind = [
  statement("properties"),
  statement("theme", "base", "components", "utilities"),
  block("base", style("button", ["margin-top"])),
  block("utilities", style(".p-2", ["padding-top"])),
];

describe("detection", () => {
  const options = { layer: "acme", output: "return" } as const;

  for (const name of [
    "CSSLayerBlockRule",
    "CSSLayerStatementRule",
    "CSS",
    "matchMedia",
  ]) {
    it(`gives the unsupported report in a window without ${name}`, () => {
      const without = cssomLike({ without: [name] });
      const root = without.document([
        without.sheet([without.style("button", ["margin-top"])]),
      ]);

      expect(checkCascade({ ...options, root })).toEqual(unsupported);
    });
  }

  it("gives the unsupported report for a root without styleSheets", () => {
    expect(
      checkCascade({
        ...options,
        root: dom.shadowRoot([], { styleSheets: undefined }),
      }),
    ).toEqual(unsupported);
  });

  it("gives the unsupported report for a document without a window", () => {
    expect(
      checkCascade({
        ...options,
        root: dom.document([], { defaultView: null }),
      }),
    ).toEqual(unsupported);
  });

  it("gives the unsupported report for a null root, such as a closed shadow root", () => {
    expect(
      checkCascade({ ...options, root: null as unknown as ShadowRoot }),
    ).toEqual(unsupported);
  });

  it("reads a missing adoptedStyleSheets as no adopted sheets", () => {
    const root = dom.shadowRoot([sheet([acmeRules])]);

    expect(checkCascade({ ...options, root })).toEqual({
      order: ["acme"],
      problems: [],
      supported: true,
      unreadable: [],
    });
  });

  it("takes the rule classes from the root's window, not from another one", () => {
    const other = cssomLike();

    // The rules of another window are no layer rules of this one.
    expect(
      check([[other.block("acme", other.style(".acme-button"))]]).order,
    ).toEqual([]);
  });
});

describe("order", () => {
  it("is that of the first declaration of each name, in statements and blocks", () => {
    const { order } = check([
      [
        statement("reset"),
        block("acme.components", style(".acme-button")),
        statement("acme", "app", "reset"),
      ],
      [
        block("utilities", style(".p-2")),
        statement("app.late", "vendor.globex"),
      ],
    ]);

    expect(order).toEqual(["reset", "acme", "app", "utilities", "vendor"]);
  });

  it("reads an application statement that a minifier split around its blocks", () => {
    const split = [
      block("reset", style("*", ["margin-top"])),
      statement("acme", "northwind"),
      block("app", style(".app")),
      statement("acme-final"),
    ];

    expect(
      check([split, [acmeRules]], {
        anchors: { after: ["reset"], before: ["app"] },
      }),
    ).toEqual({
      order: ["reset", "acme", "northwind", "app", "acme-final"],
      problems: [],
      supported: true,
      unreadable: [],
    });
  });

  it("counts a layer inside @media and @supports only when the condition holds, inside @container always", () => {
    const { order } = check([
      [
        media("print", statement("in-print")),
        media("(min-width: 1px)", statement("in-media")),
        supports("(display: no-such-value)", statement("in-unsupported")),
        supports("(display: grid)", block("in-supports", style("p"))),
        container("(min-width: 9999px)", block("in-container", style("p"))),
        acmeRules,
      ],
    ]);

    expect(order).toEqual(["in-media", "in-supports", "in-container", "acme"]);
  });

  it("counts a layer inside a style rule and inside @scope", () => {
    const { order, problems } = check([
      [
        scope(".card", block("in-scope", style("p"))),
        style(".acme-button", [], block("acme.components", style("&"))),
      ],
    ]);

    expect(order).toEqual(["in-scope", "acme"]);
    expect(problems).toEqual([]);
  });

  it("walks an imported sheet in place, and declares its layer even when the import failed", () => {
    const { order } = check([
      [
        importRule({ layer: "failed" }),
        importRule({
          layer: "vendor.globex",
          sheet: sheet([statement("inner"), style("button", ["margin-top"])]),
        }),
        importRule({ sheet: sheet([statement("from-import")]) }),
        acmeRules,
      ],
    ]);

    expect(order).toEqual(["failed", "vendor", "from-import", "acme"]);
  });

  it("skips an import whose condition does not hold", () => {
    const { order } = check([
      [
        importRule({ layer: "for-print", media: "print" }),
        importRule({ layer: "for-screen", media: "(min-width: 1px)" }),
        importRule({
          layer: "unsupported",
          supports: "display: no-such-value",
        }),
        importRule({ layer: "supported", supports: "display: grid" }),
        acmeRules,
      ],
    ]);

    expect(order).toEqual(["for-screen", "supported", "acme"]);
  });

  it("skips a disabled sheet and one whose media does not match", () => {
    const root = dom.document([
      sheet([statement("disabled")], { disabled: true }),
      sheet([statement("print")], { media: "print" }),
      sheet([statement("screen")], { media: "(min-width: 1px)" }),
      sheet([acmeRules]),
    ]);

    expect(
      checkCascade({ layer: "acme", output: "return", root }).order,
    ).toEqual(["screen", "acme"]);
  });

  it("reads adopted sheets after the others", () => {
    const root = dom.shadowRoot([sheet([statement("app")])], {
      adoptedStyleSheets: [sheet([acmeRules])],
    });

    expect(
      checkCascade({ layer: "acme", output: "return", root }).order,
    ).toEqual(["app", "acme"]);
  });

  it("leaves anonymous layers out", () => {
    const { order, problems } = check([
      [
        block("", style("button", ["margin-top"]), block("acme", style("p"))),
        acmeRules,
      ],
    ]);

    expect(order).toEqual(["acme"]);
    expect(problems).toEqual([]);
  });

  it("does not split a name at an escaped dot", () => {
    expect(
      check([[statement("app\\.v2.base", "app\\.v2"), acmeRules]]).order,
    ).toEqual(["app\\.v2", "acme"]);
  });
});

describe("layer-order", () => {
  it("reports a library whose CSS comes first, with the statement to add", () => {
    const { order, problems } = check([[acmeRules], tailwind], {
      anchors: tailwindAnchors,
    });

    expect(order).toEqual([
      "acme",
      "properties",
      "theme",
      "base",
      "components",
      "utilities",
    ]);
    expect(problems).toEqual([
      {
        kind: "layer-order",
        message:
          'dx-styles: the cascade layer "acme" is in the wrong place: it belongs after theme, base and before components, utilities, but the layers come in the order acme, properties, theme, base, components, utilities. Write this statement as the first rule of the first stylesheet the application loads: @layer properties, theme, base, acme, components, utilities; It moves only "acme"; check the place of every other layer in it.',
        statement:
          "@layer properties, theme, base, acme, components, utilities;",
      },
    ]);
  });

  it("puts the library before the first `before` anchor when no `after` anchor is declared", () => {
    const { problems } = check([[statement("app", "utilities"), acmeRules]], {
      anchors: tailwindAnchors,
    });

    expect(statementOf(problems)).toBe("@layer app, acme, utilities;");
  });

  it("ignores anchors that no sheet declares", () => {
    expect(check([[acmeRules]], { anchors: tailwindAnchors }).problems).toEqual(
      [],
    );
  });

  it("gives no statement when the anchors are out of order themselves", () => {
    const { problems } = check([[statement("utilities", "base"), acmeRules]], {
      anchors: tailwindAnchors,
    });

    expect(problems).toEqual([
      {
        kind: "layer-order",
        message:
          'dx-styles: the cascade layer "acme" is in the wrong place: it belongs after base and before utilities, but the layers come in the order utilities, base, acme. No place fits: utilities comes before base, but belongs after it. Write one statement that puts every layer named here in the order that the library documents, as the first rule of the first stylesheet the application loads.',
        statement: null,
      },
    ]);
  });

  it("does not say whose the anchors are, since a library may have several top-level layers", () => {
    const { problems } = check(
      [
        [block("globex.components", style("p"))],
        [block("globex-final", style("p"))],
        [block("base", style("p"))],
      ],
      {
        anchors: { after: ["base"], before: ["globex-final"] },
        layer: "globex",
      },
    );

    expect(problems).toEqual([
      {
        kind: "layer-order",
        message:
          'dx-styles: the cascade layer "globex" is in the wrong place: it belongs after base and before globex-final, but the layers come in the order globex, globex-final, base. No place fits: globex-final comes before base, but belongs after it. Write one statement that puts every layer named here in the order that the library documents, as the first rule of the first stylesheet the application loads.',
        statement: null,
      },
    ]);
  });

  it("places a dotted layer by its first segment and ignores an anchor equal to it", () => {
    const vendor = check(
      [[block("vendor.acme.components", style("p"))], tailwind],
      {
        anchors: tailwindAnchors,
        layer: "vendor.acme",
      },
    );
    expect(statementOf(vendor.problems)).toBe(
      "@layer properties, theme, base, vendor, components, utilities;",
    );
    expect(vendor.problems[0].message).toStartWith(
      'dx-styles: the cascade layer "vendor", the top-level layer of "vendor.acme", is in the wrong place: ',
    );

    const inside = check(
      [[block("components.acme.components", style("p"))], tailwind],
      {
        anchors: tailwindAnchors,
        layer: "components.acme",
      },
    );
    expect(statementOf(inside.problems)).toBe(
      "@layer properties, theme, base, components, utilities;",
    );
  });

  it("places a dotted anchor by its first segment", () => {
    const sheets = [
      [block("northwind.components", style("p"))],
      [block("vendor.acme.components", style("p"))],
    ];
    const { problems } = check(sheets, {
      anchors: { after: ["vendor.acme"] },
      layer: "northwind",
    });
    expect(statementOf(problems)).toBe("@layer vendor, northwind;");

    // Two kits inside one outer layer: the check does not look inside it.
    const shared = [
      [block("vendor.northwind", style("p"))],
      [block("vendor.acme", style("p"))],
    ];
    expect(
      check(shared, {
        anchors: { after: ["vendor.acme"] },
        layer: "vendor.northwind",
      }).problems,
    ).toEqual([]);
  });

  it("ignores the library's own layer among the anchors", () => {
    expect(
      check([[acmeRules]], { anchors: { after: ["acme"], before: ["acme"] } })
        .problems,
    ).toEqual([]);
  });
});

describe("layer-missing", () => {
  const missing = {
    kind: "layer-missing",
    message:
      'dx-styles: no rule was found in the cascade layer "acme" or its sublayers. Load the library\'s CSS before the check runs, and pass the layer that its build writes (`cascade.layer`).',
  } as const;

  it("reports a layer that only statements and empty blocks name", () => {
    expect(
      check([
        [statement("acme.tokens", "acme.components"), block("acme.components")],
      ]).problems,
    ).toEqual([missing]);
  });

  it("finds a rule in the layer itself, in a sublayer and in a block nested in another layer's block", () => {
    expect(check([[block("acme", style("p"))]]).problems).toEqual([]);
    expect(
      check([[block("acme", block("components", style("p")))]]).problems,
    ).toEqual([]);
    expect(
      check([[block("vendor", block("acme.components", style("p")))]], {
        layer: "vendor.acme",
      }).problems,
    ).toEqual([]);
  });

  it("does not take a layer whose name starts with the library's for a sublayer", () => {
    expect(
      check([
        [block("acme-final", style("p")), block("vendor.acme", style("p"))],
      ]).problems,
    ).toEqual([missing]);
  });

  it("reports a layer declared only inside an unmatched @media", () => {
    const { order, problems } = check([[media("print", acmeRules)]]);

    expect(order).toEqual([]);
    expect(problems).toEqual([missing]);
  });

  it("names the stylesheets it could not read, which may hold the layer", () => {
    const root = dom.document([
      dom.unreadable("https://cdn.example/acme.css"),
      sheet([
        importRule({ sheet: dom.unreadable("https://cdn.example/theme.css") }),
      ]),
      dom.unreadable(),
    ]);

    expect(checkCascade({ layer: "acme", output: "return", root })).toEqual({
      order: [],
      problems: [
        {
          kind: "layer-missing",
          message: `${missing.message} These stylesheets could not be read and may hold it: https://cdn.example/acme.css, https://cdn.example/theme.css, an inline stylesheet.`,
        },
      ],
      supported: true,
      unreadable: [
        "https://cdn.example/acme.css",
        "https://cdn.example/theme.css",
        "an inline stylesheet",
      ],
    });
  });
});

describe("unlayered-reset", () => {
  /** The resets of one unlayered rule beside the library's CSS. */
  function resetsOf(...rules: object[]) {
    return check([[acmeRules, ...rules]]).problems.map((problem) => {
      expect(problem.kind).toBe("unlayered-reset");
      return problem.kind === "unlayered-reset"
        ? [problem.selector, problem.properties]
        : [];
    });
  }

  it("reports the rule with its properties, the href of its sheet and both fixes", () => {
    const root = dom.document([
      sheet([acmeRules]),
      sheet(
        [
          style("button, input", [
            "margin-top",
            "margin-right",
            "font-family",
            "color",
          ]),
        ],
        {
          href: "https://app.example/reset.css",
        },
      ),
    ]);

    expect(
      checkCascade({ layer: "acme", output: "return", root }).problems,
    ).toEqual([
      {
        href: "https://app.example/reset.css",
        kind: "unlayered-reset",
        message:
          'dx-styles: the unlayered rule "button, input" in https://app.example/reset.css sets margin, font, color and beats the rules of the cascade layer "acme". An application names a layer before "acme" in the first rule of its first stylesheet, such as `@layer reset, acme;`, and puts such rules into it: `@layer reset { … }` around them, or `@import "./reset.css" layer(reset);`, except in Next.js with webpack, which drops the import. A library moves its own global file into a sublayer before `themes`, such as "acme.base", and opens the file with the statement of all its sublayers.',
        properties: ["margin", "font", "color"],
        selector: "button, input",
      },
    ]);
  });

  it("names a sheet without an address as inline", () => {
    const { problems } = check([[acmeRules, style("a", ["color"])]]);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ href: null, selector: "a" });
    expect(problems[0].message).toStartWith(
      'dx-styles: the unlayered rule "a" in an inline stylesheet sets color and beats',
    );
  });

  it("reports a selector that matches an element with nothing but a class", () => {
    for (const selector of [
      "*",
      "button",
      "input",
      "select",
      "textarea",
      "a",
      ".app, a",
      "h1, *, ::before",
      ":where(button, input)",
      ":is(h1, a), p",
      "h1, :where( .app, :is(select, p) )",
      ".app:not(:has(p), b), a",
      "*:where(:not(html, iframe, img):not(svg *, symbol *))",
      ":where(button, a):not(.x, .y)",
      ":not(:is(button, a))",
      "button:not(.app)",
      "body button",
      "a[href]",
    ]) {
      expect(resetsOf(style(selector, ["padding-top"]))).toEqual([
        [selector, ["padding"]],
      ]);
    }
  });

  it("reports the property groups, whether the CSSOM lists longhands or shorthands", () => {
    expect(
      resetsOf(
        style("a", ["margin-top"]),
        style("a", ["padding"]),
        style("a", ["border-top-width", "border-top-style"]),
        style("a", ["font"]),
        style("a", ["background-color", "color"]),
      ).map(([, properties]) => properties),
    ).toEqual([
      ["margin"],
      ["padding"],
      ["border"],
      ["font"],
      ["background", "color"],
    ]);
  });

  it("reports `all` as every property group, since browsers may list it under its own name", () => {
    expect(resetsOf(style("button", ["all"]))).toEqual([
      [
        "button",
        ["margin", "padding", "border", "font", "background", "color"],
      ],
    ]);
  });

  it("passes other properties and other selectors", () => {
    const rules = [
      style("*", ["box-sizing", "color-scheme", "--margin"]),
      style("body", ["margin-top"]),
      style("a:hover", ["color"]),
      style(".app a", ["color"]),
      style("button.app", ["color"]),
      style(".app :is(h1, a, p), .app:not(b, a, i)", ["margin-top"]),
      style('[data-tags="x, a, y"]', ["margin-top"]),
      style("[data-tags='x, a, y']", ["margin-top"]),
      style(".x\\,a", ["margin-top"]),
    ];

    expect(resetsOf(...rules)).toEqual([]);
  });

  it("passes selectors that ask for more than an element with a class", () => {
    for (const selector of [
      ".app :is(h1, a, p:not(.x))",
      ".app:not(:has(p), a, b)",
      ".card:has(> :is(img, a, video:not([muted])))",
      ".app :where(button, a)",
      ":where(.app, a) p",
      ":is(button, a):hover",
      "a:not([href]):not([class])",
      "button:not([class])",
      '[type="button"]',
      "button:first-child",
      "a:last-child",
      "button + input",
      "*::before",
      "::file-selector-button",
    ]) {
      expect(resetsOf(style(selector, ["margin-top"]))).toEqual([]);
    }
  });

  it("passes a selector that the selector engine does not know", () => {
    expect(resetsOf(style("a:unknown(", ["margin-top"]))).toEqual([]);
  });

  it("passes rules that do not reach every element of the page", () => {
    expect(
      resetsOf(
        scope(".card", style("button", ["margin-top"])),
        style(".card", [], style("button", ["margin-top"])),
        block("reset", style("button", ["margin-top"])),
        block("", style("button", ["margin-top"])),
        importRule({
          layer: "reset",
          sheet: sheet([style("button", ["margin-top"])]),
        }),
        media("print", style("a", ["color"])),
      ),
    ).toEqual([]);
  });

  it("reports a rule inside a condition that holds, and in an imported sheet", () => {
    expect(
      resetsOf(
        media("(min-width: 1px)", style("a", ["color"])),
        supports("(display: grid)", style("select", ["color"])),
        container("(min-width: 1px)", style("input", ["color"])),
        importRule({ sheet: sheet([style("button", ["color"])]) }),
      ).map(([selector]) => selector),
    ).toEqual(["a", "select", "input", "button"]);
  });
});

describe("what it reads", () => {
  it("does not throw when a matchMedia stub returns nothing", () => {
    const root = dom.document(
      [sheet([media("(min-width: 1px)", statement("in-media")), acmeRules])],
      {
        defaultView: { ...dom.window, matchMedia: () => undefined },
      },
    );

    expect(
      checkCascade({ layer: "acme", output: "return", root }).order,
    ).toEqual(["acme"]);
  });
});

describe("options", () => {
  it("refuses options that are no object", () => {
    for (const options of [undefined, null, "acme"]) {
      expect(() =>
        checkCascade(options as unknown as CheckCascadeOptions),
      ).toThrow(
        new TypeError(
          `dx-styles: checkCascade() got options ${options === "acme" ? '"acme"' : String(options)}. Pass an object with the library's layer, such as { layer: "acme" }.`,
        ),
      );
    }
  });

  it("refuses anchors that are no object, which would turn the order check off", () => {
    for (const anchors of [null, 1, "theme"]) {
      expect(() =>
        checkCascade({
          anchors,
          layer: "acme",
        } as unknown as CheckCascadeOptions),
      ).toThrow(
        new TypeError(
          `dx-styles: checkCascade() got anchors ${anchors === "theme" ? '"theme"' : String(anchors)}. Pass an object with lists of layer names, such as { after: ["base"], before: ["utilities"] }.`,
        ),
      );
    }
  });

  it("refuses a layer that is no layer name", () => {
    for (const layer of [undefined, "", 1, "@layer acme", "acme, vendor", " acme", "acme.", "1a"]) {
      expect(() =>
        checkCascade({ layer } as unknown as CheckCascadeOptions),
      ).toThrow(
        new TypeError(
          `dx-styles: checkCascade() got layer ${JSON.stringify(layer)}. Pass the library's cascade layer, such as "acme" or "vendor.acme".`,
        ),
      );
    }
  });

  it("refuses anchors that are no list of names", () => {
    expect(() =>
      checkCascade({
        anchors: { after: "theme" },
        layer: "acme",
      } as unknown as CheckCascadeOptions),
    ).toThrow(
      new TypeError(
        'dx-styles: checkCascade() got anchors.after "theme". Pass a list of layer names, such as ["theme", "base"].',
      ),
    );
    expect(() =>
      checkCascade({
        anchors: { before: [undefined] },
        layer: "acme",
      } as unknown as CheckCascadeOptions),
    ).toThrow(TypeError);
  });

  it("refuses a statement in the place of an anchor, which would turn the order check off", () => {
    expect(() =>
      checkCascade({ anchors: { after: ["theme, base"] }, layer: "acme" }),
    ).toThrow(
      new TypeError(
        'dx-styles: checkCascade() got anchors.after ["theme, base"]. Pass a list of layer names, such as ["theme", "base"].',
      ),
    );
  });

  it("reads a long wrong name at once", () => {
    const start = performance.now();
    expect(() => checkCascade({ layer: `${"\\1f600".repeat(1000)},` })).toThrow(TypeError);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("takes every form of a layer name", () => {
    for (const name of ["acme", "vendor.acme", "--acme", "-acme", "a\\.b", "\\31 23.x", "имя", "a-b.c-d"]) {
      expect(() =>
        checkCascade({ anchors: { after: [name], before: [name] }, layer: name, output: "return" }),
      ).not.toThrow();
    }
  });
});

describe("output", () => {
  let warn: ReturnType<typeof spyOn<Console, "warn">>;

  beforeEach(() => {
    warn = spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it("prints each problem once by default and returns the report", () => {
    for (const output of [undefined, "console"] as const) {
      warn.mockClear();
      const { problems } = check(
        [[statement("acme"), style("a", ["color"])], tailwind],
        {
          anchors: tailwindAnchors,
          output,
        },
      );

      expect(kinds(problems)).toEqual([
        "layer-order",
        "layer-missing",
        "unlayered-reset",
      ]);
      expect(warn.mock.calls).toEqual(
        problems.map((problem) => [problem.message]),
      );
    }
  });

  it('prints nothing with output: "return", without problems and where it cannot check', () => {
    check([[style("a", ["color"])]]);
    check([[acmeRules]], { output: "console" });
    check([[acmeRules]], {
      output: "console",
      root: dom.document([], { defaultView: null }),
    });

    expect(warn).not.toHaveBeenCalled();
  });
});
