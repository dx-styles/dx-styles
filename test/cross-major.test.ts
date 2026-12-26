import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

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
import { errorOf, projectRoot } from "./wyw-transform.ts";

/**
 * An application on this version reads the contracts of a library that was
 * built with the published 1.7.1: in its build, at run time and in its types.
 * The runtime of 1.7.1 reads the recipes over parts that this version builds.
 * A library that moves from 1.7.1 gets the messages of the migration guide.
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

/** A call that 1.7.1 builds, and what the migration guide says to write for it. */
interface Break {
  readonly after: string;
  readonly before: string;
}

/** The breaks by what their message says, as the guide quotes it. */
const MESSAGES: Readonly<Record<string, readonly Break[]>> = {
  "which 1.x wrote as 4px": [
    { before: "createTheme(tokens, { gap: 4 })", after: 'createTheme(tokens, { gap: "4px" })' },
    { before: 'css({ "--acme-gap": 4 })', after: 'css({ "--acme-gap": "4px" })' },
    {
      before: 'keyframes({ to: { "--acme-gap": 4 } })',
      after: 'keyframes({ to: { "--acme-gap": "4px" } })',
    },
  ],
  "is not one complete value": [
    {
      before: 'createTheme(tokens, { gap: "calc(1px" })',
      after: 'createTheme(tokens, { gap: "calc(1px)" })',
    },
    {
      before: 'createTheme(tokens, { gap: "https://acme.example" })',
      after: "createTheme(tokens, { gap: '\"https://acme.example\"' })",
    },
    {
      before: 'createTheme(tokens, { gap: "4px /* gap */" })',
      after: 'createTheme(tokens, { gap: "4px" })',
    },
    {
      before: 'createTheme(tokens, { gap: "4px;" })',
      after: 'createTheme(tokens, { gap: "4px" })',
    },
  ],
  "the property of the leaf itself": [
    {
      before: "createTheme(tokens, { gap: `calc(${tokens.gap} * 2)` })",
      after: 'createTheme(tokens, { gap: "8px" })',
    },
    {
      before: 'createTheme(colors, { ...colors, bg: "red" })',
      after: 'createTheme(colors, { bg: "red" }, { partial: true })',
    },
  ],
  "is not complete": [
    { before: 'css({ width: "calc(1px" })', after: 'css({ width: "calc(1px)" })' },
    { before: 'css({ color: "red // brand" })', after: 'css({ color: "red /* brand */" })' },
    {
      before: `css({ backgroundImage: "url(data:image/svg+xml,<svg fill='red'/>)" })`,
      after: `css({ backgroundImage: "url(\\"data:image/svg+xml,<svg fill='red'/>\\")" })`,
    },
    {
      before: 'css({ backgroundImage: "url(var(--acme-image))" })',
      after: `css({ "--acme-image": 'url("a.png")', backgroundImage: "var(--acme-image)" })`,
    },
  ],
  "holds an object or undefined": [
    {
      before: "css({ backgroundImage: `url(${image})` })",
      after: "css({ backgroundImage: `url(${image.src})` })",
    },
    { before: "css({ [`& ${missing}`]: red })", after: 'css({ "& b": red })' },
  ],
  "has an unknown key": [
    {
      before: "recipe(misspelled)",
      after: 'recipe({ ...sizes, defaultVariants: { size: "sm" } })',
    },
  ],
  "has an unknown option": [
    {
      before: "createTokenContract({ gap: null }, options)",
      after: 'createTokenContract({ gap: null }, { prefix: "acme" })',
    },
  ],
  'holds "."': [
    {
      before: 'createTokenContract({ space: { "0.5": null } }, { prefix: "acme" })',
      after:
        'createTokenContract({ space: { "0.5": { $name: "space-half" } } }, { prefix: "acme" })',
    },
  ],
  'Keys that start with "$"': [
    {
      before: 'createTokenContract({ $gap: null, size: null }, { prefix: "acme" })',
      after: 'createTokenContract({ gap: null, size: null }, { prefix: "acme" })',
    },
  ],
  "is not one var() reference": [
    {
      before: 'createTheme({ gap: "var(--acme gap)" }, { gap: "4px" })',
      after: 'createTheme({ gap: "var(--acme-gap)" }, { gap: "4px" })',
    },
  ],
  "and $rtl writes": [
    {
      before: 'css({ $rtl: true, writingMode: "vertical-rl", paddingLeft: 4 })',
      after: 'css({ writingMode: "vertical-rl", paddingInlineStart: 4 })',
    },
    {
      before: 'css({ $rtl: true, direction: "rtl", paddingLeft: 24 })',
      after:
        'css({ $noflip: true, direction: "rtl", paddingLeft: 24, "&:dir(rtl)": { paddingLeft: 0, paddingRight: 24 } })',
    },
    {
      before: 'css({ $rtl: true, direction: "ltr", textAlign: "left" })',
      after:
        'css({ $noflip: true, direction: "ltr", textAlign: "left", "&:dir(rtl)": { textAlign: "right" } })',
    },
    {
      before: 'css({ $rtl: true, "&::first-letter": { paddingRight: 4 } })',
      after:
        'css({ $noflip: true, "&::first-letter": { paddingRight: 4 }, "&:dir(rtl)::first-letter": { paddingLeft: 4, paddingRight: 0 } })',
    },
  ],
  // Of WyW 2.9.0 and older. When the oldest WyW that dx-styles supports builds these, take the two rows out of the guide.
  "is not a function": [
    { before: 'css(red).concat(" is-open")', after: 'cx(css(red), "is-open")' },
    { before: "recipe(sizes)()", after: "recipe(sizes)" },
  ],
};

const HEADER = `import {
  createTheme, createTokenContract, css, cx, keyframes, recipe,
} from "dx-styles";

const tokens = createTokenContract({ gap: null }, { prefix: "acme" });
const colors = createTokenContract({ bg: null, fg: null }, { prefix: "acme" });
const image = { src: "a.png" };
const missing = undefined;
const options = { prefix: "acme", prefx: "acme" };
const red = { color: "red" };
const sizes = { variants: { size: { sm: { gap: 1 } } } };
const misspelled = { ...sizes, defaultVariant: { size: "sm" } };
`;

describe("a library that moves from 1.7.1 to this version", () => {
  const workRoot = join(projectRoot, ".tmp/cross-major-messages");
  const oneX = join(projectRoot, "node_modules/dx-styles-1x");
  const build = async (name: string, dxStyles: string, body: string) => {
    const dir = join(workRoot, name);
    await buildLibrary(dir, { dxStyles, source: `${HEADER}${body}` });
    return pathToFileURL(join(dir, "dist/index.js")).href;
  };

  afterAll(async () => {
    await rm(workRoot, { force: true, recursive: true });
  });

  for (const [message, breaks] of Object.entries(MESSAGES)) {
    it(`gets "${message}" for what 1.7.1 builds`, async () => {
      const guide = await readFile(join(projectRoot, "docs/migration/from-1.x.md"), "utf8");
      const branch = await branchCopy(workRoot);
      expect(guide).toContain(`\`${message}\``);

      for (const { before } of breaks) {
        const body = `export const value = ${before};`;
        await build("before", oneX, body);
        expect(await errorOf(() => build("before", branch, body)), before).toContain(message);
      }
    }, 60_000);
  }

  it("builds with what the guide says to write", async () => {
    const calls = Object.values(MESSAGES).flat();
    const body = calls.map(({ after }, index) => `export const value${index} = ${after};`);
    await build("after", await branchCopy(workRoot), body.join("\n"));
  }, 60_000);

  it("keeps a class after a call, and selects nothing for a list, with no message", async () => {
    const body = `export const button = recipe(sizes);
const base = css(red);
export const open = css(base).concat(" is-open");`;
    const read = async (name: string, dxStyles: string) => {
      const { button, open } = (await import(await build(name, dxStyles, body))) as {
        readonly button: (selection: { readonly size: unknown }) => string;
        readonly open: string;
      };
      return { isOpen: open.endsWith(" is-open"), takesList: button({ size: ["sm"] }) !== "" };
    };

    expect(await read("silent-1x", oneX)).toEqual({ isOpen: false, takesList: true });
    expect(await read("silent", await branchCopy(workRoot))).toEqual({
      isOpen: true,
      takesList: false,
    });
  }, 60_000);

  // On its own: 1.x builds one such call in a module, and stops at two.
  it("keeps a class after a call in a function, with no message", async () => {
    const body = 'export const open = () => css(red).concat(" is-open");';
    const read = async (name: string, dxStyles: string) => {
      const { open } = (await import(await build(name, dxStyles, body))) as {
        readonly open: () => string;
      };
      return open().endsWith(" is-open");
    };

    expect(await read("function-1x", oneX)).toBe(false);
    expect(await read("function", await branchCopy(workRoot))).toBe(true);
  }, 60_000);
});
