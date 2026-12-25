import { describe, expect, it } from "bun:test";

import {
  buildExpression,
  buildModule,
  itFails,
  runExpression,
  runtimeEntries,
} from "./in-every-entry";
import { errorOf } from "./wyw-transform";

/**
 * The keys and the values of a style go into the stylesheet as written. One that
 * takes the CSS after it along is an error, and any other builds as it stands. Each
 * expression runs in a build of each output, and without the plugin in `dx-styles`
 * and `dx-styles/test-support`.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

const text = (value: string) => JSON.stringify(value);
const incomplete =
  'which is not complete, so it can take the CSS after it along. Close every bracket and comment, and every string in the line where it opens. Put an address with a quote or a bracket in quotes. Outside strings and url() write no "//", no "/ *" and no ";" between "{" and "}".';
const lost =
  'which holds an object or undefined. Write text in its place. In a selector: a class or an attribute of your own, not the result of css() or recipe(); slotRecipe() styles elements together. After a state of a part that has a list of values: one of them or "any", as in popup.when.side.top. In a value: the field that holds the text, such as image.src.';

describe("a value that takes the CSS after it along", () => {
  for (const value of [
    // open at its end, for browsers and stylis alike,
    "calc(1px + 2px",
    "[a",
    '"a',
    "'a\\'",
    '"a\nb"',
    '"a\rb"',
    '"a\fb"',
    '"a\n}',
    'url("https://acme.example/\n a.png")',
    "'a /* b\nc */ d'",
    "url(a.png",
    // an address without quotes, which browsers read to the first `)`,
    "url(data:image/svg+xml,<svg xmlns='a'><path transform='rotate(45)'/></svg>)",
    'image-set(URL(a"b(c)"d) 1x)',
    "red url(a'b'),url(c)",
    "url(a),url(b'c')",
    "{a:url(b'c')}",
    "linear-gradient(red, blue)url(a'b')",
    "url(a)url(b'c')",
    "/* x */url(a'b')",
    "\"a\"url(b'c')",
    "url(var(--y))",
    // one with a quote behind a space that is white space in JavaScript only,
    'url(\u00a0"a(1).png")',
    // a function whose name only ends like `url()`, so that its brackets and comments count,
    "--acme-url({)",
    "--acme-url(/a/*.png)",
    "red /* x",
    "{ red",
    "red \\",
    // closed too early,
    "red}",
    "1px)",
    "(1px])",
    // a comment of stylis to the end of its line,
    "red // x",
    "calc(1px // 2)",
    "([a] // b)",
    "https://acme.example",
    "URL(//acme.example/a.png)",
    'red // "x"',
    "red //* x */",
    // a comment that opens where stylis drops the space,
    "1 / * 2",
    // and a declaration that ends inside the braces.
    "{ a: b; c: d }",
    "{ a: calc(1px); b: calc(2px) }",
  ]) {
    itFails(
      `css({ "--x": ${text(value)} })`,
      `dx-styles css() sets "--x" to ${text(value)}, ${incomplete}`,
    );
  }

  for (const [style, call] of [
    ["css({ color: STYLE })", "css()"],
    ['css({ "@media print": { "&:hover": { color: STYLE } } })', 'css() at "@media print &:hover"'],
    ['css({ color: ["red", STYLE] })', "css()"],
    ["recipe({ base: { color: STYLE } })", "recipe() base"],
    ["recipe({ variants: { size: { sm: { color: STYLE } } } })", 'recipe() variant "size.sm"'],
    [
      'slotRecipe({ slots: ["root"], base: { root: { color: STYLE } } })',
      'slotRecipe() base slot "root"',
    ],
    ["keyframes({ to: { color: STYLE } })", 'keyframes() frame "to"'],
  ]) {
    itFails(
      style.replace("STYLE", '"rgb(0 0 0"'),
      `dx-styles ${call} sets "color" to "rgb(0 0 0", ${incomplete}`,
    );
  }
});

describe("a key that takes the CSS after it along", () => {
  for (const key of [
    "&:is(.a",
    "& [data-x",
    '& [data-x="a]',
    "& .a /* x",
    "& .a {",
    "& .a\\",
    ".a}",
    "& .a)",
    "& .a // x",
    ":global(.a",
    "& :global(:not(.a)",
    "& :global(.a /* ( */ ) .b)",
    "@media (min-width: 1px",
    "@media print }",
    "@media { a: b; c: d }",
    "@media (min-width: 1px) // x",
    "&:hover //* x */",
    "&:is(.a // x)",
    "--x{",
  ]) {
    itFails(
      `css({ ${text(key)}: ${key.startsWith("--") ? '"a"' : '{ color: "red" }'} })`,
      `dx-styles css() has the key ${text(key)}, ${incomplete}`,
    );
  }

  itFails(
    'css({ "@media print": { "&:is(.a": { color: "red" } } })',
    `dx-styles css() at "@media print" has the key "&:is(.a", ${incomplete}`,
  );
  itFails(
    'keyframes({ "to }": { color: "red" } })',
    `dx-styles keyframes() has the key "to }", ${incomplete}`,
  );
  itFails(
    'keyframes({ to: { "color(": "red" } })',
    `dx-styles keyframes() frame "to" has the key "color(", ${incomplete}`,
  );
});

describe("an error of a build", () => {
  const style = '{ width: "calc(1px" }';

  for (const output of ["semantic", "atomic"] as const) {
    for (const [call, place] of [
      [`css({ color: "red" }, ${style})`, 'css() "card"'],
      [`recipe({ base: ${style} })`, 'recipe() "card" base'],
      [
        `recipe({ variants: { size: { small: ${style} } } })`,
        'recipe() "card" variant "size.small"',
      ],
      [
        `recipe({ variants: { size: { small: {} } }, compoundVariants: [{ size: "small", css: ${style} }] })`,
        'recipe() "card" compound variant #0',
      ],
      [
        `slotRecipe({ slots: ["root"], base: { root: ${style} } })`,
        'slotRecipe() "card" base slot "root"',
      ],
      [
        `slotRecipe({ slots: ["root"], variants: { size: { small: { root: ${style} } } } })`,
        'slotRecipe() "card" variant "size.small" slot "root"',
      ],
      [
        `slotRecipe({ slots: ["root"], variants: { size: { small: {} } }, compoundVariants: [{ size: "small", css: { root: ${style} } }] })`,
        'slotRecipe() "card" compound variant #0 slot "root"',
      ],
    ]) {
      it(`names the style in ${output} output: ${place}`, async () => {
        const build = () =>
          buildModule(
            `import { css, recipe, slotRecipe } from "dx-styles";\nexport const card = ${call};`,
            "hybrid",
            {},
            { dxStyles: { output } },
          );

        expect(await errorOf(build)).toContain(
          `dx-styles ${place} sets "width" to "calc(1px", ${incomplete}`,
        );
      });
    }
  }
});

describe("a style of another module that only a composition reads", () => {
  // The build removes the import, so no build of the other module reports the style.
  for (const strategy of ["hybrid", "static"] as const) {
    it(`fails in the module that composes it, with ${strategy} evaluation`, async () => {
      const build = (call: string) =>
        errorOf(() =>
          buildModule(
            `import { css, recipe } from "dx-styles";\nimport { base } from "./base";\nexport const value = ${call};`,
            strategy,
            {
              "../base.ts":
                'import { css } from "dx-styles";\nexport const base = css({ width: "calc(1px" });',
            },
          ),
        );

      expect(await build('css(base, { color: "red" })')).toContain(
        `dx-styles css() "value" composes a css() style that sets "width" to "calc(1px", ${incomplete}`,
      );
      expect(await build("recipe({ base })")).toContain(
        `dx-styles recipe() "value" base composes a css() style that sets "width" to "calc(1px", ${incomplete}`,
      );
    });
  }
});

describe("what an interpolation leaves of an object or of undefined", () => {
  for (const key of ["[object Object] &", ".[object Object] &"]) {
    itFails(
      `css({ ${text(key)}: { color: "red" } })`,
      `dx-styles css() has the key ${text(key)}, ${lost}`,
    );
  }
  for (const value of ["1px solid [object Object]", "url([object Object])"]) {
    itFails(
      `css({ "&:hover": { border: ${text(value)} } })`,
      `dx-styles css() at "&:hover" sets "border" to ${text(value)}, ${lost}`,
    );
  }
  itFails(
    'keyframes({ to: { color: "[object Object]" } })',
    `dx-styles keyframes() frame "to" sets "color" to "[object Object]", ${lost}`,
  );

  for (const key of [
    "undefined",
    "undefined &",
    "& .a undefined, & .b",
    "& .b,undefined",
    "&>undefined.a",
    "&+undefined:hover",
    "&~undefined[title]",
    "& undefined/* x */",
    "&:not(.a) undefined",
  ]) {
    itFails(
      `css({ ${text(key)}: { color: "red" } })`,
      `dx-styles css() has the key ${text(key)}, ${lost}`,
    );
  }
});

describe("a complete style", () => {
  /** Builds a style that holds the key or the value, and one after it; runs it without the plugin too. */
  async function buildStyle(style: string, preprocessor: "none" | "stylis"): Promise<string> {
    for (const [entryName, entry] of runtimeEntries) {
      expect(runExpression(`css(${style})`, entry), entryName).toMatch(/^dxs_\w+$/u);
    }

    const { cssText } = await buildExpression(`[css(${style}), css({ zIndex: 1 })]`, {
      preprocessor,
    });
    return cssText
      .replace(/\.[\w-]+ ?\{z-index:1;\}\s*$/u, "{next}")
      .replaceAll(/\.value_\w+(?: (?=\{))?/gu, ".v");
  }

  // Each of these holds a character that is refused elsewhere, or that a theme refuses.
  const values = [
    "calc((1px + 2px) * 3 / 4)",
    "[full-start] 1fr [full-end]",
    '"(["',
    "'{};'",
    '"\\"("',
    "\"it's (\" '\"'",
    '"a // b" / "/*"',
    '"\\201C"',
    '"a\\\nb"',
    '"a\\\r\nb"',
    '"\\31\nb"',
    '"\\31\r\nb"',
    "url(a.png)",
    "url(/a/*.png), url(a{b[c.png)",
    "Url(/a/*.png), uRl(a{b[c.png)",
    "url(https://acme.example/a.png), url( //acme.example/b.png )",
    "Url(https://acme.example/a.png)",
    'url("https://acme.example/a(b.png")',
    "url( 'https://acme.example/a(b.png' )",
    "url(data:image/gif;base64,R0lGODlhAQABAAAAACw//w==)",
    "url(data:image/svg+xml,%3Csvg%3E{a;b}%3C/svg%3E)",
    "url(a\\)b.png)",
    "none, url(a\\(b\\'c.png)",
    // Functions of an author, whose names only end like that of `url()`.
    '--acme-url(var(--y), "(")',
    "#url(var(--y)) @url(var(--y)) \u00e9url(var(--y))",
    "\\31url(var(--y)) (\\31url(var(--y)))",
    "red !important",
    "red ! important",
    "var(--y) !important",
    "red;",
    "rgb(0 0 0);",
    "rgb(0 0 0); top: 1px",
    "rgb(0 0 0) !ie",
    "(a;b)",
    "a@b",
    "@media",
    "a / b",
    "a * / b",
    "\\9ED1",
    "\\5FAE\\8F6F, Arial",
    "\\{\\/\\/\\(",
    "undefined",
    "1px solid undefined",
    "var(--undefined)",
    "{a:b}",
    '{"a":{"b":[1]}}',
    "{}",
    "a {b}",
    "{(a;b)}",
    // stylis writes what stands in brackets as it is.
    "[a // b] [c / * d]",
    "(a / * b)",
    "({a:b;c:d}) [{a;b}]",
    "[(a // b)]",
    "[a // b]\n1px",
    // So does it in the brackets of a name that ends in "l".
    "local(//acme.example/a.woff2)",
    "image-set(Url(//acme.example/a.png) 1x)",
    "",
  ];

  it("keeps its values as they are", async () => {
    for (const value of values) {
      const css = await buildStyle(`{ "--x": ${text(value)}, top: 0 }`, "none");
      expect(css, value).toBe(`.v{${value === "" ? "" : `--x:${value};`}top:0;}\n\n{next}`);
    }
  });

  it("keeps the CSS after a value under stylis", async () => {
    for (const value of [
      ...values,
      "red /* x */",
      "/* it's */ red",
      "calc(1px /* ) */ + 2px)",
      "red /* https://acme.example */",
      "opacity 1s, // it's a fade (slow\r\n color 1s",
    ]) {
      const css = await buildStyle(`{ "--x": ${text(value)}, top: 0 }`, "stylis");
      expect(css, value).toMatch(/^\.v\{[^]*top:0;\}\n\{next\}$/u);
    }
  });

  const rule = "{color:red;}";

  it("keeps its keys as they are", async () => {
    for (const key of [
      "& .a, & .b",
      "&:not(:hover):is(.a,.b)",
      '& [data-x="{"]',
      '& [data-x="("] .a',
      '& [href^="https://"]',
      '& [data-x="undefined"]',
      "& [data-x=undefined]",
      "& [data-x= undefined]",
      "&:not(undefined)",
      "&::part(a undefined)",
      "& .undefined",
      "& .a\\ undefined",
      "& undefined-a",
      "& undefined\\31-a",
      "& undefined\u00e9-a",
      "& .\\[a\\]",
      "& .a\\{",
      "& .w-1\\/2",
      "& .a\\@b",
      "& .\\31 23",
    ]) {
      expect(await buildStyle(`{ ${text(key)}: { color: "red" } }`, "stylis"), key).toBe(
        `${key.replaceAll("&", ".v").replaceAll(", ", ",")}${rule}\n{next}`,
      );
    }

    for (const key of [
      "@media (min-width: 1px)",
      "@media undefined",
      "@container undefined (min-width: 1px)",
      "@container style(--x: {a})",
      "@supports (--css: variables)",
      "@supports (--x: {a:b;c:d})",
      "@supports (--x: a // b)",
      "@supports (background: url(//acme.example/a.png))",
      '@supports (content: "a{b}")',
    ]) {
      expect(await buildStyle(`{ ${text(key)}: { color: "red" } }`, "stylis"), key).toBe(
        `${key}{.v${rule}}\n{next}`,
      );
    }
  });

  it("may hold comments in its keys", async () => {
    for (const key of [
      "& .a /* x */",
      "& /* it's */ .a",
      "& /* undefined */ .a",
      "& .a, // it's the first (of two\n & .b",
      "@media screen /* x */",
    ]) {
      expect(await buildStyle(`{ ${text(key)}: { color: "red" } }`, "stylis"), key).toContain(rule);
    }
  });

  it("may give no value to a key that is not complete", async () => {
    for (const value of ["undefined", "false", "null"]) {
      expect(
        await buildStyle(`{ "& .a}": ${value}, ".undefined &": ${value}, top: 0 }`, "stylis"),
      ).toBe(".v{top:0;}\n{next}");
    }
  });
});
