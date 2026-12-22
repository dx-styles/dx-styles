import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

import ts from "typescript";

import { branchCopy } from "./kit-builds.ts";
import { projectRoot } from "./wyw-transform.ts";

/**
 * Two dx-styles copies in one program that also holds a build config typed
 * with WyW's `WywInJsProcessorOptions`, in a real two-copy node_modules: the
 * application's copy, a kit's nested copy and one hoisted
 * `@wyw-in-js/shared`. Each pair runs in both import orders and with
 * `skipLibCheck` false and true. "Pinned" expectations fail the test when the
 * result differs; "recorded" ones are printed.
 */

const workRoot = join(projectRoot, ".tmp/cross-copy-types");
const sources = join(projectRoot, "test/fixtures/cross-copy-types");

type CopyName = "1.7.1" | "branch" | "branch, another version" | "stand-in";

const PAIRS: Readonly<Record<string, { readonly app: CopyName; readonly kit: CopyName; readonly configs: readonly string[] }>> = {
  "an application on 1.7.1 with a kit built on this checkout": {
    app: "1.7.1",
    configs: ["plain-1x", "plain-2x", "satisfies-inline", "satisfies-variable"],
    kit: "branch",
  },
  "an application on this checkout with a kit built on 1.7.1": {
    app: "branch",
    configs: ["plain-1x", "plain-2x", "satisfies-inline", "satisfies-variable", "helper"],
    kit: "1.7.1",
  },
  "an application on this checkout with a kit built on a later stand-in": {
    app: "branch",
    configs: ["plain-1x", "plain-2x", "satisfies-inline", "satisfies-variable", "helper"],
    kit: "stand-in",
  },
  "an application on a later stand-in with a kit built on this checkout": {
    app: "stand-in",
    configs: ["plain-1x", "plain-2x", "satisfies-inline", "satisfies-variable", "helper", "helper-extra", "plain-extra"],
    kit: "branch",
  },
  "this checkout under two version numbers, with identical options": {
    app: "branch, another version",
    configs: ["plain-1x", "plain-2x", "satisfies-inline", "satisfies-variable", "helper"],
    kit: "branch",
  },
};

interface Diagnostic {
  readonly code: number;
  readonly file: string;
  readonly line: number;
}

// The versions of this checkout's copies in the program. TypeScript treats two
// copies with one name and one version as one package, so this checkout's copy
// carries the version of the prerelease line it ships in.
const VERSIONS: Readonly<Record<Exclude<CopyName, "1.7.1">, string>> = {
  branch: "2.0.0-next.0",
  "branch, another version": "2.0.1",
  "stand-in": "2.1.0",
};

const copies = new Map<CopyName, string>();
const recorded: string[] = [];

beforeAll(async () => {
  await rm(workRoot, { force: true, recursive: true });
  await mkdir(join(workRoot, "copies"), { recursive: true });
  const packed = await branchCopy(workRoot);
  copies.set("1.7.1", join(projectRoot, "node_modules/dx-styles-1x"));

  for (const [name, options] of [
    ["branch", ""],
    ["branch, another version", ""],
    ["stand-in", "  readonly futureOption?: boolean;\n"],
  ] as const) {
    const dir = join(workRoot, "copies", name.replaceAll(/\W+/gu, "-"));
    await cp(packed, dir, { recursive: true });
    const manifest = JSON.parse(await readFile(join(dir, "package.json"), "utf8")) as Record<string, unknown>;
    await writeFile(join(dir, "package.json"), JSON.stringify({ ...manifest, version: VERSIONS[name] }));

    if (options !== "") {
      const declarations = join(dir, "dist/wyw-options.d.ts");
      const text = await readFile(declarations, "utf8");
      const extended = text.replace(/(export interface DxStylesProcessorOptions \{\n)/u, `$1${options}`);
      expect(extended).not.toBe(text);
      await writeFile(declarations, extended);
    }

    copies.set(name, dir);
  }
}, 120_000);

afterAll(async () => {
  if (recorded.length > 0) {
    console.log(`Recorded cells that differ from the table:\n${recorded.join("\n")}`);
  }

  await rm(workRoot, { force: true, recursive: true });
});

async function writeCell(dir: string, app: CopyName, kit: CopyName, configs: readonly string[]): Promise<string[]> {
  await rm(dir, { force: true, recursive: true });
  const modules = join(dir, "node_modules");
  await cp(copies.get(app) ?? "", join(modules, "dx-styles"), { dereference: true, recursive: true });
  await cp(copies.get(kit) ?? "", join(modules, "acme-kit/node_modules/dx-styles"), {
    dereference: true,
    recursive: true,
  });
  await writeFile(join(modules, "acme-kit/package.json"), JSON.stringify({ name: "acme-kit", types: "./index.d.ts", version: "1.0.0" }));
  await writeFile(
    join(modules, "acme-kit/index.d.ts"),
    `export declare const tokens: import("dx-styles").TokenContract<{ readonly color: { readonly bg: null } }>;\n`,
  );
  for (const name of ["@wyw-in-js/shared", "csstype"]) {
    await cp(join(projectRoot, "node_modules", name), join(modules, name), { dereference: true, recursive: true });
  }

  // The application's own package.json: without it, the checkout's package.json
  // above would make "dx-styles" a self-reference.
  await writeFile(join(dir, "package.json"), JSON.stringify({ name: "acme-app", private: true, type: "module" }));

  const files = configs.map((config) => `${config}.config.ts`);
  for (const file of files) {
    await cp(join(sources, file), join(dir, file));
  }

  return files.map((file) => join(dir, file));
}

function typeCheck(roots: readonly string[], skipLibCheck: boolean): Diagnostic[] {
  const program = ts.createProgram(roots, {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    noEmit: true,
    skipLibCheck,
    strict: true,
    target: ts.ScriptTarget.ES2022,
    types: [],
  });

  return ts.getPreEmitDiagnostics(program).map((diagnostic) => ({
    code: diagnostic.code,
    file: diagnostic.file === undefined ? "" : basename(diagnostic.file.fileName),
    line:
      diagnostic.file === undefined || diagnostic.start === undefined
        ? 0
        : diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start).line + 1,
  }));
}

const codesOf = (diagnostics: readonly Diagnostic[], file: string) =>
  diagnostics.filter((diagnostic) => diagnostic.file === file).map((diagnostic) => `TS${diagnostic.code}`);

for (const [pair, { app, configs, kit }] of Object.entries(PAIRS)) {
  for (const order of ["dx-styles-first", "kit-first"] as const) {
    for (const skipLibCheck of [false, true]) {
      it(`${pair}, ${order === "kit-first" ? "the kit imported first" : "dx-styles imported first"}, skipLibCheck ${skipLibCheck}`, async () => {
        const dir = join(workRoot, "cells", `${pair}-${order}-${skipLibCheck}`.replaceAll(/\W+/gu, "-"));
        const configFiles = await writeCell(dir, app, kit, configs);
        await mkdir(join(dir, "src"), { recursive: true });
        await cp(join(sources, `src/app-${order}.ts`), join(dir, "src/app.ts"));
        const diagnostics = typeCheck([join(dir, "src/app.ts"), ...configFiles], skipLibCheck);
        const record = (file: string, expected: readonly string[]) => {
          const actual = codesOf(diagnostics, file);
          if (JSON.stringify(actual) !== JSON.stringify(expected)) {
            recorded.push(`${pair}, ${order}, skipLibCheck ${skipLibCheck}, ${file}: ${actual.join(" ") || "compiles"} (table: ${expected.join(" ") || "compiles"})`);
          }
        };
        const nextToPublished = app === "1.7.1" || kit === "1.7.1";

        // Pinned: no copy but 1.7.1 augments WyW's interface, so no TS2717 anywhere.
        expect(diagnostics.filter((diagnostic) => diagnostic.code === 2717)).toEqual([]);
        expect(codesOf(diagnostics, "app.ts")).toEqual([]);
        expect(codesOf(diagnostics, "plain-1x.config.ts")).toEqual([]);

        if (configs.includes("helper")) {
          // The config through dxStylesProcessors() passes, and its misspelled key fails.
          expect(codesOf(diagnostics, "helper.config.ts")).toEqual([]);
        }

        if (configs.includes("helper-extra")) {
          expect(codesOf(diagnostics, "helper-extra.config.ts")).toEqual([]);
        }

        if (nextToPublished) {
          // Pinned: 1.7.1's augmentation alone types dxStyles, so a 2.x key fails.
          expect(codesOf(diagnostics, "plain-2x.config.ts")).toEqual(["TS2353"]);
          expect(codesOf(diagnostics, "satisfies-inline.config.ts")).toEqual(["TS2353"]);
          const variable = diagnostics.filter((diagnostic) => diagnostic.file === "satisfies-variable.config.ts");
          expect(variable.filter((diagnostic) => diagnostic.code === 2559).map((diagnostic) => diagnostic.line)).toEqual([7]);
          record(
            "satisfies-variable.config.ts",
            app === "1.7.1" ? ["TS2353", "TS2559"] : ["TS2559"],
          );
        } else {
          record("plain-2x.config.ts", []);
          record("satisfies-inline.config.ts", []);
          record("satisfies-variable.config.ts", []);
        }

        if (configs.includes("plain-extra")) {
          record("plain-extra.config.ts", []);
        }
      }, 60_000);
    }
  }
}

describe("the stand-in", () => {
  it("adds one optional member to DxStylesProcessorOptions under a higher version", async () => {
    const standIn = copies.get("stand-in") ?? "";
    const branch = copies.get("branch") ?? "";

    expect(await readFile(join(standIn, "dist/wyw-options.d.ts"), "utf8")).toContain("readonly futureOption?: boolean;");
    expect(await readFile(join(branch, "dist/wyw-options.d.ts"), "utf8")).not.toContain("futureOption");
  });
});
