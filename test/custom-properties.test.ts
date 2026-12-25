import { describe, expect, it } from "bun:test";
import { join } from "node:path";

import {
  buildExpression as build,
  itFails,
  runExpression as run,
  runtimeEntries,
} from "./in-every-entry";
import {
  createStylisPreprocessorOn,
  type StylisCopy,
  stylisVersion,
} from "./stylis-4.3-preprocessor";
import { errorOf, projectRoot, transformStyles } from "./wyw-transform";

/**
 * What a style, a theme and keyframes may write to a custom property: numbers
 * with a unit, `emptyValue`, and any name but the reserved one. Each expression
 * runs in a build of each output, and without the plugin in `dx-styles` and
 * `dx-styles/test-support`, and gives one message everywhere.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

const contract = '{ size: "var(--acme-size)", color: { bg: "var(--acme-color-bg)" } }';
const advice = (value: number) =>
  `to the number ${value}, which 1.x wrote as ${value}px. Write "${value}px" for a length, or "${value}" where the property is read as a number (a font weight, a line height, a z-index, a factor in calc()).`;

describe("a number on a custom property", () => {
  itFails('css({ "--gap": 8 })', `dx-styles css() sets "--gap" ${advice(8)}`);
  itFails('css({ "--gap": ["8px", 8] })', `dx-styles css() sets "--gap" ${advice(8)}`);
  itFails(
    'css({ "@media print": { "&:hover": { "--gap": -1.5 } } })',
    `dx-styles css() at "@media print &:hover" sets "--gap" ${advice(-1.5)}`,
  );
  itFails(
    'css({ color: "red" }, setVar("var(--gap)", 8))',
    `dx-styles css() sets "--gap" ${advice(8)}`,
  );
  itFails(
    `css(assignVars(${contract}, { size: 8 }))`,
    `dx-styles css() sets "--acme-size" ${advice(8)}`,
  );
  itFails('recipe({ base: { "--gap": 8 } })', `dx-styles recipe() base sets "--gap" ${advice(8)}`);
  itFails(
    'recipe({ variants: { size: { sm: { "--gap": 8 } } } })',
    `dx-styles recipe() variant "size.sm" sets "--gap" ${advice(8)}`,
  );
  itFails(
    'recipe({ variants: { size: { sm: {} } }, compoundVariants: [{ size: "sm", css: { "--gap": 8 } }] })',
    `dx-styles recipe() compound variant #0 sets "--gap" ${advice(8)}`,
  );
  itFails(
    'slotRecipe({ slots: ["root"], base: { root: { "--gap": 8 } } })',
    `dx-styles slotRecipe() base slot "root" sets "--gap" ${advice(8)}`,
  );
  itFails(
    'slotRecipe({ slots: ["root"], variants: { size: { sm: { root: { "--gap": 8 } } } } })',
    `dx-styles slotRecipe() variant "size.sm" slot "root" sets "--gap" ${advice(8)}`,
  );
  itFails(
    'slotRecipe({ slots: ["root"], variants: { size: { sm: {} } }, compoundVariants: [{ size: "sm", css: { root: { "--gap": 8 } } }] })',
    `dx-styles slotRecipe() compound variant #0 slot "root" sets "--gap" ${advice(8)}`,
  );
  itFails(
    'keyframes({ to: { "--acme-progress": 100 } })',
    `dx-styles keyframes() frame "to" sets "--acme-progress" ${advice(100)}`,
  );
  itFails(
    `createTheme(${contract}, { size: "8px", color: { bg: 8 } })`,
    `dx-styles createTheme() sets leaf "color.bg" ${advice(8)}`,
  );

  it("passes as 0 and as a string", async () => {
    const { cssText } = await build('css({ "--gap": 0, "--rows": "8", "--size": "8px" })');
    expect(cssText).toContain("{--gap:0;--rows:8;--size:8px;}");

    const theme = await build(`createTheme(${contract}, { size: 0, color: { bg: "8" } })`);
    expect(theme.cssText).toContain("{--acme-size:0;--acme-color-bg:8;}");

    const frames = await build('keyframes({ to: { "--acme-progress": 0, width: 8 } })');
    expect(frames.cssText).toContain("{--acme-progress:0;width:8px;}");
  });

  it("stays a number at run time in assignVars and setVar", () => {
    for (const [entryName, entry] of runtimeEntries) {
      expect(run(`assignVars(${contract}, { size: 8 })`, entry), entryName).toEqual({
        "--acme-size": 8,
      });
      expect(run('setVar("var(--gap)", 8)', entry), entryName).toEqual({ "--gap": 8 });
    }
  });
});

describe("a number that is a fallback", () => {
  const number = 'the number 4. Write "4px" for a length, or "4" where';

  itFails(
    'createTokenContract({ color: { bg: { $default: 4 } } }, { prefix: "acme" })',
    `dx-styles createTokenContract() $default of leaf "color.bg" is ${number}`,
  );
  itFails(
    'css({ gap: fallbackVar("var(--gap)", 4) })',
    `dx-styles fallbackVar() argument 2 is ${number}`,
  );
});

describe("emptyValue", () => {
  it("is a reference to the reserved property with an empty fallback", () => {
    for (const [entryName, entry] of runtimeEntries) {
      expect(entry.emptyValue as string, entryName).toBe("var(--dx-styles-empty,)");
    }
  });

  it("reaches the CSS from every call that writes a custom property", async () => {
    const declaration = (name: string) => `${name}:var(--dx-styles-empty,);`;

    expect((await build('css({ "--on": emptyValue })')).cssText).toContain(declaration("--on"));
    expect((await build('css(setVar("var(--on)", emptyValue))')).cssText).toContain(
      declaration("--on"),
    );
    expect(
      (await build(`createTheme(${contract}, { size: emptyValue, color: { bg: "red" } })`)).cssText,
    ).toContain(declaration("--acme-size"));
    expect((await build('keyframes({ to: { "--on": emptyValue } })')).cssText).toContain(
      declaration("--on"),
    );
  });

  it("is a default and the end of a chain of fallbacks", async () => {
    const { code } = await build(
      'createTokenContract({ on: { $default: emptyValue } }, { prefix: "acme" })',
    );
    expect(code).toContain('"var(--acme-on, var(--dx-styles-empty,))"');

    const { cssText } = await build('css({ boxShadow: fallbackVar("var(--on)", emptyValue) })');
    expect(cssText).toContain("box-shadow:var(--on, var(--dx-styles-empty,));");
  });

  // stylis 4.3.0 to 4.3.2 drop a declaration whose value is only a comment, and 4.3.6 one whose
  // value is only a space.
  it("is written by every stylis version in WyW's range, and without stylis", async () => {
    const filename = join(projectRoot, ".tmp", "custom-properties", "stylis.styles.ts");
    const source = `import { createTokenContract, css, emptyValue } from "dx-styles";
const vars = createTokenContract({ ring: { $default: emptyValue } }, { prefix: "acme" });
export const on = css({ "--acme-on": emptyValue, boxShadow: \`\${vars.ring} 0 1px red\` });`;
    const others: readonly StylisCopy[] = ["stylis-4.3.0", "stylis-4.3.2", "stylis-4.3"];

    expect(await Promise.all(["stylis" as const, ...others].map(stylisVersion))).toEqual([
      "4.4.0",
      "4.3.0",
      "4.3.2",
      "4.3.6",
    ]);

    const preprocessors = [
      undefined,
      "none" as const,
      ...(await Promise.all(others.map((copy) => createStylisPreprocessorOn(copy, filename)))),
    ];
    for (const preprocessor of preprocessors) {
      const { cssText } = await transformStyles(source, filename, {
        ...(preprocessor === undefined ? {} : { preprocessor }),
      });
      expect(cssText.replaceAll(/\s*([:;{}])\s*/gu, "$1")).toContain(
        "{--acme-on:var(--dx-styles-empty,);",
      );
      expect(cssText).toContain("var(--acme-ring, var(--dx-styles-empty,)) 0 1px red");
    }
  });

  it('leaves "" without a declaration, as in 1.x', async () => {
    const { cssText } = await build('css({ "--on": "", color: "red" })');
    expect(cssText).toContain("{color:red;}");
  });

  itFails(
    "css({ color: emptyValue })",
    'dx-styles css() sets "color" to emptyValue, which only a custom property can hold.',
  );
  itFails(
    'recipe({ base: { "&:hover": { color: ["red", emptyValue] } } })',
    'dx-styles recipe() base at "&:hover" sets "color" to emptyValue',
  );
  itFails(
    "keyframes({ to: { color: emptyValue } })",
    'dx-styles keyframes() frame "to" sets "color" to emptyValue',
  );
});

describe("a reference in the place of a key", () => {
  const text = (key: string) => JSON.stringify(key);
  const message = (call: string, key = "var(--acme-bg)") =>
    `dx-styles ${call} has the key ${text(key)}, which is a reference to a custom property, not its name. Give the property a value with setVar(), as in { ...setVar(gap, "8px") }.`;
  const declaration = '{ [contract.bg]: "red" }';

  for (const [expression, call] of [
    [`css(${declaration})`, "css()"],
    [
      `css({ "@media print": { "&:hover": ${declaration} } })`,
      'css() at "@media print &:hover"',
    ],
    [`css({ ":global()": { ".k": ${declaration} } })`, 'css() at ":global() .k"'],
    ['css({ [contract.bg]: { color: "red" } })', "css()"],
    [`recipe({ base: ${declaration} })`, "recipe() base"],
    [
      `recipe({ variants: { size: { sm: ${declaration} } } })`,
      'recipe() variant "size.sm"',
    ],
    [
      `recipe({ variants: { size: { sm: {} } }, compoundVariants: [{ size: "sm", css: ${declaration} }] })`,
      "recipe() compound variant #0",
    ],
    [
      `slotRecipe({ slots: ["root"], base: { root: ${declaration} } })`,
      'slotRecipe() base slot "root"',
    ],
    [
      `slotRecipe({ slots: ["root"], variants: { size: { sm: { root: ${declaration} } } } })`,
      'slotRecipe() variant "size.sm" slot "root"',
    ],
    [
      `slotRecipe({ slots: ["root"], variants: { size: { sm: {} } }, compoundVariants: [{ size: "sm", css: { root: ${declaration} } }] })`,
      'slotRecipe() compound variant #0 slot "root"',
    ],
    [`keyframes({ to: ${declaration} })`, 'keyframes() frame "to"'],
    [
      `createTheme(contract, { bg: "red", space: { 2: "4px" } }, { extra: ${declaration} })`,
      "createTheme() extra",
    ],
    [
      `createGlobalTheme(":root", contract, {}, { extra: { "@media print": ${declaration} } })`,
      'createGlobalTheme() extra at "@media print"',
    ],
  ]) {
    itFails(expression, message(call));
  }

  itFails(
    'css({ "var(--acme-gap, 4px)": "8px" })',
    message("css()", "var(--acme-gap, 4px)"),
  );

  it("is what createVar() gives in a module", async () => {
    const source = `import { createVar, css, setVar } from "dx-styles";
const gap = createVar();
export const root = css(STYLE);`;
    const buildStyle = (style: string) =>
      transformStyles(
        source.replace("STYLE", style),
        join(projectRoot, ".tmp", "custom-properties", "reference-key.ts"),
      );

    expect(await errorOf(() => buildStyle('{ [gap]: "8px" }'))).toMatch(
      /dx-styles css\(\) "root" has the key "var\(--gap_\w+\)", which is a reference/u,
    );
    // What the message says to write.
    const { cssText } = await buildStyle('{ ...setVar(gap, "8px"), top: 0 }');
    expect(cssText).toMatch(/\{--gap_\w+:8px;top:0;\}/u);
  });

  it("may have no value, or stand in a value", async () => {
    const { cssText } = await build(
      'css({ [contract.bg]: undefined, "var(--x)": false, width: "var(--x)" })',
    );
    expect(cssText).toContain("{width:var(--x);}");
  });
});

describe("the reserved name", () => {
  const reserved = "declares --dx-styles-empty, a name that dx-styles reserves for emptyValue.";

  itFails('css({ "--dx-styles-empty": "red" })', `dx-styles css() ${reserved}`);
  itFails(
    'keyframes({ to: { "--dx-styles-empty": "red" } })',
    `dx-styles keyframes() frame "to" ${reserved}`,
  );
  itFails('css(setVar(emptyValue, "red"))', `dx-styles setVar() ${reserved}`);
  itFails(
    'createTheme({ size: emptyValue }, { size: "8px" })',
    `dx-styles createTheme() leaf "size" ${reserved}`,
  );
  itFails(
    'css(assignVars({ size: emptyValue }, { size: "8px" }))',
    `dx-styles assignVars() leaf "size" ${reserved}`,
  );

  it("is no name of createVar()", async () => {
    const message = await errorOf(() =>
      transformStyles(
        'import { createVar } from "dx-styles";\nexport const empty = createVar();',
        join(projectRoot, ".tmp", "custom-properties", "reserved-var.ts"),
        { classNameSlug: "dx-styles-[title]" },
      ),
    );

    expect(message).toContain(`dx-styles createVar() ${reserved}`);
  });
});

describe("a theme that leaves out a leaf", () => {
  const withDefault =
    '{ bg: "var(--acme-bg)", color: { fg: "var(--acme-fg, black)", muted: "var(--acme-muted)" } }';

  it("passes when the leaf has a default, and declares nothing for it", async () => {
    const theme = `createTheme(${withDefault}, { bg: "white", color: { muted: "gray" } })`;

    const { cssText } = await build(theme);
    expect(cssText).toContain("--acme-bg:white;--acme-muted:gray;");
    expect(cssText).not.toContain("--acme-fg");
    for (const [entryName, entry] of runtimeEntries) {
      expect(run(theme, entry), entryName).toMatch(/^dxt_/u);
    }
  });

  it("passes with undefined in its place, as in a partial theme and in assignVars()", async () => {
    const values = '{ bg: "white", color: { fg: undefined, muted: "gray" } }';
    const partial = '{ bg: "white", color: undefined }';

    for (const [theme, declarations] of [
      [`createTheme(${withDefault}, ${values})`, "--acme-bg:white;--acme-muted:gray;"],
      [`createTheme(${withDefault}, ${partial}, { partial: true })`, "--acme-bg:white;"],
      [`createGlobalTheme(":root", contract, { bg: "white", space: undefined })`, "--acme-bg:white;"],
    ]) {
      expect((await build(theme)).cssText).toContain(`{${declarations}}`);
    }
    for (const [entryName, entry] of runtimeEntries) {
      expect(run(`assignVars(${withDefault}, ${partial})`, entry), entryName).toEqual({
        "--acme-bg": "white",
      });
    }
  });

  itFails(
    `createTheme(${withDefault}, { bg: "white", color: { fg: "red" } })`,
    'Missing value for "color.muted".',
  );
  itFails(`createTheme(${withDefault}, { bg: "white" })`, 'Missing value for "color".');
});
