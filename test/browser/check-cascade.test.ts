// `checkCascade()` on real stylesheets. Every case compares the reported order with the cascade of
// the engine: probe rules in each layer say which layer wins.
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { commands } from "vitest/browser";

import type {
  CascadeProblem,
  CascadeReport,
  CheckCascadeOptions,
} from "../../src/diagnostics";
import { checkCascade } from "../../src/diagnostics";
import { optionErrors } from "../check-cascade-options";
import { cssOf } from "./cascade-frame";
import {
  applicationWithReset,
  firstLibraryNamingApplicationLayers,
  libraryNamingApplicationLayers,
  nestedSublayer,
  secondLibraryNamingApplicationLayers,
  tailwindLike,
} from "./cascade-sheets";
import { type Frame, inFrame, renderCase } from "./render";

declare module "vitest/browser" {
  interface BrowserCommands {
    serveStylesheets: (
      stylesheets: Readonly<Record<string, string | null>>,
    ) => Promise<void>;
  }
}

const tailwindAnchors = {
  after: ["theme", "base"],
  before: ["components", "utilities"],
};

/** The call that acme documents, and the one of northwind, a kit built on it. */
const acmeCall = { anchors: tailwindAnchors, layer: "acme" };
const northwindCall = {
  anchors: {
    after: ["theme", "base", "acme"],
    before: ["components", "utilities", "acme-final"],
  },
  layer: "northwind",
};

/**
 * The top-level layers of `root` in the order of its cascade, lowest first, without those of
 * `names` that no stylesheet declares. A sheet adopted after all others holds one rule per layer,
 * in the reverse of the order given; a rule beats another when its layer ranks higher. The probe's
 * own first layer ranks below every layer that only the probe declares.
 */
function cascadeOrder(
  { document, window }: Frame,
  root: Document | ShadowRoot,
  names: readonly string[],
): string[] {
  const probed = ["acme-probe", ...names];
  const pair = (a: number, b: number) =>
    `--acme-pair-${Math.min(a, b)}-${Math.max(a, b)}`;
  const rules = probed.map((name, index) => {
    const declarations = probed.map((_other, other) =>
      other === index ? "" : `${pair(index, other)}: ${index};`,
    );
    return `@layer ${name} { .acme-order-probe { ${declarations.join(" ")} } }`;
  });

  const sheet = new window.CSSStyleSheet();
  sheet.replaceSync(`@layer acme-probe;\n${rules.reverse().join("\n")}`);
  const adopted = [...root.adoptedStyleSheets];
  const element = document.createElement("div");
  element.className = "acme-order-probe";
  root.adoptedStyleSheets = [...adopted, sheet];
  (root instanceof window.Document ? root.body : root).appendChild(element);
  try {
    const style = window.getComputedStyle(element);
    const wins = (index: number) =>
      probed.filter(
        (_other, other) =>
          other !== index &&
          style.getPropertyValue(pair(index, other)).trim() === `${index}`,
      ).length;
    const ranked = probed
      .map((name, index) => ({ name, wins: wins(index) }))
      .sort((a, b) => a.wins - b.wins);
    return ranked
      .slice(
        0,
        ranked.findIndex(({ name }) => name === "acme-probe"),
      )
      .map(({ name }) => name);
  } finally {
    element.remove();
    root.adoptedStyleSheets = adopted;
  }
}

/**
 * The report on `root`, by default the frame's document. Its order is the cascade's, and the layers
 * in `absent`, which stand in the CSS where they do not count, are not in the cascade either.
 */
function checkFrame(
  frame: Frame,
  options: CheckCascadeOptions,
  {
    absent = [],
    root = frame.document,
  }: { absent?: readonly string[]; root?: Document | ShadowRoot } = {},
): CascadeReport {
  const report = checkCascade({ output: "return", root, ...options });

  expect(report.supported).toBe(true);
  // Reversed, so that a probe that ranks nothing cannot repeat the reported order.
  expect(
    cascadeOrder(frame, root, [...absent, ...report.order].reverse()),
  ).toEqual(report.order);
  return report;
}

const checkSheets = (
  sheets: readonly string[],
  options: CheckCascadeOptions,
  absent?: readonly string[],
) => inFrame(sheets, "", (frame) => checkFrame(frame, options, { absent }));

/** The kinds of the problems, with the statement of a `layer-order`. */
const found = (problems: readonly CascadeProblem[]) =>
  problems.map((problem) =>
    problem.kind === "layer-order"
      ? [problem.kind, problem.statement]
      : [problem.kind],
  );

const nothing = (order: readonly string[]) => ({
  order,
  problems: [],
  supported: true,
  unreadable: [],
});

const acmeStatement = "@layer acme.tokens, acme.themes, acme.components;";
const acme = `${acmeStatement} @layer acme.components { .acme-button { color: rgb(0, 0, 255) } }`;
const acmeFinal =
  "@layer acme-final { .acme-button[disabled] { color: rgb(128, 128, 128) } }";
const northwind = `@layer northwind.tokens, northwind.components;
@layer northwind.components { .northwind-button { color: rgb(0, 128, 0) } }`;
/** Tailwind's CSS as the kits' fixtures shape it: its statement, preflight and a utility. */
const tailwind = `@layer properties;
@layer theme, base, components, utilities;
@layer base { *, ::before, ::after { margin: 0; padding: 0; border: 0 solid } button { background: transparent } }
@layer utilities { .p-2 { padding: 8px } }
@layer properties { *, ::before { --tw-font-weight: initial } }`;
const layersCss =
  "@layer properties, theme, base, acme, components, utilities;";

const correct = [
  "properties",
  "theme",
  "base",
  "acme",
  "components",
  "utilities",
];

describe("the sheets of the layer-order cases", () => {
  test("an application without the library's CSS", () => {
    const { order, problems } = checkSheets([applicationWithReset], acmeCall);

    expect(order).toEqual(["reset", "base", "components", "utilities"]);
    expect(found(problems)).toEqual([["layer-missing"]]);
  });

  test("library CSS that names the application's layers, then an application with a layer it does not name", () => {
    const sheets = [libraryNamingApplicationLayers, applicationWithReset];

    expect(checkSheets(sheets, acmeCall)).toEqual(
      nothing(["theme", "base", "acme", "components", "utilities", "reset"]),
    );
    // With the reset among the anchors, no place fits: it stands above the application's utilities.
    const anchors = {
      after: ["reset", "base"],
      before: ["components", "utilities"],
    };
    const { problems } = checkSheets(sheets, { anchors, layer: "acme" });
    expect(found(problems)).toEqual([["layer-order", null]]);
    expect(problems[0].message).toContain("components comes before reset");
  });

  test("the application first, then library CSS that names its layers", () => {
    const { order, problems } = checkSheets(
      [applicationWithReset, libraryNamingApplicationLayers],
      acmeCall,
    );

    expect(order).toEqual([
      "reset",
      "base",
      "components",
      "utilities",
      "theme",
      "acme",
    ]);
    expect(found(problems)).toEqual([["layer-order", null]]);
  });

  test("library CSS that names the application's layers, before and after Tailwind-like CSS", () => {
    expect(
      checkSheets([libraryNamingApplicationLayers, tailwindLike], acmeCall),
    ).toEqual(nothing(["theme", "base", "acme", "components", "utilities"]));

    const { problems } = checkSheets(
      [tailwindLike, libraryNamingApplicationLayers],
      acmeCall,
    );
    expect(found(problems)).toEqual([
      ["layer-order", "@layer theme, base, acme, components, utilities;"],
    ]);
  });

  test("a nested sublayer", () => {
    expect(checkSheets([nestedSublayer], acmeCall)).toEqual(nothing(["acme"]));
  });

  test("two libraries that name the application's layers", () => {
    const sheets = [
      firstLibraryNamingApplicationLayers,
      secondLibraryNamingApplicationLayers,
      tailwindLike,
    ];

    expect(
      checkSheets(sheets, { anchors: tailwindAnchors, layer: "a" }).problems,
    ).toEqual([]);
    expect(
      found(
        checkSheets(sheets, { anchors: tailwindAnchors, layer: "b" }).problems,
      ),
    ).toEqual([
      ["layer-order", "@layer theme, base, b, a, components, utilities;"],
    ]);
  });
});

describe("a library and Tailwind CSS", () => {
  test("without a statement, the library's CSS first: the library ranks below Tailwind's base", () => {
    const { order, problems } = checkSheets([acme, tailwind], acmeCall);

    expect(order).toEqual([
      "acme",
      "properties",
      "theme",
      "base",
      "components",
      "utilities",
    ]);
    expect(found(problems)).toEqual([["layer-order", layersCss]]);
  });

  test("without a statement, Tailwind first: the library ranks above the utilities", () => {
    const { order, problems } = checkSheets([tailwind, acme], acmeCall);

    expect(order).toEqual([
      "properties",
      "theme",
      "base",
      "components",
      "utilities",
      "acme",
    ]);
    expect(found(problems)).toEqual([["layer-order", layersCss]]);
  });

  test("the suggested statement, loaded first, orders both pages", () => {
    for (const sheets of [
      [acme, tailwind],
      [tailwind, acme],
    ]) {
      const [problem] = checkSheets(sheets, acmeCall).problems;
      const statement =
        problem.kind === "layer-order" ? problem.statement : null;

      expect(checkSheets([statement!, ...sheets], acmeCall)).toEqual(
        nothing(correct),
      );
    }
  });

  test("a hand-written layers.css: right when it loads first, late after the application's CSS", () => {
    expect(checkSheets([layersCss, acme, tailwind], acmeCall)).toEqual(
      nothing(correct),
    );
    expect(checkSheets([layersCss, tailwind, acme], acmeCall)).toEqual(
      nothing(correct),
    );

    expect(
      found(checkSheets([tailwind, layersCss, acme], acmeCall).problems),
    ).toEqual([["layer-order", layersCss]]);
  });

  // Tailwind's own output for the library's documented statement.
  test("the statement above the import, under Tailwind's own properties layer", () => {
    const css = cssOf("tailwind-properties-first");
    expect(css.indexOf("@layer properties;")).toBe(css.indexOf("@layer"));

    expect(checkSheets([css, acme], acmeCall)).toEqual(nothing(correct));
  });

  test("the statement as the first declaration, where Tailwind writes no properties layer", () => {
    const css = cssOf("tailwind-no-properties");
    expect(css).not.toContain("@layer properties;");
    expect(css.indexOf(layersCss)).toBe(css.indexOf("@layer"));

    expect(checkSheets([css, acme], acmeCall)).toEqual(nothing(correct));
  });

  test("the statement below the import comes too late", () => {
    const css = cssOf("tailwind-statement-below-import");
    expect(css.indexOf(layersCss)).toBeGreaterThan(
      css.indexOf("@layer theme, base, components, utilities;"),
    );

    const { order, problems } = checkSheets([css, acme], acmeCall);
    expect(order).toEqual([
      "properties",
      "theme",
      "base",
      "components",
      "utilities",
      "acme",
    ]);
    expect(found(problems)).toEqual([["layer-order", layersCss]]);
  });
});

describe("the replay", () => {
  test("reads a statement that a minifier split around the blocks", () => {
    const split = `@layer reset { h1 { margin: 0 } }
@layer acme, northwind;
@layer app { .app { color: red } }
@layer acme-final;`;

    expect(
      checkSheets([split, acme], {
        anchors: { after: ["reset"], before: ["app"] },
        layer: "acme",
      }),
    ).toEqual(nothing(["reset", "acme", "northwind", "app", "acme-final"]));
  });

  test("counts layers inside @media and @supports only when the condition holds, inside @container always", () => {
    const conditional = `@media not all { @layer in-unmatched-media { p { color: red } } }
@media (min-width: 1px) { @layer in-media { p { color: red } } }
@supports (display: no-such-value) { @layer unsupported { p { color: red } } }
@supports (display: grid) { @layer in-supports { p { color: red } } }
@container (min-width: 99999px) { @layer in-container { p { color: red } } }`;

    expect(
      checkSheets([conditional, acme], { layer: "acme" }, [
        "in-unmatched-media",
        "unsupported",
      ]),
    ).toEqual(nothing(["in-media", "in-supports", "in-container", "acme"]));
  });

  test("reports a library whose rules all stand inside an unmatched @media", () => {
    const { order, problems } = checkSheets(
      [`@media not all { ${acme.replace(acmeStatement, "")} }`],
      acmeCall,
      ["acme"],
    );

    expect(order).toEqual([]);
    expect(found(problems)).toEqual([["layer-missing"]]);
  });

  test("counts layers inside style rules and @scope, and leaves anonymous ones out", () => {
    const nested = `@layer { button { margin: 0 } @layer hidden { p { color: red } } }
@scope (.card) { @layer in-scope { p { color: red } } }
.acme-button { @layer acme.components { color: blue } }`;

    expect(checkSheets([nested], { layer: "acme" }, ["hidden"])).toEqual(
      nothing(["in-scope", "acme"]),
    );
  });

  test("skips a disabled sheet and one whose media attribute does not match", () => {
    inFrame(["@layer disabled;", "@layer for-print;", acme], "", (frame) => {
      const [first, second] = frame.document.querySelectorAll("style");
      first.sheet!.disabled = true;
      second.media = "not all";

      expect(
        checkFrame(frame, acmeCall, { absent: ["disabled", "for-print"] }),
      ).toEqual(nothing(["acme"]));
    });
  });

  test("reads adopted sheets after the others", () => {
    inFrame([tailwind], "", (frame) => {
      const adopted = new frame.window.CSSStyleSheet();
      adopted.replaceSync(acme);
      frame.document.adoptedStyleSheets = [adopted];

      const { order, problems } = checkFrame(frame, acmeCall);
      expect(order).toEqual([
        "properties",
        "theme",
        "base",
        "components",
        "utilities",
        "acme",
      ]);
      expect(found(problems)).toEqual([["layer-order", layersCss]]);
    });
  });
});

describe("a dotted layer", () => {
  const vendor = `@layer vendor.acme.tokens, vendor.acme.components;
@layer vendor.acme.components { .acme-button { color: blue } }`;
  const inside = `@layer components.acme.tokens, components.acme.components;
@layer components.acme.components { .acme-button { color: blue } }`;

  test("is placed by its first segment, and its rules are looked for under the whole name", () => {
    const call = { anchors: tailwindAnchors, layer: "vendor.acme" };

    expect(found(checkSheets([vendor, tailwind], call).problems)).toEqual([
      [
        "layer-order",
        "@layer properties, theme, base, vendor, components, utilities;",
      ],
    ]);
    const statement =
      "@layer properties, theme, base, vendor, components, utilities;";
    expect(checkSheets([statement, tailwind, vendor], call).problems).toEqual(
      [],
    );
    const other = "@layer vendor.globex { .globex-button { color: red } }";
    expect(
      found(checkSheets([statement, tailwind, other], call).problems),
    ).toEqual([["layer-missing"]]);
  });

  test("inside Tailwind's components: the anchor equal to its first segment is ignored", () => {
    // The documented anchors of this placement, and those of a top-level layer.
    for (const before of [["utilities"], tailwindAnchors.before]) {
      const call = {
        anchors: { after: tailwindAnchors.after, before },
        layer: "components.acme",
      };

      expect(found(checkSheets([inside, tailwind], call).problems)).toEqual([
        [
          "layer-order",
          "@layer properties, theme, base, components, utilities;",
        ],
      ]);
      // Tailwind's own statement, parsed first, orders the page.
      expect(checkSheets([tailwind, inside], call)).toEqual(
        nothing(["properties", "theme", "base", "components", "utilities"]),
      );
    }
  });
});

describe("several layers", () => {
  const trailingCall = {
    anchors: { after: ["utilities"] },
    layer: "acme-final",
  };

  test("a second call checks a trailing layer", () => {
    const statement =
      "@layer properties, theme, base, acme, components, utilities, acme-final;";
    const sheets = [acme, acmeFinal, tailwind];

    expect(checkSheets([statement, ...sheets], acmeCall).problems).toEqual([]);
    expect(checkSheets([statement, ...sheets], trailingCall)).toEqual(
      nothing([...correct, "acme-final"]),
    );
    expect(found(checkSheets(sheets, trailingCall).problems)).toEqual([
      [
        "layer-order",
        "@layer acme, properties, theme, base, components, utilities, acme-final;",
      ],
    ]);
  });

  test("a kit declared before the kit that it is built on", () => {
    expect(
      found(checkSheets([northwind, acme], northwindCall).problems),
    ).toEqual([["layer-order", "@layer acme, northwind;"]]);
    expect(checkSheets([acme, northwind], northwindCall)).toEqual(
      nothing(["acme", "northwind"]),
    );
  });

  test("a Tailwind statement that names only the base leaves the kit above the utilities", () => {
    const { order, problems } = checkSheets(
      [layersCss, tailwind, northwind, acme],
      northwindCall,
    );

    expect(order).toEqual([...correct, "northwind"]);
    const statement =
      "@layer properties, theme, base, acme, northwind, components, utilities;";
    expect(found(problems)).toEqual([["layer-order", statement]]);
    expect(
      checkSheets([statement, tailwind, northwind, acme], northwindCall)
        .problems,
    ).toEqual([]);
  });

  test("a base with a trailing layer, loaded first, leaves the kit above that layer", () => {
    const { order, problems } = checkSheets(
      [acme, acmeFinal, northwind],
      northwindCall,
    );

    expect(order).toEqual(["acme", "acme-final", "northwind"]);
    expect(found(problems)).toEqual([
      ["layer-order", "@layer acme, northwind, acme-final;"],
    ]);

    // The kit's modules name their base's layer first, so loaded first they order both.
    const after = `@layer acme, northwind; ${northwind}`;
    expect(checkSheets([after, acme, acmeFinal], northwindCall)).toEqual(
      nothing(["acme", "northwind", "acme-final"]),
    );
  });
});

describe("addresses, other origins and imports", () => {
  const url = (name: string) => `${location.origin}/check-cascade/${name}.css`;
  const foreign = "https://cdn.example/check-cascade/acme.css";

  beforeAll(async () => {
    await commands.serveStylesheets({
      [foreign]: `${acme} button { padding: 0 }`,
      [url("acme")]: acme,
      [url("globex")]: "@layer inner { p { color: red } } button { margin: 0 }",
      [url("missing")]: null,
      [url("reset")]:
        "button, input { margin: 0; font: inherit; color: inherit; line-height: 1 }",
    });
  });

  /** Renders sheets in order, a link for `{ href }`, and waits for each to load or fail. */
  function withSheets<T>(
    sheets: readonly (string | { readonly href: string })[],
    read: (frame: Frame) => T,
  ): Promise<T> {
    return renderCase(
      { body: "", order: "body-then-sheets", sheets: [] },
      async (frame) => {
        for (const sheet of sheets) {
          const element = frame.document.createElement(
            typeof sheet === "string" ? "style" : "link",
          );
          await new Promise((resolve) => {
            element.addEventListener("load", resolve);
            element.addEventListener("error", resolve);
            if (typeof sheet === "string") {
              element.textContent = sheet;
            } else {
              Object.assign(element, { href: sheet.href, rel: "stylesheet" });
            }
            frame.document.head.appendChild(element);
          });
        }
        return read(frame);
      },
    );
  }

  test("names the address of an unlayered reset, and null for an inline one", async () => {
    const report = await withSheets(
      [{ href: url("acme") }, { href: url("reset") }, "a { color: inherit }"],
      (frame) => checkFrame(frame, acmeCall),
    );

    expect(report).toEqual({
      order: ["acme"],
      problems: [
        {
          href: url("reset"),
          kind: "unlayered-reset",
          message: expect.stringContaining(url("reset")) as string,
          properties: ["margin", "font", "color"],
          selector: "button, input",
        },
        {
          href: null,
          kind: "unlayered-reset",
          message: expect.stringContaining("an inline stylesheet") as string,
          properties: ["color"],
          selector: "a",
        },
      ],
      supported: true,
      unreadable: [],
    });
    for (const { message } of report.problems) {
      expect(message).toContain("`@layer reset { … }`");
      expect(message).toContain('`@import "./reset.css" layer(reset);`');
      expect(message).toContain('"acme.base"');
    }
  });

  test("lists a stylesheet of another origin as unreadable, reads the others and does not throw", async () => {
    // Its order cannot be compared with the cascade, which does see that sheet.
    const report = await withSheets([{ href: foreign }, tailwind], (frame) =>
      checkCascade({ ...acmeCall, output: "return", root: frame.document }),
    );

    expect(report.supported).toBe(true);
    expect(report.unreadable).toEqual([foreign]);
    expect(report.order).toEqual([
      "properties",
      "theme",
      "base",
      "components",
      "utilities",
    ]);
    expect(found(report.problems)).toEqual([["layer-missing"]]);
    expect(report.problems[0].message).toContain(foreign);
  });

  test("walks an imported sheet in its layer, which counts even when the import fails", async () => {
    const importing = `@import url("${url("missing")}") layer(failed);
@import url("${url("globex")}") layer(vendor.globex);
@import url("${url("acme")}");
@import url("${url("globex")}") layer(for-print) not all;`;
    const report = await withSheets([importing], (frame) =>
      checkFrame(frame, { layer: "acme" }, { absent: ["inner", "for-print"] }),
    );

    expect(report.order).toEqual(["failed", "vendor", "acme"]);
    expect(report.problems).toEqual([]);
    // The rule of a failed import may have a sheet that the engine does not let a script read.
    expect(report.unreadable.filter((href) => href !== url("missing"))).toEqual(
      [],
    );
  });

  test("leaves out the layer of an import whose supports() does not hold", async () => {
    // Not compared with the engine: Firefox puts this layer in its order, although the
    // specification declares it only under the conditions of the import.
    const { order, problems } = await withSheets(
      [
        `@import url("${url("globex")}") layer(unsupported) supports(display: no-such-value);
@import url("${url("acme")}");`,
      ],
      ({ document: root }) =>
        checkCascade({ layer: "acme", output: "return", root }),
    );

    expect(order).toEqual(["acme"]);
    expect(problems).toEqual([]);
  });

  test("lists an imported sheet of another origin as unreadable", async () => {
    const { order, problems, unreadable } = await withSheets(
      [`@import url("${foreign}") layer(vendor);`],
      (frame) => checkFrame(frame, { layer: "acme" }),
    );

    expect(order).toEqual(["vendor"]);
    expect(found(problems)).toEqual([["layer-missing"]]);
    expect(unreadable).toEqual([foreign]);
  });
});

describe("roots", () => {
  test.each(["open", "closed"] as const)(
    "reports layers in a shadow tree adopted from another window (%s)",
    (mode) => {
      inFrame([], "", (frame) => {
        const host = frame.document.createElement("section");
        const root = host.attachShadow({ mode });
        document.body.appendChild(document.adoptNode(host));

        try {
          const sheet = document.createElement("style");
          root.appendChild(sheet);
          sheet.textContent = layersCss + acme;
          const inspect = () =>
            checkCascade({ ...acmeCall, root, output: "return" });

          expect(inspect()).toEqual(nothing(correct));
          sheet.textContent = tailwind + acme;
          expect(found(inspect().problems)).toEqual([
            ["layer-order", layersCss],
          ]);
        } finally {
          host.remove();
        }
      });
    },
  );

  test("a shadow root has layers of its own", () => {
    inFrame([tailwind, acme], '<div id="host"></div>', (frame) => {
      const root = frame.document
        .getElementById("host")!
        .attachShadow({ mode: "open" });
      root.innerHTML = `<style>${layersCss}</style><style>${acme}</style>`;
      const adopted = new frame.window.CSSStyleSheet();
      adopted.replaceSync(tailwind);
      root.adoptedStyleSheets = [adopted];

      expect(checkFrame(frame, acmeCall, { root })).toEqual(nothing(correct));
      expect(found(checkFrame(frame, acmeCall).problems)).toEqual([
        ["layer-order", layersCss],
      ]);
    });
  });

  test("a null root, such as the shadowRoot of a closed one, is not read as the document", () => {
    const host = document.createElement("div");
    host.attachShadow({ mode: "closed" });

    expect(
      checkCascade({
        ...acmeCall,
        output: "return",
        root: host.shadowRoot as unknown as ShadowRoot,
      }),
    ).toEqual({
      order: [],
      problems: [],
      supported: false,
      unreadable: [],
    });
  });

  test("the document of the page is the default, and an iframe's document is read with its own classes", () => {
    const style = document.createElement("style");
    style.textContent = "@layer page-only { .page-only { color: red } }";
    document.head.appendChild(style);
    try {
      const page = checkCascade({ layer: "page-only", output: "return" });
      expect(page.supported).toBe(true);
      expect(page.order).toContain("page-only");
      expect(
        page.problems.filter(({ kind }) => kind === "layer-missing"),
      ).toEqual([]);

      inFrame([acme], "", (frame) => {
        expect(frame.document.styleSheets[0].cssRules[0]).not.toBeInstanceOf(
          CSSLayerStatementRule,
        );
        expect(checkFrame(frame, acmeCall)).toEqual(nothing(["acme"]));
      });
    } finally {
      style.remove();
    }
  });
});

describe("unlayered resets", () => {
  const resets = (css: string) =>
    checkSheets([acme, css], acmeCall).problems.map((problem) =>
      problem.kind === "unlayered-reset"
        ? [problem.selector, problem.properties]
        : [problem.kind],
    );

  test("reports every element name and property of the documentation", () => {
    expect(
      resets(`* { margin: 0 }
button { padding: 0 1px }
input { border: 0 }
select { font: inherit }
textarea { background: none }
a { color: inherit }
h1, a, p { border-top-color: red; font-size: 1px }`),
    ).toEqual([
      ["*", ["margin"]],
      ["button", ["padding"]],
      ["input", ["border"]],
      ["select", ["font"]],
      ["textarea", ["background"]],
      ["a", ["color"]],
      ["h1, a, p", ["border", "font"]],
    ]);
  });

  test("reports `all` as every property of the documentation", () => {
    expect(resets("button { all: unset }")).toEqual([
      [
        "button",
        ["margin", "padding", "border", "font", "background", "color"],
      ],
    ]);
  });

  test("reports every selector that matches an element with nothing but a class", () => {
    expect(
      resets(`:where(button, input) { padding: 0 }
h1, :is(p, :where(a)) { color: inherit }
*:where(:not(html, iframe, img, svg):not(svg *, symbol *)) { all: unset }
button:not(.x, .y) { margin: 0 }
body a[href] { color: red }
h1, BUTTON { color: red }`).map(([selector]) => selector),
    ).toEqual([
      ":where(button, input)",
      "h1, :is(p, :where(a))",
      ":where(:not(html, iframe, img, svg):not(svg *, symbol *))",
      "button:not(.x, .y)",
      "body a[href]",
      expect.stringMatching(/^h1, button$/iu),
    ]);
  });

  test("passes layered resets, other properties and narrower selectors", () => {
    expect(
      resets(`@layer reset { * { margin: 0 } }
* { box-sizing: border-box; color-scheme: light }
a:hover { color: red }
.app a, .app :is(h1, a, p) { color: red }
.app :is(h1, a, p:not(.x)), .app:not(:has(p), a, b) { color: red }
.card:has(> :is(img, a, video:not([muted]))) { padding: 0 }
.app :where(button, a), :where(button, a):hover { margin: 0 }
a:not([href]):not([class]), button[type="submit"], *::before { color: inherit }
[data-tags="x, a, y"], .x\\,a { margin: 0 }
.app { a { color: red } }
@scope (.app) { a { color: red } }
@media not all { a { color: red } }`),
    ).toEqual([]);
  });
});

describe("options", () => {
  for (const { message, name, options } of optionErrors) {
    test(`throws a TypeError for ${name}`, () => {
      expect(() => checkCascade(options as CheckCascadeOptions)).toThrow(
        new TypeError(message),
      );
    });
  }
});

describe("output", () => {
  const warn = vi.spyOn(console, "warn");

  beforeEach(() => {
    warn.mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockReset();
  });

  test("prints each problem once, and nothing for a page without problems", () => {
    inFrame(
      [acme, tailwind, "a { color: inherit }"],
      "",
      ({ document: root }) => {
        const { problems } = checkCascade({ ...acmeCall, root });

        expect(problems).toHaveLength(2);
        expect(warn.mock.calls).toEqual(
          problems.map(({ message }) => [message]),
        );
      },
    );

    warn.mockClear();
    inFrame([layersCss, acme, tailwind], "", ({ document: root }) => {
      checkCascade({ ...acmeCall, output: "console", root });
    });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("read only", () => {
  /** The members of the CSSOM and the DOM that change a stylesheet; each one throws after this. */
  function forbidWrites(window: Frame["window"]): string[] {
    const forbidden: string[] = [];
    const page = window.document;
    const refuse = (name: string) => (): never => {
      throw new Error(`checkCascade() used ${name}`);
    };
    const names = [
      "CSSStyleSheet",
      "StyleSheet",
      "CSSRule",
      "CSSGroupingRule",
      "CSSStyleRule",
      "CSSStyleDeclaration",
      "MediaList",
      "Document",
      "ShadowRoot",
    ] as const;

    for (const name of names) {
      const { prototype } = window[name];
      for (const [member, descriptor] of Object.entries(
        Object.getOwnPropertyDescriptors(prototype),
      )) {
        const label = `${name}.${member}`;
        if (descriptor.set && descriptor.configurable) {
          Object.defineProperty(prototype, member, {
            ...descriptor,
            set: refuse(label),
          });
          forbidden.push(label);
        } else if (
          /^(?:insert|delete|append|remove|replace|add|set|create|write|open|close|adopt|import)/u.test(
            member,
          )
        ) {
          const own = descriptor.value as (...args: unknown[]) => unknown;
          Object.defineProperty(prototype, member, {
            configurable: true,
            // A document that the check creates for itself is no part of the page.
            value(this: unknown, ...args: unknown[]) {
              return this instanceof window.Document && this !== page
                ? own.apply(this, args)
                : refuse(label)();
            },
          });
          forbidden.push(label);
        }
      }
    }
    window.CSSStyleSheet = new Proxy(window.CSSStyleSheet, {
      construct: refuse("new CSSStyleSheet"),
    });
    return forbidden;
  }

  const sheetsOf = (root: Document | ShadowRoot) => [
    ...root.styleSheets,
    ...root.adoptedStyleSheets,
  ];

  test("changes no stylesheet, no element and no list of sheets", () => {
    inFrame(
      [acme, tailwind, "a { color: inherit }"],
      '<div id="host"></div>',
      (frame) => {
        const { document: root, window } = frame;
        const shadowRoot = root
          .getElementById("host")!
          .attachShadow({ mode: "open" });
        shadowRoot.innerHTML = `<style>${acme}</style>`;
        for (const tree of [root, shadowRoot]) {
          const adopted = new window.CSSStyleSheet();
          adopted.replaceSync(acmeFinal);
          tree.adoptedStyleSheets = [adopted];
        }

        const text = () =>
          [root, shadowRoot].map((tree) => [
            tree === root
              ? root.documentElement.outerHTML
              : shadowRoot.innerHTML,
            ...sheetsOf(tree).map((sheet) =>
              Array.from(sheet.cssRules, (rule) => rule.cssText).join("\n"),
            ),
          ]);
        const textBefore = text();
        const sheetsBefore = [root, shadowRoot].map(sheetsOf);
        const observer = new window.MutationObserver(() => undefined);
        for (const tree of [root, shadowRoot]) {
          observer.observe(tree, {
            attributes: true,
            characterData: true,
            childList: true,
            subtree: true,
          });
        }

        const forbidden = forbidWrites(window);
        expect(forbidden).toEqual(
          expect.arrayContaining([
            "CSSStyleSheet.insertRule",
            "CSSStyleSheet.replaceSync",
            "CSSGroupingRule.insertRule",
            "StyleSheet.disabled",
            "Document.createElement",
            "ShadowRoot.innerHTML",
          ]),
        );
        expect(() => new window.CSSStyleSheet()).toThrow(
          "checkCascade() used new CSSStyleSheet",
        );

        for (const tree of [root, shadowRoot]) {
          expect(
            checkCascade({ ...acmeCall, output: "return", root: tree })
              .supported,
          ).toBe(true);
        }

        expect(observer.takeRecords()).toEqual([]);
        expect(text()).toEqual(textBefore);
        // The same objects in the same order, not only equal ones.
        const sameSheets = [root, shadowRoot].map((tree, index) => {
          const sheets = sheetsOf(tree);
          return (
            sheets.length === sheetsBefore[index].length &&
            sheets.every((sheet, i) => sheet === sheetsBefore[index][i])
          );
        });
        expect(sameSheets).toEqual([true, true]);
      },
    );
  });
});
