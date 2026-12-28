import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { rm } from "node:fs/promises";
import { join } from "node:path";

import { branchCopy } from "./kit-builds.ts";
import {
  buildApplication,
  buildLibrary,
  typeErrors,
  writeApplication,
} from "./two-copies.ts";
import { projectRoot } from "./wyw-transform.ts";

/**
 * An application on this version installs a library that was built with the
 * previous release (`dx-styles-previous`) and reads what it exports,
 * in its build, at run time and in its types: contracts, a global theme,
 * parts, a recipe over them and its style handles.
 *
 * Run `bun run build:wyw`, `bun run build:js` and `bun run build:types` first.
 * After each release a pull request moves the alias in package.json to it.
 */

const LIBRARY = `import {
  createGlobalTheme, createSlotRecipeStyleHandles, createTheme, createTokenContract, css, defineParts, slotRecipe,
} from "dx-styles";

const contract = createTokenContract(
  { color: { bg: null, fg: { $name: "text", $default: "black" } }, gap: { $default: "4px" } },
  { prefix: "acme" },
);
export const tokens: typeof contract = createGlobalTheme(":root", contract, {
  color: { bg: "white", fg: "#111" },
});
export const dark = createTheme(tokens, { color: { bg: "black", fg: "white" }, gap: "8px" }, {
  extra: { colorScheme: "dark" }, name: "acme-dark",
});
export const select = defineParts(
  "acme-select",
  { root: { states: ["open", "mode"] }, popup: { states: ["open"] } },
  {
    states: {
      open: { attribute: "data-state", value: "open" },
      mode: { attribute: "data-mode", values: ["edit", "read"] },
    },
  },
);
export const styles = slotRecipe({
  parts: select,
  base: { popup: { color: tokens.color.fg, [select.popup.is.open]: { opacity: 1 } } },
  variants: { tone: { accent: { popup: { color: "navy" } }, plain: {} }, wide: { true: { root: { width: "100%" } } } },
  defaultVariants: { tone: "plain" },
  variantAttributes: ["root", "popup"],
});
export const handles = createSlotRecipeStyleHandles(styles);
export const box = css({ color: tokens.color.fg });
`;

const APPLICATION = `import { dark, handles, select, styles, tokens } from "acme-kit";
import {
  assignVars, createTheme, css, extendParts, type RecipeVariantProps, variantAttributes, varName,
} from "dx-styles";

export const appSelect = extendParts(select, {
  popup: { states: ["appLoading"] },
  appBadge: { className: "app-select__badge", states: ["open"] },
}, { states: { appLoading: { selector: '[aria-busy="true"]' } } });
export const card = css({
  color: tokens.color.fg,
  gap: tokens.gap,
  [select.root.is.open]: { opacity: 0.5 },
  [appSelect.popup.is.appLoading]: { cursor: "progress" },
});
export const popup = css(handles.slots.popup, { color: "teal" });
export const blue = createTheme(tokens, { color: { bg: "blue", fg: "white" }, gap: "2px" }, { extra: { colorScheme: "dark" } });
export const assigned = assignVars(tokens, { color: { fg: "navy" } });
export const name = varName(tokens.gap);
export const chosen: RecipeVariantProps<typeof styles> = { tone: "accent", wide: true };
export const attributes = variantAttributes(styles, chosen);
export const classes = styles(chosen);
export { dark };
// @ts-expect-error the recipe has no such value
styles({ tone: "loud" });
// @ts-expect-error the part has no such state
select.popup.is.mode;
`;

describe("an application on this version with a library built with the previous release", () => {
  const workRoot = join(projectRoot, ".tmp/cross-version");
  const app = join(workRoot, "app");

  beforeAll(async () => {
    await rm(workRoot, { force: true, recursive: true });
    const kit = join(workRoot, "kit");
    await buildLibrary(kit, {
      dxStyles: join(projectRoot, "node_modules/dx-styles-previous"),
      source: LIBRARY,
    });
    // TypeScript takes two copies of one version for one package.
    await writeApplication(
      app,
      { dxStyles: await branchCopy(workRoot), dxStylesVersion: "2.999.0", source: APPLICATION },
      kit,
    );
  }, 60_000);

  afterAll(async () => {
    await rm(workRoot, { force: true, recursive: true });
  });

  it("reads what the library exports in the build and at run time", async () => {
    const { css, exports } = await buildApplication(app);

    expect(css).toContain("{color:var(--acme-text, black);gap:var(--acme-gap, 4px);}");
    expect(css).toContain('[data-state="open"]{opacity:0.5;}');
    expect(css).toContain('[aria-busy="true"]{cursor:progress;}');
    expect(css).toContain(
      "{--acme-color-bg:blue;--acme-text:white;--acme-gap:2px;color-scheme:dark;}",
    );

    expect(exports).toMatchObject({
      appSelect: {
        appBadge: { className: "app-select__badge", is: { open: '&[data-state="open"]' } },
        popup: {
          className: "acme-select__popup",
          is: { appLoading: '&[aria-busy="true"]', open: '&[data-state="open"]' },
        },
      },
      assigned: { "--acme-text": "navy" },
      attributes: { "data-tone": "accent", "data-wide": "" },
      dark: "acme-dark",
      name: "--acme-gap",
    });
    const { popup, root } = exports.classes as { readonly popup: string; readonly root: string };
    expect(root).toMatch(/^acme-select \S+__root-wide-true$/u);
    expect(popup).toMatch(/^acme-select__popup \S+__popup \S+__popup-tone-accent$/u);
    // The handle keeps the classes of the library's recipe, and the class of the application follows.
    expect(exports.popup).toMatch(/^acme-select__popup \S+__popup popup_\w+$/u);
  }, 60_000);

  for (const version of ["5.8", "6.0", "7.1"] as const) {
    it(`checks against its declarations with TypeScript ${version}`, () => {
      expect(typeErrors(app, version)).toEqual([]);
    }, 30_000);
  }
});
