import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { createSlotRecipeStyleHandles, css, Recipe, SlotRecipe } from "dx-styles";

import { variantAttributes } from "../src/index.ts";
import { buildModule } from "./in-every-entry.ts";
import { branchCopy } from "./kit-builds.ts";
import {
  buildApplication,
  buildLibrary,
  type BuiltApplication,
  typeErrors,
  writeApplication,
} from "./two-copies.ts";
import { projectRoot } from "./wyw-transform.ts";

/**
 * An application on this version reads the contracts of a library that was
 * built with the published 1.7.1: in its build, at run time and in its types.
 * The runtime of 1.7.1 reads the recipes over parts that this version builds.
 *
 * Run `bun run build:wyw`, `bun run build:js` and `bun run build:types` first.
 */

const LIBRARY = `import { createTheme, createTokenContract, css } from "dx-styles";

export const tokens = createTokenContract(
  { color: { bg: null, fg: "text" }, gap: null, "--acme-raw": null },
  { prefix: "acme" },
);
export const theme = createTheme(tokens, {
  color: { bg: "white", fg: "black" }, gap: 4, "--acme-raw": "1",
});
export const box = css({ color: tokens.color.fg });
`;

const APPLICATION = `import { box, theme, tokens } from "acme-kit";
import { assignVars, createTheme, css, type CssVar, fallbackVar, setVar, type VarAssignments, varName } from "dx-styles";

export const card = css({ color: tokens.color.fg, gap: fallbackVar(tokens.gap, "8px") });
export const dark = createTheme(tokens, { color: { bg: "black", fg: "white" }, gap: "4px", "--acme-raw": "2" });
export const darker = createTheme(tokens, { color: { bg: "black" } }, { name: "acme-darker", partial: true });
export const library = { box, theme, tokens };

const leaf: CssVar = tokens.color.bg;
export const assigned: VarAssignments = {
  ...assignVars(tokens, { "--acme-raw": 3, color: { fg: "navy" } }),
  ...setVar(leaf, "white"),
};
export const name = varName(tokens.gap);
// @ts-expect-error the contract has no such leaf
assignVars(tokens, { color: { txt: "navy" } });
`;

describe("an application on this version with a library built with 1.7.1", () => {
  const workRoot = join(projectRoot, ".tmp/cross-major");
  const app = join(workRoot, "app");
  let built: BuiltApplication | null = null;

  beforeAll(async () => {
    await rm(workRoot, { force: true, recursive: true });
    const kit = join(workRoot, "kit");
    await buildLibrary(kit, {
      dxStyles: join(projectRoot, "node_modules/dx-styles-1x"),
      source: LIBRARY,
    });
    await writeApplication(app, { dxStyles: await branchCopy(workRoot), dxStylesVersion: "2.0.0", source: APPLICATION }, kit);
    built = await buildApplication(app);
  }, 60_000);

  afterAll(async () => {
    await rm(workRoot, { force: true, recursive: true });
  });

  it("reads its contract in the build", () => {
    expect(built?.css).toContain("color:var(--acme-text);gap:var(--acme-gap, 8px);");
    expect(built?.css).toContain(
      "--acme-color-bg:black;--acme-text:white;--acme-gap:4px;--acme-raw:2;",
    );
    expect(built?.css).toContain(".acme-darker{--acme-color-bg:black;}");
  });

  it("reads its contract at run time", () => {
    expect(built?.exports).toMatchObject({
      assigned: { "--acme-color-bg": "white", "--acme-raw": 3, "--acme-text": "navy" },
      library: {
        tokens: {
          "--acme-raw": "var(--acme-raw)",
          color: { bg: "var(--acme-color-bg)", fg: "var(--acme-text)" },
          gap: "var(--acme-gap)",
        },
      },
      name: "--acme-gap",
    });
  });

  for (const version of ["5.8", "6.0", "7.1"] as const) {
    it(`checks against its declarations with TypeScript ${version}`, () => {
      expect(typeErrors(app, version)).toEqual([]);
    }, 30_000);
  }
});

/** What the built module of a library exports, and two calls of 1.7.1. */
interface Library {
  readonly createSlotRecipeStyleHandles: typeof createSlotRecipeStyleHandles;
  readonly css: typeof css;
  readonly styles: SlotRecipe<"root" | "trigger", { size: { sm: object } }>;
  readonly trigger: Recipe<{ size: { sm: object } }>;
}

/** A library may be built with this version and run in an application on 1.7.1. */
describe("the runtime of 1.7.1 with recipes over parts that this version built", () => {
  const dir = join(projectRoot, ".tmp/cross-major-recipes");

  afterAll(async () => {
    await rm(dir, { force: true, recursive: true });
  });

  for (const output of ["semantic", "atomic"] as const) {
    it(`puts the classes of the parts first, with the ${output} output`, async () => {
      const { code } = await buildModule(
        `import { defineParts, recipe, slotRecipe } from "dx-styles";
const select = defineParts("acme-select", { root: {}, trigger: {} });
const variants = { size: { sm: { trigger: { gap: 1 } } } };
export const styles = slotRecipe({ parts: select, slots: ["fade"], base: { fade: { gap: 0 } }, variants, variantAttributes: ["trigger"] });
export const trigger = recipe({ part: select.trigger, variants: { size: { sm: { gap: 1 } } }, variantAttributes: true });`,
        "static",
        {},
        { dxStyles: { output } },
      );
      const file = join(dir, `${output}.js`);
      const module = code.replaceAll('"dx-styles/runtime"', '"dx-styles-1x/runtime"');
      expect(module).toContain("dx-styles-1x/runtime");
      await mkdir(dir, { recursive: true });
      await writeFile(
        file,
        `${module}\nexport { createSlotRecipeStyleHandles, css } from "dx-styles-1x";`,
      );
      const { createSlotRecipeStyleHandles, css, styles, trigger } = (await import(
        file
      )) as Library;

      expect(styles()).toMatchObject({ root: "acme-select", trigger: "acme-select__trigger" });
      expect(styles({ size: "sm" }).trigger).toMatch(/^acme-select__trigger \S/u);
      expect(trigger({ size: "sm" })).toMatch(/^acme-select__trigger \S/u);
      // It keeps the attributes that the definition holds, and this version reads them there.
      expect(variantAttributes(styles, { size: "sm" })).toEqual({ "data-size": "sm" });
      expect(variantAttributes(trigger, { size: "sm" })).toEqual({ "data-size": "sm" });
      expect(css(createSlotRecipeStyleHandles(styles).slots.root, { gap: 0 })).toMatch(
        /^acme-select dxs_\w+$/u,
      );
    });
  }
});
