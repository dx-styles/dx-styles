import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { rm } from "node:fs/promises";
import { join } from "node:path";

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
