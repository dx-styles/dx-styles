import { describe, expect, it } from "bun:test";
import { join } from "node:path";

import { layerOfDeclaration } from "./cascade-css";
import { buildExpression, itFails, runExpression, runtimeEntries } from "./in-every-entry";
import { errorOf, projectRoot, type StyleTransformOptions, transformStyles } from "./wyw-transform";

/**
 * The options of `createTheme()`: the class, the sublayer, the leaves and the
 * extra declarations of a theme. A wrong call gives one message in a build of
 * each output and without the plugin in `dx-styles` and `dx-styles/test-support`.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

const contract =
  '{ color: { bg: "var(--acme-bg)", fg: "var(--acme-fg, black)" }, gap: "var(--acme-gap)" }';
const sublayers = ["tokens", "themes", "contrast", "components"];
const cascade = { layer: "acme", sublayers };
const statement = "@layer acme { @layer tokens, themes, contrast, components; }";
/** `color-scheme: dark` as stylis writes it. */
const darkScheme = "-webkit-print-color-scheme:dark;color-scheme:dark;";
const bindAdvice =
  "If the contract or the values hold a call of dx-styles such as keyframes({ … }), bind it to a constant first: a build reads the argument of that call as the options.";

const theme = (values: string, options?: string) =>
  `createTheme(${contract}, ${values}${options === undefined ? "" : `, ${options}`})`;
/** A partial theme of one leaf with `extra`. */
const withExtra = (extra: string) =>
  theme('{ gap: "1px" }', `{ name: "acme-dark", partial: true, extra: ${extra} }`);

let fileIndex = 0;

/** Builds a module whose body follows the imports and the contract `tokens`. */
function buildModule(body: string, options: StyleTransformOptions = {}) {
  fileIndex += 1;

  return transformStyles(
    [
      'import { assignVars, createTheme, createTokenContract, createVar, css, keyframes } from "dx-styles";',
      'const tokens = createTokenContract({ bg: null, gap: { $default: "4px" } }, { prefix: "acme" });',
      body,
    ].join("\n"),
    join(projectRoot, ".tmp", "themes", `case-${fileIndex}.ts`),
    options,
  );
}

function runInEntries(expression: string): unknown[] {
  return runtimeEntries.map(([, entry]) => runExpression(expression, entry));
}

describe("a theme without options", () => {
  const values = '{ color: { bg: "white" }, gap: 0 }';

  it("builds what 1.x builds", async () => {
    const { code, cssText } = await buildExpression(theme(values), {
      classNameSlug: "[title]",
      dxStyles: { cascade },
    });

    expect(cssText).toBe(
      `${statement}\n@layer acme.themes{.value{--acme-bg:white;--acme-gap:0;}}\n`,
    );
    expect(code).toContain('export const value = "value";');
  });

  it("has the class of 1.x without the plugin", () => {
    expect(runInEntries(theme(values))).toEqual(["dxt_jrgygn", "dxt_jrgygn"]);
    expect(runInEntries(theme(values, "undefined"))).toEqual(["dxt_jrgygn", "dxt_jrgygn"]);
    expect(runInEntries(theme(values, "{}"))).toEqual(["dxt_jrgygn", "dxt_jrgygn"]);
  });

  it("may give no value where every leaf has a default", async () => {
    const defaults = 'createTheme({ bg: "var(--acme-bg, white)" }, {})';

    expect((await buildExpression(defaults)).code).toMatch(/export const value = "value_\w+";/u);
    for (const className of runInEntries(defaults)) {
      expect(className).toMatch(/^dxt_/u);
    }
  });
});

describe("a call without its arguments", () => {
  itFails("createTheme()", "dx-styles theme contract must be an object.");
  itFails(`createTheme(${contract})`, "dx-styles theme values must be an object.");
});

describe("a leaf without a value", () => {
  const missing = (path: string) =>
    `dx-styles createTheme(): Missing value for "${path}". Give it a value, or pass { partial: true }.`;

  itFails(theme('{ color: {}, gap: "1px" }'), missing("color.bg"));
  itFails(
    theme('{ color: { bg: null }, gap: "1px" }', '{ name: "acme-dark" }'),
    missing("color.bg"),
  );
  itFails(theme('{ gap: "1px" }'), missing("color"));
});

describe("a value of the wrong kind", () => {
  const invalid = (path: string) =>
    `dx-styles createTheme(): Invalid value for "${path}". A leaf takes a string or 0, and a group takes an object of values.`;

  itFails(theme('{ color: { bg: true }, gap: "1px" }'), invalid("color.bg"));
  itFails(theme('{ color: "red", gap: "1px" }'), invalid("color"));
  itFails(theme('{ color: { bg: ["red"] } }', "{ partial: true }"), invalid("color.bg"));
  itFails(
    theme('{ color: { bg: NaN }, gap: "1px" }'),
    'dx-styles createTheme() sets leaf "color.bg" to NaN, which is not a finite number.',
  );
  itFails(
    theme("{ gap: 8 }", "{ partial: true }"),
    'dx-styles createTheme() sets leaf "gap" to the number 8, which 1.x wrote as 8px.',
  );
});

describe("a value that reads the property of its own leaf", () => {
  const withFg = (value: string) =>
    theme(`{ color: { fg: ${JSON.stringify(value)} } }`, '{ name: "acme-dark", partial: true }');

  // Each leaves the property without a value in browsers, whatever the default is.
  for (const value of [
    "var(--acme-fg, black)",
    "VAR( --acme-fg )",
    "var(--acme-fg, black) !important",
    "color-mix(in srgb, var(--acme-fg, black), white 50%)",
    "calc((1px + var(--acme-fg)) * 2)",
    "var(--acme-bg, red) var(--acme-fg)",
    "var(--acme-fg, var(--acme-bg))",
  ]) {
    itFails(
      withFg(value),
      `dx-styles createTheme() sets leaf "color.fg" to ${JSON.stringify(value)}, which reads --acme-fg, the property of the leaf itself. In CSS that is a cycle, and the property gets no value. Write the value itself in place of the reference, or "initial" to go back to the default of the leaf. If the theme does not change the leaf, leave it out.`,
    );
  }

  // A leaf without a default: "initial" would leave the property without a value too.
  itFails(
    "createTheme(contract, contract)",
    'the property gets no value. Write the value itself in place of the reference. If the theme does not change the leaf, leave it out, with { partial: true }.',
  );
  itFails(
    'createGlobalTheme(":root", contract, contract)',
    'dx-styles createGlobalTheme() sets leaf "bg" to "var(--acme-bg)", which reads --acme-bg, the property of the leaf itself. In CSS that is a cycle, and the property gets no value. Write the value itself in place of the reference. If the theme does not change the leaf, leave it out.',
  );

  it("passes where the browser may leave the read out, and where it is none", async () => {
    for (const value of [
      "var(--acme-fg-hover, var(--acme-fg, black))",
      "var(--acme-fg-hover, color-mix(in srgb, var(--acme-fg), white))",
      "env(acme-fg, var(--acme-fg))",
      "attr(data-fg type(<color>), var(--acme-fg))",
      "if(style(--acme-dense: 1): red; else: var(--acme-fg))",
      '"var(--acme-fg)"',
      "--acme-var(--acme-fg)",
      "var(--acme-fg-hover)",
      "var(--ACME-FG)",
      "initial",
    ]) {
      const { cssText } = await buildExpression(withFg(value), { preprocessor: "none" });
      expect(cssText).toContain(`--acme-fg:${value};`);
      expect(runInEntries(withFg(value))).toEqual(["acme-dark", "acme-dark"]);
    }
  });

  it("passes in assignVars() and in css()", async () => {
    const own = "assignVars(contract, { bg: contract.bg })";

    expect((await buildExpression(`css(${own})`)).cssText).toContain("--acme-bg:var(--acme-bg);");
    expect(runInEntries(own)).toEqual(
      runtimeEntries.map(() => ({ "--acme-bg": "var(--acme-bg)" })),
    );
  });
});

describe("a named theme", () => {
  const named = `createTheme(tokens, { bg: "black" }, { name: "acme-dark", partial: true, extra: { colorScheme: "dark" } })`;

  it("has its name as its class in every place, minified or not", async () => {
    for (const minifyClassNames of [false, true]) {
      const { code, cssText, metadata } = await buildModule(
        `export const dark = ${named};\nexport const themes = { dark };`,
        {
          dxStyles: { cascade, minifyClassNames },
          pluginOptions: { outputMetadata: true },
          salted: true,
        },
      );

      expect(cssText).toBe(
        `${statement}\n@layer acme.themes{.acme-dark{--acme-bg:black;${darkScheme}}}\n`,
      );
      expect(code).toContain('export const dark = "acme-dark";');

      const processor = metadata?.processors.find(({ displayName }) => displayName === "dark");
      expect(processor?.className).toBe("acme-dark");
      expect(JSON.stringify(processor?.artifacts)).toContain(
        '{"className":"acme-dark","composeRefs":[],"kind":"theme","node":"theme","preevalClassName":"acme-dark","variables":["--acme-bg"]}',
      );
    }
  });

  it("gives its name without the plugin", () => {
    for (const [, entry] of runtimeEntries) {
      const tokens = entry.createTokenContract({ bg: null }, { prefix: "acme" });
      expect(entry.createTheme(tokens, { bg: "black" }, { name: "acme-dark" })).toBe("acme-dark");
    }
  });

  it("is written in the output of every option", async () => {
    for (const [dxStyles, start] of [
      [{}, ".acme-dark{"],
      [{ layer: "acme" }, "@layer acme{.acme-dark{"],
      [{ output: "atomic" }, ".acme-dark{"],
    ] as const) {
      const { cssText } = await buildModule(`export const dark = ${named};`, { dxStyles });
      expect(cssText).toBe(
        `${start}--acme-bg:black;${darkScheme}}${start.startsWith("@") ? "}" : ""}\n`,
      );
    }
  });

  const rule = `Use letters, digits, "-", "_" and the non-ASCII characters that a CSS identifier allows, and start with no digit, no "-" before a digit, and no "--".`;

  for (const name of ["", "-", "a b", "1a", "-1a", "--a", "a:b", ".a", "a.b", " a"]) {
    itFails(
      theme(
        "{}",
        `{ name: ${JSON.stringify(name)}, partial: true, extra: { colorScheme: "dark" } }`,
      ),
      `dx-styles createTheme() option "name" is ${JSON.stringify(name)}, which is not one class name without escapes. ${rule}`,
    );
  }

  itFails(
    theme("{}", '{ name: 1, partial: true, extra: { colorScheme: "dark" } }'),
    'dx-styles createTheme() option "name" is 1, which is not one class name without escapes.',
  );
  itFails(
    theme("{}", '{ name: "dx-a0_0123abcd", partial: true, extra: { colorScheme: "dark" } }'),
    'dx-styles createTheme() option "name" is "dx-a0_0123abcd", which has the form of an atomic class, so cx() would drop it or another class. Write another name.',
  );

  it("takes every name that a class selector holds without an escape", () => {
    for (const name of ["a", "_a", "-a", "-_", "acme-Dark_2", "тёмная", "dx-dark"]) {
      const options = `{ name: ${JSON.stringify(name)}, partial: true, extra: { colorScheme: "dark" } }`;
      expect(runInEntries(theme("{}", options))).toEqual([name, name]);
    }
  });

  it("fails when two themes of a file have one name", async () => {
    const message = await errorOf(() =>
      buildModule(
        [
          'export const dark = createTheme(tokens, { bg: "black" }, { name: "acme-dark" });',
          'export const night = createTheme(tokens, { bg: "navy" }, { name: "acme-dark" });',
        ].join("\n"),
      ),
    );

    expect(message).toContain(
      'dx-styles createTheme() themes "dark" and "night" of one file both have the name "acme-dark". Give one of them another name, or write more for this class with createGlobalTheme(".acme-dark", …), under cascade with the option { sublayer: "themes" }.',
    );
  });
});

describe("the sublayer of a theme", () => {
  const themeIn = (sublayer: string) =>
    `export const more = createTheme(tokens, { bg: "white" }, { name: "acme-more", sublayer: ${JSON.stringify(sublayer)} });`;

  it("is themes, or one that the build declares after it", async () => {
    for (const sublayer of ["themes", "contrast"]) {
      const { cssText } = await buildModule(themeIn(sublayer), { dxStyles: { cascade } });
      expect(layerOfDeclaration(cssText, "--acme-bg", "white")).toBe(`acme.${sublayer}`);
    }

    // The name of a sublayer is the library's, whatever it says.
    const { cssText } = await buildModule(themeIn("none"), {
      dxStyles: {
        cascade: { layer: "acme", sublayers: ["tokens", "themes", "none", "components"] },
      },
    });
    expect(layerOfDeclaration(cssText, "--acme-bg", "white")).toBe("acme.none");
  });

  const range =
    'outside its range: "themes", or a sublayer declared between "themes" and "components"';

  it("fails outside that range", async () => {
    for (const sublayer of ["tokens", "components", "dark"]) {
      expect(
        await errorOf(() => buildModule(themeIn(sublayer), { dxStyles: { cascade } })),
      ).toContain(
        `dx-styles: createTheme() names the sublayer "${sublayer}", ${range} (here: themes, contrast).`,
      );
    }
  });

  it("fails without the plugin where no build could declare it", () => {
    for (const [, entry] of runtimeEntries) {
      for (const sublayer of ["tokens", "components", "a.b", ""]) {
        expect(() =>
          runExpression(
            theme('{ gap: "1px" }', `{ partial: true, sublayer: "${sublayer}" }`),
            entry,
          ),
        ).toThrow(`dx-styles: createTheme() names the sublayer "${sublayer}", ${range}.`);
      }

      expect(
        runExpression(
          theme('{ gap: "1px" }', '{ name: "acme-more", partial: true, sublayer: "contrast" }'),
          entry,
        ),
      ).toBe("acme-more");
    }
  });

  it("needs the option cascade", async () => {
    for (const dxStyles of [{}, { layer: "acme" }, { output: "atomic" }]) {
      for (const sublayer of ["themes", "contrast", "tokens"]) {
        expect(await errorOf(() => buildModule(themeIn(sublayer), { dxStyles }))).toContain(
          "dx-styles: createTheme() has the option sublayer, which needs the plugin option cascade. Set cascade, or remove sublayer.",
        );
      }
    }
  });
});

describe("the options object", () => {
  const known = "Known options: name, sublayer, partial, extra. Remove or correct the key.";

  itFails(
    theme('{ gap: "1px" }', '{ partial: true, stability: "stable" }'),
    `dx-styles createTheme() has an unknown option "stability". ${known} ${bindAdvice}`,
  );
  for (const [options, description] of [
    ['"dark"', '"dark"'],
    ["null", "null"],
    ["[]", "an array"],
    ["false", "false"],
  ]) {
    itFails(
      theme('{ gap: "1px" }', options),
      `dx-styles createTheme() options are ${description}. Write an object, such as { extra: { colorScheme: "dark" } }. ${bindAdvice}`,
    );
  }
  itFails(
    theme('{ gap: "1px" }', "{ partial: false }"),
    'dx-styles createTheme() option "partial" is false. Write true, or leave the option out.',
  );
  itFails(
    theme('{ gap: "1px" }', "{ partial: true, sublayer: 1 }"),
    'dx-styles createTheme() option "sublayer" is 1. Write the name of a sublayer, such as "themes".',
  );
  itFails(
    withExtra('"color-scheme: dark"'),
    'dx-styles createTheme() option "extra" is "color-scheme: dark". Write an object of declarations.',
  );

  it("are checked before the values", async () => {
    const expression = theme("{}", '{ nam: "acme-dark" }');

    expect(await errorOf(() => buildExpression(expression))).toContain('unknown option "nam"');
    for (const [, entry] of runtimeEntries) {
      expect(() => runExpression(expression, entry)).toThrow('unknown option "nam"');
    }
  });

  it("say how to write a call of dx-styles that stands in another argument", async () => {
    const options = '{ name: "acme-dark" }';
    const inPlace = (call: string) =>
      `export const dark = createTheme({ bg: "var(--acme-bg)", x: "var(--acme-x)" }, { bg: "red", x: ${call} }, ${options});`;

    expect(await errorOf(() => buildModule(inPlace('createVar("k")')))).toContain(
      `dx-styles createTheme() options are "k". Write an object, such as { extra: { colorScheme: "dark" } }. ${bindAdvice}`,
    );
    expect(
      await errorOf(() => buildModule(inPlace("keyframes({ from: { opacity: 0 } })"))),
    ).toContain(`dx-styles createTheme() has an unknown option "from". ${known} ${bindAdvice}`);

    expect(
      await errorOf(() =>
        buildModule(
          `export const dark = createTheme(createTokenContract({ bg: null }, { prefix: "acme" }), { bg: "red" }, ${options});`,
        ),
      ),
    ).toContain(`dx-styles createTheme() has an unknown option "prefix". ${known} ${bindAdvice}`);

    const { cssText } = await buildModule(`const x = createVar("k");\n${inPlace("x")}`);
    expect(cssText).toMatch(/^\.acme-dark\{--acme-bg:red;--acme-x:var\(--[\w-]+\);\}/u);
  });
});

describe("a partial theme", () => {
  it("declares only the leaves it is given", async () => {
    const { cssText } = await buildExpression(
      theme('{ color: { fg: "white" } }', '{ name: "acme-dark", partial: true }'),
    );

    expect(cssText).toBe(".acme-dark{--acme-fg:white;}\n");
  });

  it("takes a part of a contract", async () => {
    const { cssText } = await buildModule(
      [
        'const nested = createTokenContract({ color: { bg: null, fg: null }, gap: null }, { prefix: "acme" });',
        'export const dark = createTheme(nested.color, { fg: "white" }, { name: "acme-dark", partial: true });',
      ].join("\n"),
    );

    expect(cssText).toBe(".acme-dark{--acme-color-fg:white;}\n");
  });

  const nothing =
    "dx-styles createTheme() declares nothing. Give it a value or an extra, or remove the call.";

  itFails(theme("{}", "{ partial: true }"), nothing);
  itFails(
    theme('{ gap: "", color: { bg: undefined } }', '{ name: "acme-dark", partial: true }'),
    nothing,
  );
  itFails(theme("{}", '{ partial: true, extra: { "@media print": {} } }'), nothing);
  itFails(
    theme(
      "{}",
      '{ partial: true, extra: { "--x": "", color: undefined, "@media print": { color: null, "@media screen": {} } } }',
    ),
    nothing,
  );
  itFails(
    'createTheme("tokens", {}, { partial: true })',
    "dx-styles theme contract must be an object.",
  );
  itFails(theme('"red"', "{ partial: true }"), "dx-styles theme values must be an object.");
  itFails(
    theme("undefined", '{ partial: true, extra: { colorScheme: "dark" } }'),
    "dx-styles theme values must be an object.",
  );
});

describe("the extra declarations of a theme", () => {
  const golden = `const other = createTokenContract({ ring: null }, { prefix: "northwind" });
export const dark = createTheme(tokens, { bg: "black !important" }, {
  name: "acme-dark",
  partial: true,
  extra: {
    "@media (prefers-contrast: more)": {
      "@supports (color: color(display-p3 1 1 1))": { "--acme-bg": "color(display-p3 0 0 0)" },
      colorScheme: "only dark",
      ...assignVars(other, { ring: "2px" }),
    },
    ...assignVars(other, { ring: "1px !important" }),
    "@container card (width > 1px)": { width: 8 },
    colorScheme: "dark",
    opacity: 1,
  },
});`;

  it("follow the values, and their blocks follow every declaration", async () => {
    const { cssText } = await buildModule(golden);

    expect(cssText).toBe(
      [
        `.acme-dark{--acme-bg:black!important;--northwind-ring:1px!important;${darkScheme}opacity:1;}`,
        "@media (prefers-contrast: more){.acme-dark{-webkit-print-color-scheme:only dark;color-scheme:only dark;--northwind-ring:2px;}@supports (color: color(display-p3 1 1 1)){.acme-dark{--acme-bg:color(display-p3 0 0 0);}}}",
        "@container card (width > 1px){.acme-dark{width:8px;}}\n",
      ].join(""),
    );
  });

  it("keep that order where the preprocessor leaves the blocks nested", async () => {
    const { cssText } = await buildModule(golden, {
      dxStyles: { cascade: { ...cascade, preprocessor: "none" } },
      preprocessor: "none",
    });

    expect(cssText).toContain(
      ".acme-dark {@layer acme.themes{--acme-bg:black !important;--northwind-ring:1px !important;color-scheme:dark;opacity:1;@media (prefers-contrast: more){color-scheme:only dark;--northwind-ring:2px;@supports (color: color(display-p3 1 1 1)){--acme-bg:color(display-p3 0 0 0);}}@container card (width > 1px){width:8px;}}}",
    );
  });

  it("count as custom properties of the theme in an explain report, under a condition too", async () => {
    const { metadata } = await buildModule(
      `export const dark = createTheme(tokens, { bg: "", gap: "1px" }, {
        partial: true,
        extra: {
          "--acme-own": "1px",
          "@media print": { "@supports (color: red)": { "--acme-print": "1px", "--acme-own": "2px" } },
        },
      });`,
      { pluginOptions: { outputMetadata: true } },
    );

    expect(JSON.stringify(metadata?.processors)).toContain(
      '"variables":["--acme-gap","--acme-own","--acme-print"]',
    );
  });

  it("skip undefined, null and false", async () => {
    const { cssText } = await buildExpression(
      withExtra('{ color: undefined, "--x": null, "@media print": false, colorScheme: "dark" }'),
    );

    expect(cssText).toBe(`.acme-dark{--acme-gap:1px;${darkScheme}}\n`);
  });

  const takes =
    "It takes custom properties, CSS properties and @media, @supports and @container blocks.";

  itFails(
    withExtra('{ "@media print": { "&:hover": { color: "red" } } }'),
    `dx-styles createTheme() extra has "&:hover" at "@media print". ${takes}`,
  );
  for (const key of ["&:hover", ".a", "$rtl", "$noflip", "@layer acme", "@starting-style"]) {
    itFails(
      withExtra(`{ ${JSON.stringify(key)}: { color: "red" } }`),
      `dx-styles createTheme() extra has ${JSON.stringify(key)}. ${takes}`,
    );
  }
  for (const key of ["@MEDIA print", "@media", "@media(min-width: 1px)", "@supports(color: red)"]) {
    itFails(
      withExtra(`{ ${JSON.stringify(key)}: { color: "red" } }`),
      `dx-styles createTheme() extra has ${JSON.stringify(key)}. ${takes} Write the name of a block in lower case, and a space after it.`,
    );
  }
  itFails(withExtra("{ $rtl: true }"), `dx-styles createTheme() extra has "$rtl". ${takes}`);

  const sets = (place: string, property: string, value: string) =>
    `dx-styles createTheme() extra${place} sets "${property}" to ${value}`;
  const primitive = "which is not a string or a number.";

  itFails(withExtra("{ color: true }"), `${sets("", "color", "true")}, ${primitive}`);
  itFails(withExtra('{ color: ["red"] }'), `${sets("", "color", "an array")}, ${primitive}`);
  itFails(withExtra('{ color: { bg: "red" } }'), `${sets("", "color", "an object")}, ${primitive}`);
  itFails(withExtra('{ "--x": {} }'), `${sets("", "--x", "an object")}, ${primitive}`);
  itFails(
    withExtra('{ "@supports (color: red)": { "@media print": { color: true } } }'),
    `${sets(' at "@supports (color: red) @media print"', "color", "true")}, ${primitive}`,
  );
  itFails(
    withExtra('{ "@media print": "red" }'),
    `${sets("", "@media print", '"red"')}, which is not an object of declarations.`,
  );
  itFails(
    withExtra("{ width: Infinity }"),
    `${sets("", "width", "Infinity")}, which is not a finite number.`,
  );
  itFails(
    withExtra('{ "--x": 8 }'),
    `${sets("", "--x", "the number 8")}, which 1.x wrote as 8px. Write "8px" for a length`,
  );
  itFails(
    withExtra('{ "@media print": { "--x": 8 } }'),
    sets(' at "@media print"', "--x", "the number 8"),
  );
  itFails(
    withExtra("{ color: emptyValue }"),
    `${sets("", "color", "emptyValue")}, which only a custom property can hold.`,
  );
  itFails(
    withExtra('{ "--dx-styles-empty": "red" }'),
    "dx-styles createTheme() extra declares --dx-styles-empty, a name that dx-styles reserves for emptyValue.",
  );

  const complete =
    'Close every bracket and string. Put an address with a quote or a bracket in quotes. Outside strings and url(), end an escape such as \\e900 with a space, and write no comment, "//", "/ *", "* /", "{", "}" or "@"';
  // A build loses the block of such a condition with no message, or every rule after it.
  const open = (key: string, place = "") =>
    `dx-styles createTheme() extra has ${JSON.stringify(key)}${place}, whose condition is empty or not complete in every build. Write one such as "@media (min-width: 40em)". ${complete}, and no ";". A condition holds an "@" only as "at-rule(@name)" or "not at-rule(@name)".`;

  for (const key of [
    "@media ",
    "@supports  ",
    "@media (prefers-contrast: more",
    "@media (min-width: 1px))",
    "@media (min-width: 1px]",
    '@supports (content: "a)',
    "@media screen \\",
    "@media screen;",
    "@supports (--x: a;b)",
    "@media screen {",
    "@media screen }",
    "@media screen {}",
    "@media /* print",
    "@media (/* ' */ min-width: 1px)",
    "@media screen */",
    // stylis drops the space, so that a comment opens.
    "@media screen / * print",
    "@media screen * / print",
    // stylis reads a comment to the end of the line.
    "@media screen // print",
    // stylis takes the `{` into the escape, skips from `@-` to the next `-`, and reads `@\(` as an open bracket.
    "@container \\9ED1",
    "@media @-acme",
    "@media @\\(",
    // Under a colon outside brackets, stylis reads what stands in the brackets.
    "@supports a:(b) at-rule(@page)",
  ]) {
    itFails(withExtra(`{ ${JSON.stringify(key)}: { color: "red" } }`), open(key));
  }
  itFails(
    withExtra('{ "@media print": { "@container (width > 1px": { color: "red" } } }'),
    open("@container (width > 1px", ' at "@media print"'),
  );

  it("keep a condition that closes as it is", async () => {
    for (const key of [
      '@supports (content: "a;b{}/*)")',
      "@supports (content: '\\'')",
      "@supports selector(.a\\{b:not([data-x]))",
      "@supports (background: url(http://acme.test/a.png)) and (not (color: red !important))",
      "@supports (background: url(//acme.test/a.png;b))",
      "@container card style(--acme-own: 1px)",
      "@container \\9ED1 (min-width: 1px)",
      "@supports at-rule(@starting-style)",
      "@supports not at-rule(@-webkit-keyframes)",
      "@supports (font-family: \\009ED1)",
      '@supports (content: "\\9ED1@-")',
      "@media screen and (min-width: 1px),print",
    ]) {
      const expression = withExtra(`{ ${JSON.stringify(key)}: { opacity: 0.5 } }`);

      expect((await buildExpression(expression)).cssText).toBe(
        `.acme-dark{--acme-gap:1px;}${key}{.acme-dark{opacity:0.5;}}\n`,
      );
      expect(runInEntries(expression)).toEqual(["acme-dark", "acme-dark"]);
    }
  });

  // A build finds the unit of a number by the name in camel case: `line-height: 1.5` would become `1.5px`.
  for (const [key, name] of [
    ["line-height", "lineHeight"],
    ["Font-Weight", "fontWeight"],
    ["-webkit-line-clamp", "WebkitLineClamp"],
    ["-ms-flex", "msFlex"],
  ]) {
    for (const value of ["1.5", '"1.5"']) {
      itFails(
        withExtra(`{ "@media print": { ${JSON.stringify(key)}: ${value} } }`),
        `dx-styles createTheme() extra has ${JSON.stringify(key)} at "@media print". Write the property in camel case: "${name}".`,
      );
    }
  }

  for (const name of ["--", "--k k", "--k;color", "--k{", "--k:"]) {
    itFails(
      withExtra(`{ ${JSON.stringify(name)}: "red" }`),
      `dx-styles createTheme() extra has ${JSON.stringify(name)}, which is not the name of a custom property. Write at least one character after "--", and use only letters, digits, "-", "_" and the non-ASCII characters that a CSS identifier allows.`,
    );
  }

  const incomplete = (value: string, place = "") =>
    `${sets(place, "--x", JSON.stringify(value))}, which is not one complete value in every build. ${complete}, no ";" outside brackets, and no "!" but that of a last "!important".`;

  // A build writes each of these with no message, and browsers drop it, the next declaration or every later rule.
  for (const value of [
    "calc(1px",
    "1px)",
    "1px; color: red",
    "1px }",
    "'a",
    "/* a",
    "1px \\",
    "1px !x",
    // an address without quotes, which browsers read to the first `)`,
    "url(data:image/svg+xml,<svg xmlns='a'><path transform='rotate(45)'/></svg>)",
    "linear-gradient(red, blue)url(a'b')",
    'url(\u00a0"a(1).png")',
    // CSS that browsers read right, and stylis does not: a comment to the end of the line,
    "a // b",
    "https://acme.example/docs",
    "calc(1px // 2)",
    "URL(//acme.example/a.png)",
    // a comment that opens where the space goes,
    "1 / * 2",
    "1 /\n* 2",
    "1 * / 2",
    // a rule,
    "{ a: b; c: d }",
    '{"a":1}',
    // an escape that takes the character after it, be it the `;`, a bracket, a quote or a backslash,
    "\\e900",
    "var(--acme-other, \\9ED1)",
    "\\9ED1'//'",
    "\\9ED1\\/*",
    "\\5FAE\\8F6F",
    "\\e900!important",
    // an `@`: with a "-" after it stylis skips to the next one, and with an escape it opens a bracket,
    "@-x",
    "@\\(",
    "a@b",
    // a string that opens in a comment, and any other comment.
    "[a /* ' */ b]",
    "/* ' */ a // b /* ' */",
    "/* a */ 1px",
    "--acme-url(/* a */)",
    'url("a.png" /* a */)',
  ]) {
    itFails(withExtra(`{ "--x": ${JSON.stringify(value)} }`), incomplete(value));
  }
  for (const value of ["calc(1px", "a // b"]) {
    itFails(
      withExtra(
        `{ "@supports (color: red)": { "@media print": { "--x": ${JSON.stringify(value)} } } }`,
      ),
      incomplete(value, ' at "@supports (color: red) @media print"'),
    );
  }

  it("keep a complete value as it is", async () => {
    for (const value of [
      "1px !IMPORTANT",
      "1px!important",
      "a, (b; c) [d]",
      "1 / 2 * 3",
      "url(data:image/png;base64,AA//BB==)",
      '"a;b)\\""',
      '"a // b" / "{" / "/*"',
      "\\{\\/\\/",
      '"@-x \\9ED1"',
      '--acme-url(var(--y), "(")',
      "--acme-url(//acme.example, {a}, @-x, \\31)",
      '"\\31\nb"',
    ]) {
      const expression = withExtra(`{ "--x": ${JSON.stringify(value)} }`);

      expect((await buildExpression(expression, { preprocessor: "none" })).cssText).toContain(
        `--x:${value};`,
      );
      expect(runInEntries(expression)).toEqual(["acme-dark", "acme-dark"]);
    }
  });

  it("keep a URL without quotes and an escape that ends, and the CSS after them", async () => {
    for (const value of [
      "url(https://acme.example/a.png)",
      "url(//acme.example/a.png)",
      "url( //acme.example/a{b}.png )",
      "image-set(url(//acme.example/a.png) 1x,url(https://acme.example/b.png) 2x)",
      "url(//acme.example/\\9ED1@-x.png)",
      "url(/a/*.png)",
      "url(a[b{c.png)",
      "Url(/a/*.png)",
      "\\e900 ",
      "\\00e900",
      "\\5FAE \\8F6F ",
      "var(--acme-other,\\9ED1 )",
      "\\9ED1 !important",
    ]) {
      for (const property of ["--x", "backgroundImage"]) {
        const expression = withExtra(
          `{ ${JSON.stringify(property)}: ${JSON.stringify(value)}, "@media print": { opacity: 0.5 } }`,
        );

        expect((await buildExpression(expression)).cssText).toEndWith(
          `:${value};}@media print{.acme-dark{opacity:0.5;}}\n`,
        );
        expect(runInEntries(expression)).toEqual(["acme-dark", "acme-dark"]);
      }
    }
  });
});

describe("the class of an unnamed theme without the plugin", () => {
  it("depends on the extra declarations and the sublayer", () => {
    for (const [entryName, entry] of runtimeEntries) {
      const classes = [
        theme('{ gap: "1px" }', "{ partial: true }"),
        theme('{ gap: "1px" }', '{ partial: true, extra: { colorScheme: "dark" } }'),
        theme(
          '{ gap: "1px" }',
          '{ partial: true, extra: { "@media print": { colorScheme: "dark" } } }',
        ),
        theme('{ gap: "1px" }', '{ partial: true, sublayer: "contrast" }'),
        theme('{ gap: "1px" }', '{ partial: true, sublayer: "density" }'),
        theme("{}", '{ partial: true, extra: { colorScheme: "dark" } }'),
        theme("{}", '{ partial: true, extra: { colorScheme: "light" } }'),
      ].map((expression) => runExpression(expression, entry));

      expect(new Set(classes).size, entryName).toBe(classes.length);
      for (const className of classes) {
        expect(className, entryName).toMatch(/^dxt_[0-9a-z]+$/u);
      }
    }
  });

  it("is the same in both entries and in the build's evaluation", async () => {
    const expression = theme(
      '{ gap: "1px" }',
      '{ partial: true, sublayer: "contrast", extra: { colorScheme: "dark" } }',
    );
    const [className, ...others] = runInEntries(expression);
    const { metadata } = await buildExpression(expression, {
      dxStyles: { cascade },
      pluginOptions: { outputMetadata: true },
    });

    expect(others).toEqual([className]);
    expect(JSON.stringify(metadata?.processors)).toContain(
      `"preevalClassName":"${String(className)}"`,
    );
  });
});

describe("a theme inside a function or a loop", () => {
  it("fails where it reads a parameter or a loop variable, with the message of WyW", async () => {
    expect(
      await errorOf(() =>
        buildModule(
          'export const themeOf = (bg: string) => createTheme(tokens, { bg }, { name: "acme-dark" });',
        ),
      ),
    ).toContain(
      "This identifier cannot be used in the template, because it is a function parameter.",
    );
    expect(
      await errorOf(() =>
        buildModule(
          'export const list: string[] = [];\nfor (const bg of ["red", "blue"]) list.push(createTheme(tokens, { bg }));',
        ),
      ),
    ).toContain(
      "This identifier cannot be used in the template, because its local snapshot depends on executed side effects that cannot be safely hoisted.",
    );
  });

  it("is one class where it reads constants only", async () => {
    const { code, cssText } = await buildModule(
      [
        'export const themeOf = () => { const bg = "red"; return createTheme(tokens, { bg }, { name: "acme-a" }); };',
        'export const once = (() => { const bg = "blue"; return createTheme(tokens, { bg }, { name: "acme-b" }); })();',
      ].join("\n"),
    );

    expect(cssText).toBe(".acme-a{--acme-bg:red;}\n.acme-b{--acme-bg:blue;}\n");
    expect(code).toContain('return "acme-a";');
    expect(code).toContain('return "acme-b";');
  });
});
