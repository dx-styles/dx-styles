import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { branchCopy } from "./kit-builds.ts";
import { packPackage } from "./packed-package.ts";
import {
  buildApplication,
  buildLibrary,
  type BuiltApplication,
  typeErrors,
} from "./two-copies.ts";
import { projectRoot } from "./wyw-transform.ts";

/**
 * An application on dx-styles 1.7.2, the first 1.x release that reads leaves
 * with a fallback, installs a library that was built with this version and
 * reads its contracts: in its build, at run time and in its types. The library
 * lists dx-styles in its `dependencies`, so plain npm installs both versions.
 *
 * Run `bun run build:wyw`, `bun run build:js` and `bun run build:types` first.
 * The install needs the npm registry.
 */

const LIBRARY = `import { createTokenContract, css, emptyValue, fallbackVar } from "dx-styles";

export const tokens = createTokenContract(
  {
    color: { bg: null, fg: { $name: "text", $default: "black" } },
    gap: { $default: "4px" },
    size: { rowHeight: { $default: 0 } },
  },
  { case: "kebab", category: "Palette", declaredOn: ["themes"], prefix: "acme" },
);
export const buttonVars = createTokenContract(
  { bg: { $default: tokens.color.bg }, ring: { width: { $default: emptyValue } } },
  { naming: "hash", prefix: "acme-button" },
);
export const chain = fallbackVar(buttonVars.bg, "white");
export const box = css({ color: tokens.color.fg, backgroundColor: buttonVars.bg });
`;

const APPLICATION = `import { box, buttonVars, chain, tokens } from "acme-kit";
import { assignVars, createTheme, css, setVar, varName } from "dx-styles";

export const card = css({ backgroundColor: chain, color: tokens.color.fg, gap: tokens.gap });
export const dark = createTheme(tokens, {
  color: { bg: "black", fg: "white" }, gap: "8px", size: { rowHeight: "1px" },
});
export const ringed = css({ ...setVar(buttonVars.ring.width, "2px") });
export const library = { box, buttonVars, tokens };
export const assigned = {
  ...assignVars(tokens, { color: { fg: "navy" }, size: { rowHeight: 24 } }),
  ...assignVars(buttonVars, { bg: "red" }),
};
export const chained = setVar(chain, "blue");
export const names = [varName(tokens.gap), varName(buttonVars.ring.width), varName(chain)];
// @ts-expect-error the contract has no such leaf
assignVars(tokens, { color: { txt: "navy" } });
`;

function run(command: string, args: readonly string[], cwd: string): string {
  const { status, stderr, stdout } = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed:\n${stdout}\n${stderr}`);
  }
  return stdout;
}

async function editManifest(dir: string, fields: Readonly<Record<string, unknown>>): Promise<void> {
  const file = join(dir, "package.json");
  const manifest = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;
  await writeFile(file, JSON.stringify({ ...manifest, ...fields }, null, 2));
}

const versionOf = async (dir: string) =>
  (JSON.parse(await readFile(join(dir, "package.json"), "utf8")) as { version: string }).version;

describe("an application on 1.7.2 with a library built with this version", () => {
  const workRoot = join(projectRoot, ".tmp/cross-major-1x");
  const app = join(workRoot, "app");
  let built: BuiltApplication | null = null;

  beforeAll(async () => {
    await rm(workRoot, { force: true, recursive: true });
    await mkdir(workRoot, { recursive: true });
    const branch = await branchCopy(workRoot);
    await editManifest(branch, { version: "2.0.0" });
    const oneX = join(projectRoot, "node_modules/dx-styles-1x-patch");
    const kit = join(workRoot, "kit");
    await buildLibrary(kit, { dxStyles: branch, source: LIBRARY });
    await editManifest(kit, {
      dependencies: { "dx-styles": `file:${packPackage(branch, workRoot)}` },
      files: ["dist", "types"],
    });

    await mkdir(join(app, "src"), { recursive: true });
    await writeFile(join(app, "src/index.ts"), APPLICATION);
    await writeFile(
      join(app, "package.json"),
      JSON.stringify({
        dependencies: {
          "acme-kit": `file:${packPackage(kit, workRoot)}`,
          "dx-styles": `file:${packPackage(oneX, workRoot)}`,
        },
        name: "acme-app",
        private: true,
        type: "module",
      }),
    );
    await writeFile(
      join(app, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          lib: ["ES2022", "DOM"],
          module: "ESNext",
          moduleResolution: "Bundler",
          noEmit: true,
          skipLibCheck: false,
          strict: true,
          target: "ES2022",
          types: [],
        },
        files: ["src/index.ts"],
      }),
    );
    run("npm", ["install"], app);
    built = await buildApplication(app);
  }, 180_000);

  afterAll(async () => {
    await rm(workRoot, { force: true, recursive: true });
  });

  it("gets both versions from a plain npm install", async () => {
    expect(await versionOf(join(app, "node_modules/dx-styles"))).toBe("1.7.2");
    expect(await versionOf(join(app, "node_modules/acme-kit/node_modules/dx-styles"))).toBe("2.0.0");
  });

  it("reads the contracts in the build and at run time", () => {
    const { assigned, chained, library, names } = built?.exports as {
      assigned: Record<string, unknown>;
      chained: Record<string, unknown>;
      library: { buttonVars: { bg: string; ring: { width: string } }; tokens: unknown };
      names: string[];
    };
    const nameOf = (reference: string) => /^var\((--[\w-]+)/u.exec(reference)?.[1] ?? "";
    const buttonBg = nameOf(library.buttonVars.bg);
    const ringWidth = nameOf(library.buttonVars.ring.width);

    expect(library.tokens).toEqual({
      color: { bg: "var(--acme-color-bg)", fg: "var(--acme-text, black)" },
      gap: "var(--acme-gap, 4px)",
      size: { rowHeight: "var(--acme-size-row-height, 0)" },
    });
    expect(library.buttonVars.bg).toBe(`var(${buttonBg}, var(--acme-color-bg))`);
    expect(library.buttonVars.ring.width).toBe(`var(${ringWidth}, var(--dx-styles-empty,))`);

    expect(built?.css).toContain(
      `background-color:var(${buttonBg}, var(--acme-color-bg, white));color:var(--acme-text, black);gap:var(--acme-gap, 4px);`,
    );
    expect(built?.css).toContain(
      "--acme-color-bg:black;--acme-text:white;--acme-gap:8px;--acme-size-row-height:1px;",
    );
    expect(built?.css).toContain(`{${ringWidth}:2px;}`);

    expect(assigned).toEqual({
      "--acme-size-row-height": 24,
      "--acme-text": "navy",
      [buttonBg]: "red",
    });
    expect(chained).toEqual({ [buttonBg]: "blue" });
    expect(names).toEqual(["--acme-gap", ringWidth, buttonBg]);
  });

  for (const version of ["5.8", "6.0", "7.1"] as const) {
    it(`checks against the declarations with TypeScript ${version}`, () => {
      expect(typeErrors(app, version)).toEqual([]);
    }, 30_000);
  }
});
