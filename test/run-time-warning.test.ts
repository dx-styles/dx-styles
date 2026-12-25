import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { build } from "esbuild";

import { projectRoot, transformStyles } from "./wyw-transform";

/**
 * The warning about a call that the build plugin did not process, which ran as it is written: in
 * development only, once for each function, and never for a call that the build has replaced in the
 * module that it evaluates.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

/** The calls that need the build, each made twice. */
const REPLACED = `import * as dx from "dx-styles";
const { root } = dx.defineParts("acme-chip", { root: {} });
const tokens = dx.createTokenContract({ bg: null }, { prefix: "acme" });
for (const color of ["red", "blue"]) {
  dx.css({ color });
  dx.keyframes({ to: { color } });
  dx.recipe({ part: root, base: { color } });
  dx.slotRecipe({ slots: ["root"], base: { root: { color } } });
  dx.createVar();
  dx.createTheme(tokens, { bg: color });
  dx.createGlobalTheme(":root", tokens, { bg: color });
}
`;

const CALLS = [
  "css",
  "keyframes",
  "recipe",
  "slotRecipe",
  "createVar",
  "createTheme",
  "createGlobalTheme",
];

/** Runs a module of its own in Node, and returns what it printed. */
function runModule(source: string, nodeEnv?: string): string {
  const { status, stderr, stdout } = spawnSync(
    "node",
    ["--input-type=module"],
    {
      cwd: projectRoot,
      encoding: "utf8",
      env: { ...process.env, NODE_ENV: nodeEnv },
      input: source,
    },
  );
  expect(status, stderr).toBe(0);
  return stdout + stderr;
}

/** The functions that the warnings name. */
const warnedCalls = (output: string) =>
  [...output.matchAll(/^dx-styles: (\w+)\(\) ran at run time/gmu)].map(
    ([, call]) => call,
  );

describe("a call that no build has replaced", () => {
  it("warns in development, once for each function", () => {
    expect(warnedCalls(runModule(REPLACED, "development"))).toEqual(CALLS);
  });

  it("names the function, what to do and the place of the call", () => {
    const output = runModule(
      `import { css } from "dx-styles";

const card = () => css({ color: "red" });
card();
`,
      "development",
    );

    expect(output).toMatch(
      /^dx-styles: css\(\) ran at run time, so no CSS from the build backs what it returned\. The build plugin did not process this call: add the plugin, such as @wyw-in-js\/vite, to this build, or move the call into a file that the plugin processes \(see "A class without CSS" in the dx-styles docs\)\. Called at card \(file:.+:3:20\)\n$/u,
    );
  });

  it("leaves the place out where the host makes the stack something other than text", () => {
    const output = runModule(
      `import { css } from "dx-styles";
Error.prepareStackTrace = (_, frames) => frames;
css({ color: "red" });
`,
      "development",
    );

    expect(warnedCalls(output)).toEqual(["css"]);
    expect(output).not.toContain("Called at");
  });

  for (const nodeEnv of ["test", "production", "", undefined]) {
    it(`prints nothing when NODE_ENV is ${JSON.stringify(nodeEnv) ?? "not set"}`, () => {
      expect(runModule(REPLACED, nodeEnv)).toBe("");
    });
  }

  it("prints nothing and does not throw where nothing defines process", () => {
    expect(
      runModule(`delete globalThis.process;\n${REPLACED}`, "development"),
    ).toBe("");
  });
});

describe("what works without the plugin prints nothing in development", () => {
  it("in dx-styles/test-support", () => {
    const source = REPLACED.replace('"dx-styles"', '"dx-styles/test-support"');
    expect(runModule(source, "development")).toBe("");
  });

  it("in dx-styles/runtime, which built code calls", async () => {
    const { code } = await transformStyles(
      `import { recipe, slotRecipe } from "dx-styles";
export const chip = recipe({ base: { color: "red" } });
export const chips = slotRecipe({ slots: ["root"], base: { root: { color: "red" } } });
`,
      join(projectRoot, ".tmp", "run-time-warning", "chip.ts"),
    );

    expect(code).toContain("dx-styles/runtime");
    expect(runModule(`${code}\nchip();\nchips();`, "development")).toBe("");
  });

  it("in the functions that need no build", () => {
    expect(
      runModule(
        `import * as dx from "dx-styles";
import { createRuntimeRecipe, createRuntimeSlotRecipe } from "dx-styles/runtime";

const { $block, root } = dx.defineParts("acme-chip", { root: {} });
dx.extendParts({ $block, root }, { label: {} });
const tokens = dx.createTokenContract({ bg: null }, { prefix: "acme" });
dx.assignVars(tokens, { bg: "red" });
dx.setVar(tokens.bg, "red");
dx.fallbackVar(tokens.bg, "red");
dx.varName(tokens.bg);
dx.parseVarRef(tokens.bg);
dx.cx("acme-chip", dx.emptyValue);
dx.createStyleHandle("acme-chip");
dx.dxStylesProcessors({ cascade: { layer: "acme" } });
const variants = { compoundVariants: [], defaultVariants: {}, variantOrder: [], variants: {} };
const chip = createRuntimeRecipe({ ...variants, baseClassName: "acme-chip", variantAttributes: {} });
const chips = createRuntimeSlotRecipe({ ...variants, baseClassNames: { root: "acme-chip" }, slots: ["root"] });
dx.splitRecipeProps(chip, {});
dx.splitSlotRecipeProps(chips, {});
dx.createRecipeStyleHandles(chip);
dx.createSlotRecipeStyleHandles(chips);
dx.variantAttributes(chip, {});
`,
        "development",
      ),
    ).toBe("");
  });
});

it("a production bundle does not hold the message", async () => {
  const bundle = async (minify: boolean) => {
    // esbuild takes a bundle that it does not minify for one of development.
    const { outputFiles } = await build({
      bundle: true,
      format: "esm",
      minify,
      stdin: { contents: REPLACED, resolveDir: projectRoot },
      write: false,
    });
    return outputFiles[0].text;
  };

  expect(await bundle(false)).toContain("ran at run time");
  expect(await bundle(true)).not.toContain("ran at run time");
});

describe("a build in development", () => {
  const directory = join(projectRoot, ".tmp", "run-time-warning");
  const nodeEnv = process.env.NODE_ENV;
  let printed = "";
  let stderr: ReturnType<typeof spyOn<typeof process.stderr, "write">>;

  beforeEach(() => {
    printed = "";
    // The process that evaluates the modules gets this environment, and its output comes here.
    process.env.NODE_ENV = "development";
    stderr = spyOn(process.stderr, "write").mockImplementation((chunk) => {
      printed += String(chunk);
      return true;
    });
  });

  afterEach(() => {
    process.env.NODE_ENV = nodeEnv;
    stderr.mockRestore();
  });

  const values = `import { createGlobalTheme, createTheme, createTokenContract, createVar, css, defineParts, keyframes, recipe, slotRecipe } from "dx-styles";
export const block = defineParts("acme-chip", { root: {}, label: {} });
export const tokens = createTokenContract({ bg: null }, { prefix: "acme" });
export const gap = createVar();
export const fade = keyframes({ to: { opacity: 0 } });
export const plain = css({ color: tokens.bg, animationName: fade, gap });
export const chip = recipe({ part: block.root, base: plain, variants: { size: { sm: { gap } } } });
export const chips = slotRecipe({ parts: block, slots: ["icon"], base: { root: plain, icon: { gap } } });
export const theme = createTheme(tokens, { bg: "red" });
export const global = createGlobalTheme(":root", tokens, { bg: "blue" });
`;

  const names = [
    "chip",
    "chips",
    "fade",
    "gap",
    "global",
    "plain",
    "theme",
    "tokens",
  ];

  for (const strategy of ["static", "hybrid", "execute"] as const) {
    it(`prints no warning with ${strategy} evaluation`, async () => {
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, "values.ts"), values);
      // The last text of the evaluation, which comes here after all others: the build then stops the
      // process, and what it had yet to print is lost. `static` evaluates no module and fails here.
      const evaluated = strategy !== "static";
      const used = names.flatMap((name) => [name, `other_${name}`]).join(", ");
      const padding = evaluated
        ? `(console.warn("evaluated in", process.env.NODE_ENV, [${used}].length), "1px")`
        : '"1px"';

      // The calls stand in the module that is built and in one that it imports.
      const { cssText } = await transformStyles(
        `${values}import { ${names.map((name) => `${name} as other_${name}`).join(", ")} } from "./values.ts";
export const both = css(other_plain, { animationName: other_fade, color: other_global.bg, rowGap: other_gap });
export const last = css(plain, { padding: ${padding} });
`,
        join(directory, `uses-${strategy}.ts`),
        { pluginOptions: { eval: { strategy } } },
      );

      expect(cssText).toMatch(/row-gap:var\(--gap_\w+\)/u);
      expect(printed.includes("evaluated in development 16")).toBe(evaluated);
      expect(printed).not.toContain("ran at run time");
    });
  }
});
