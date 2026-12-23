import { describe, expect, it } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "postcss";

import { createDxStylesExplainManifest, formatDxStylesExplainReport } from "../tooling/explain";
import { layerOfDeclaration } from "./cascade-css";
import { buildExpression, itFails, runExpression, runtimeEntries } from "./in-every-entry";
import { errorOf, projectRoot, type StyleTransformOptions, transformStyles } from "./wyw-transform";

/**
 * `createGlobalTheme()`: a rule of values on a selector of the library's own. What
 * it shares with `createTheme()`, the values and `extra`, has its tests in
 * `themes.test.ts`.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

const sublayers = ["tokens", "themes", "contrast", "components"];
const cascade = { layer: "acme", sublayers };
const statement = "@layer acme.tokens, acme.themes, acme.contrast, acme.components;";
/** The statement as stylis writes it before each layer block. */
const carrier = "@layer acme.tokens,acme.themes,acme.contrast,acme.components;";

const globalTheme = (selector: string, options?: string) =>
  `createGlobalTheme(${JSON.stringify(selector)}, contract, { bg: "white" }${options === undefined ? "" : `, ${options}`})`;

let fileIndex = 0;

/** Builds a module whose body follows the imports and the contracts `tokens` and `kit`. */
function buildModule(body: string, options: StyleTransformOptions = {}) {
  fileIndex += 1;

  return transformStyles(
    [
      'import { assignVars, createGlobalTheme, createTheme, createTokenContract, css } from "dx-styles";',
      'const tokens = createTokenContract({ bg: null, gap: null }, { prefix: "acme" });',
      'const kit = { space: { 2: { bg: "var(--kit-bg)" } }, "a-b": { bg: "var(--kit-ab)" } };',
      body,
    ].join("\n"),
    join(projectRoot, ".tmp", "global-themes", `case-${fileIndex}.ts`),
    options,
  );
}

describe("a global theme", () => {
  it("writes the values on its selector in the sublayer tokens, and becomes its contract", async () => {
    const { code, cssText } = await buildModule(
      'export const defaults = createGlobalTheme(":root", tokens, { bg: "white", gap: 0 });',
      { dxStyles: { cascade } },
    );

    expect(cssText).toBe(
      `${statement}\n${carrier}@layer acme.tokens{:root{--acme-bg:white;--acme-gap:0;}}\n`,
    );
    expect(code).toContain("export const defaults = tokens;");
    expect(code).not.toMatch(/createGlobalTheme|white/u);
  });

  it("may stand alone as a statement", async () => {
    const { code, cssText } = await buildModule(
      'createGlobalTheme(":root", tokens, { bg: "white" });\nexport const x = 1;',
    );

    expect(cssText).toBe(":root{--acme-bg:white;}\n");
    expect(code).not.toMatch(/createGlobalTheme|white/u);
  });

  it("declares only the leaves it is given", async () => {
    const { cssText } = await buildModule(
      'createGlobalTheme(".a, .b", tokens, { gap: "1px" });\nexport const x = 1;',
    );
    expect(cssText).toBe(".a,.b{--acme-gap:1px;}\n");
  });

  it("takes extra declarations and conditions, as createTheme() does", async () => {
    const { cssText } = await buildModule(
      `export const contrast = createGlobalTheme(":root", tokens, {}, {
        sublayer: "contrast",
        extra: { "@media (prefers-contrast: more)": assignVars(tokens, { bg: "black" }) },
      });`,
      { dxStyles: { cascade } },
    );

    expect(cssText).toBe(
      `${statement}\n${carrier}@layer acme.contrast{@media (prefers-contrast: more){:root{--acme-bg:black;}}}\n`,
    );
  });

  it("is written in the output of every option", async () => {
    const source = `export const value = createGlobalTheme(":root", tokens, { bg: "white" });`;

    expect((await buildModule(source, { dxStyles: { layer: "acme-kit" } })).cssText).toBe(
      "@layer acme-kit{:root{--acme-bg:white;}}\n",
    );
    expect((await buildModule(source, { dxStyles: { output: "atomic" } })).cssText).toBe(
      ":root{--acme-bg:white;}\n",
    );
  });

  it("returns the contract itself without the plugin", () => {
    for (const [, entry] of runtimeEntries) {
      const returned = runExpression(
        'createGlobalTheme(":root", contract.space, { 2: "1px" }, { sublayer: "contrast" }) === contract.space',
        entry,
      );
      expect(returned).toBe(true);
    }
  });
});

describe("the contract of a global theme", () => {
  it("is a name or a chain of members, which the build writes in place of the call", async () => {
    for (const chain of ["kit.space[2]", 'kit["a-b"]', "kit\n  .space[ 2 ]"]) {
      const { code, cssText } = await buildModule(
        `export const part = createGlobalTheme(":root", ${chain}, { bg: "white" });`,
      );

      expect(cssText).toMatch(/^:root\{--kit-(?:bg|ab):white;\}\n$/u);
      expect(code).toContain(`export const part = ${chain};`);
    }
  });

  it("fails as another expression, before the call in it can take another argument", async () => {
    for (const expression of [
      "tokens ?? kit",
      "tokens as typeof tokens",
      "tokens!",
      "{ ...tokens }",
      'createTokenContract({ bg: null }, { prefix: "acme" })',
      "kit.space[Number(2)]",
    ]) {
      expect(
        await errorOf(() =>
          buildModule(
            `export const part = createGlobalTheme(":root", ${expression}, { bg: "white" });`,
          ),
        ),
      ).toContain(
        `dx-styles createGlobalTheme() got the contract \`${expression}\`. The build replaces the call by its contract, so bind it to a constant first, and write the name of the constant.`,
      );
    }
  });
});

describe("a module that reads a global theme of another module", () => {
  it("gets the contract, also where WyW evaluates nothing", async () => {
    const dir = join(projectRoot, ".tmp", "global-themes");
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, "defaults.ts"),
      [
        'import { createGlobalTheme, createTokenContract } from "dx-styles";',
        'const contract = createTokenContract({ bg: null }, { prefix: "acme" });',
        'export const tokens = createGlobalTheme(":root", contract, { bg: "white" });',
      ].join("\n"),
    );

    for (const strategy of ["hybrid", "static"]) {
      const { cssText } = await buildModule(
        'import { tokens as defaults } from "./defaults.ts";\nexport const card = css({ color: defaults.bg });',
        { classNameSlug: "[title]", pluginOptions: { eval: { strategy } } },
      );
      expect(cssText, strategy).toBe(".card{color:var(--acme-bg);}\n");
    }
  });
});

describe("two global themes on one selector", () => {
  const source = [
    'export const a = createGlobalTheme(":root .kit", tokens, { bg: "white" });',
    'export const b = createGlobalTheme(":root .kit", a, { gap: "1px" });',
  ].join("\n");

  it("both apply", async () => {
    expect((await buildModule(source)).cssText).toBe(
      ":root .kit{--acme-bg:white;}\n:root .kit{--acme-gap:1px;}\n",
    );

    const { cssText } = await buildModule(source, {
      dxStyles: { cascade: { ...cascade, preprocessor: "none" } },
      preprocessor: "none",
    });
    expect(layerOfDeclaration(cssText, "--acme-bg", "white")).toBe("acme.tokens");
    expect(layerOfDeclaration(cssText, "--acme-gap", "1px")).toBe("acme.tokens");
  });

  it("each show their own CSS in an explain report", async () => {
    const { metadata } = await buildModule(source, { pluginOptions: { outputMetadata: true } });
    const manifest = createDxStylesExplainManifest(metadata!, {
      cssFile: "tokens.css",
      source: "tokens.ts",
    });

    const entry = (symbol: string, variable: string, css: string) =>
      [
        ":root .kit",
        `  symbol: ${symbol}`,
        "  source: tokens.ts",
        "  kind: theme",
        "  node: global",
        `  variables: ${variable}`,
        "  selector: :root .kit",
        "  css file: tokens.css",
        `  css: ${css}`,
        "  compose: none",
      ].join("\n");
    const report = formatDxStylesExplainReport(manifest, [":root .kit"]);

    expect(report.replace(/tokens\.ts:\d+:\d+/gu, "tokens.ts")).toBe(
      [
        entry("a", "--acme-bg", "--acme-bg:white;"),
        entry("b", "--acme-gap", "--acme-gap:1px;"),
      ].join("\n"),
    );
  });
});

describe("the values of a global theme", () => {
  // Each would lose a part of itself, the next value or the rules after it, with no message. The check
  // is that of `extra`, which `themes.test.ts` covers.
  for (const value of [
    "calc(1px",
    "1px)",
    "a;b",
    "1px }",
    "{",
    "'a",
    "/* a",
    "4px // small",
    "https://acme.example",
    "\\e900",
  ]) {
    itFails(
      `createGlobalTheme(":root", contract, { bg: "white", space: { 2: ${JSON.stringify(value)} } })`,
      `dx-styles createGlobalTheme() sets leaf "space.2" to ${JSON.stringify(value)}, which is not one complete value in every build. Close every bracket and string.`,
    );
  }

  it("are written as they are, with the CSS after them", async () => {
    const plain = (text: string) => text.replace(/\s/gu, "");

    for (const preprocessor of ["stylis", "none"] as const) {
      for (const value of [
        "0 1px 2px rgb(0 0 0 / 0.3), inset 0 0 0 1px var(--acme-line, #000)",
        "linear-gradient(to right, light-dark(#fff, #000) 0%, transparent)",
        '"Acme Sans", system-ui, sans-serif',
        "calc((1px + 2px) * 3 / 4)",
        "url(https://acme.example/a.svg)",
        "red !important",
        "\\e900 ",
      ]) {
        const { cssText } = await buildModule(
          [
            `createGlobalTheme(":root", tokens, { bg: ${JSON.stringify(value)}, gap: "1px" });`,
            'export const next = css({ color: "red" });',
          ].join("\n"),
          { dxStyles: { cascade: { ...cascade, preprocessor } }, preprocessor },
        );

        expect(plain(cssText)).toContain(plain(`{--acme-bg:${value};--acme-gap:1px;}`));
        expect(layerOfDeclaration(cssText, "color", "red")).toBe("acme.components");
      }
    }
  });

  it("are checked in this call alone, since createTheme() builds what it did in 1.x", async () => {
    const expression = 'createTheme(contract, { bg: "https://acme.example", space: { 2: "0" } })';

    expect((await buildExpression(expression)).cssText).toContain("--acme-bg:https:");
    for (const [, entry] of runtimeEntries) {
      expect(runExpression(expression, entry)).toMatch(/^dxt_/u);
    }
  });
});

describe("the options of a global theme", () => {
  for (const option of ['name: "acme-dark"', "partial: true"]) {
    itFails(
      globalTheme(":root", `{ ${option} }`),
      `dx-styles createGlobalTheme() has an unknown option "${option.split(":")[0]}". Known options: sublayer, extra. Remove or correct the key.`,
    );
  }
  itFails(
    globalTheme(":root", '"dark"'),
    'dx-styles createGlobalTheme() options are "dark". Write an object, such as { extra: { colorScheme: "dark" } }.',
  );
  itFails(
    'createGlobalTheme(":root", contract, {}, { extra: { color: null } })',
    "dx-styles createGlobalTheme() declares nothing. Give it a value or an extra, or remove the call.",
  );
  itFails(
    globalTheme(":root", '{ extra: { ".a": {} } }'),
    'dx-styles createGlobalTheme() extra has ".a". It takes custom properties,',
  );
  itFails(
    'createGlobalTheme(":root", contract, { bg: 8 })',
    'dx-styles createGlobalTheme() sets leaf "bg" to the number 8, which 1.x wrote as 8px.',
  );
  itFails('createGlobalTheme(":root")', "dx-styles theme contract must be an object.");

  it("take a sublayer that is declared before components", async () => {
    const build = (sublayer: string, dxStyles: Readonly<Record<string, unknown>>) =>
      buildExpression(globalTheme(":root", `{ sublayer: "${sublayer}" }`), { dxStyles });

    for (const sublayer of ["tokens", "themes", "contrast"]) {
      const { cssText } = await build(sublayer, { cascade });
      expect(layerOfDeclaration(cssText, "--acme-bg", "white")).toBe(`acme.${sublayer}`);
    }

    const range =
      'dx-styles: createGlobalTheme() names the sublayer "components", outside its range: a sublayer declared before "components"';
    expect(await errorOf(() => build("components", { cascade }))).toContain(
      `${range} (here: tokens, themes, contrast).`,
    );
    for (const [, entry] of runtimeEntries) {
      expect(() =>
        runExpression(globalTheme(":root", '{ sublayer: "components" }'), entry),
      ).toThrow(`${range}.`);
    }

    for (const dxStyles of [{}, { layer: "acme" }]) {
      expect(await errorOf(() => build("themes", dxStyles))).toContain(
        "dx-styles: createGlobalTheme() has the option sublayer, which needs the plugin option cascade. Set cascade, or remove sublayer.",
      );
    }
  });
});

describe("the selector of a global theme", () => {
  const good = [
    ":root",
    ":where(:root)",
    '[data-theme="dark"]',
    "html:not(.a, .b) > body",
    ':host(.acme-dark), :host([data-x="a,b"])',
    ".a *",
    "::backdrop",
    ":nth-child(2n + 1 of .a)",
    "svg|a:dir(rtl)",
    // Characters that would end a selector mean nothing in a string or an escape.
    ":root[data-x='{;&@}']",
    '[data-x="//"]',
    "[data-x='it\\'s']",
    ".w-\\[10px\\]",
    ".a\\&b",
    ".a\\;b",
    ".a\\,b, .\\e900 ",
    ".\\31 0, .acme--dark",
    // Not a selector, but the browser drops this rule alone.
    ":is(, .a)",
    "> .a",
  ];

  it("is written as it is, with the CSS after it", async () => {
    for (const preprocessor of ["stylis", "none"] as const) {
      for (const selector of good) {
        const { cssText } = await buildModule(
          `createGlobalTheme(${JSON.stringify(selector)}, tokens, { bg: "white" });\nexport const next = css({ color: "red" });`,
          {
            classNameSlug: "[title]",
            dxStyles: { cascade: { ...cascade, preprocessor } },
            preprocessor,
          },
        );
        const rules: string[] = [];
        parse(cssText).walkRules((rule) => {
          rules.push(rule.selector.replace(/\/\*[^]*?\*\//gu, ""));
        });
        const plain = (text: string) => text.replace(/\/\*[^]*?\*\/|\s/gu, "");

        expect(layerOfDeclaration(cssText, "--acme-bg", "white")).toBe("acme.tokens");
        expect(layerOfDeclaration(cssText, "color", "red")).toBe("acme.components");
        expect(rules.map(plain)).toContain(plain(selector));
        expect(rules.map(plain)).toContain(".next");
      }
    }
  });

  const advice =
    'Write a string such as ":root, .acme-light", close every bracket and string, and leave no item of the list empty. Write no ":global(". Outside strings, end an escape such as \\e900 with a space, start with no "--", and write no comment, "@", "{", "}", ";", "!", "&" or "/".';
  const bad: readonly (number | string | null)[] = [
    5,
    null,
    "",
    "  ",
    ":root,",
    ", .a",
    ".a, , .c",
    "@media print",
    " @layer x",
    ":root @x",
    ":root{",
    ":root}",
    ":root{}",
    ".a{color:red}.b",
    ":root;",
    ":is(.a;.b)",
    ".a!b",
    "& .a",
    ".a &",
    ":global(.a)",
    ":root :global(.a)",
    // WyW reads this one in a string and behind an escape as well.
    '[data-x=":global(.a)"]',
    ".a\\:global(.b)",
    ":is(:root",
    ":root)",
    ":is(:root]",
    '[data-x="a]',
    ":root\\",
    ".a\\ ",
    // stylis reads a quote in the comment as the start of a string, `\2c)` as one escape, and `--`
    // as the start of a custom property.
    ":is(.a, [data-x /* don't */])",
    ":is(.a\\2c)",
    "--acme-dark",
    // stylis reads the rest of the line, or of the stylesheet, as a comment.
    ".a // .b",
    ".a / * .b",
  ];

  for (const selector of bad) {
    itFails(
      `createGlobalTheme(${JSON.stringify(selector)}, contract, { bg: "white" })`,
      `dx-styles createGlobalTheme() got the selector ${JSON.stringify(selector)}, which is not one complete list of selectors. ${advice}`,
    );
  }

  it("fails where it holds the class of css() or createTheme(), which a build has as an object", async () => {
    const message =
      'dx-styles createGlobalTheme() got the selector ".[object Object]", which holds an object. Write the class name itself, such as ".acme-dark": the name of a theme is its option "name".';

    expect(
      await errorOf(() =>
        buildModule(
          [
            'const dark = createTheme(tokens, { bg: "black" }, { name: "acme-dark", partial: true });',
            "export const more = createGlobalTheme(`.${dark}`, tokens, { gap: 0 });",
          ].join("\n"),
        ),
      ),
    ).toContain(message);
    for (const [, entry] of runtimeEntries) {
      expect(() =>
        runExpression('createGlobalTheme(`.${{}}`, contract, { bg: "white" })', entry),
      ).toThrow(message);
    }
  });
});
