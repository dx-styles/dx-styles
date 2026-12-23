import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { installTarball, packPackage } from "./packed-package";
import { projectRoot } from "./wyw-transform";

/**
 * Loads the packed package the way consumers load it: every subpath of the
 * exports map through Node's `require` (Jest in CommonJS mode resolves the same
 * way) and through an ESM `import`.
 *
 * Node's `require` of an ES module needs Node 20.19 or 22.12 and up, and a
 * module graph without top-level `await`. Run `bun run build:wyw`,
 * `bun run build:js` and `bun run build:types` first: the test packs the
 * built files.
 */

interface ExportConditions {
  readonly [condition: string]: string;
}

let workRoot = "";
let consumerRoot = "";
let packageRoot = "";
let exportsMap: Readonly<Record<string, ExportConditions>> = {};

beforeAll(async () => {
  expect(existsSync(join(projectRoot, "dist", "index.js"))).toBe(true);

  const tempRootBase = join(projectRoot, ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  workRoot = await mkdtemp(join(tempRootBase, "published-package-"));
  consumerRoot = join(workRoot, "consumer");
  await mkdir(join(consumerRoot, "node_modules"), { recursive: true });
  await writeFile(
    join(consumerRoot, "package.json"),
    JSON.stringify({ name: "dx-styles-package-consumer", private: true }),
  );

  const tarball = packPackage(projectRoot, workRoot);
  packageRoot = await installTarball(tarball, join(consumerRoot, "node_modules"), "dx-styles");

  const manifest = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")) as {
    readonly exports: Record<string, ExportConditions>;
  };
  exportsMap = manifest.exports;
}, 120_000);

afterAll(async () => {
  if (workRoot !== "") {
    await rm(workRoot, { force: true, recursive: true });
  }
});

/** Runs a script under Node in the consumer and returns the JSON value it printed. */
function runNode(args: readonly string[]): unknown {
  return JSON.parse(execFileSync("node", args, { cwd: consumerRoot, encoding: "utf8" }));
}

describe("published package", () => {
  it("gives every subpath a default condition equal to import", () => {
    const subpaths = Object.keys(exportsMap);
    expect(subpaths).toEqual([".", "./runtime", "./preeval-runtime", "./test-support"]);

    for (const subpath of subpaths) {
      const conditions = exportsMap[subpath];
      expect(conditions.default, subpath).toBe(conditions.import);
    }
  });

  it("resolves and loads every subpath with Node's require and with import", () => {
    for (const [subpath, conditions] of Object.entries(exportsMap)) {
      const specifier = JSON.stringify(
        subpath === "." ? "dx-styles" : `dx-styles/${subpath.slice(2)}`,
      );
      const file = join(packageRoot, conditions.import);

      const required = runNode([
        "-e",
        `console.log(JSON.stringify([require.resolve(${specifier}), Object.keys(require(${specifier}))]))`,
      ]);
      const imported = runNode([
        "--input-type=module",
        "-e",
        `import { fileURLToPath } from "node:url";
        const file = fileURLToPath(import.meta.resolve(${specifier}));
        console.log(JSON.stringify([file, Object.keys(await import(${specifier}))]))`,
      ]);

      expect(required, specifier).toEqual([file, expect.any(Array)]);
      expect(imported, specifier).toEqual(required);
      expect((required as [string, string[]])[1].length, specifier).toBeGreaterThan(0);
    }
  });
});
