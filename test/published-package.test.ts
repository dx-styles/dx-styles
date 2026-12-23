import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

import { installTarball, listPackedFiles, packPackage } from "./packed-package";

/**
 * Loads the packed package the way consumers load it: every subpath of the
 * exports map through Node's `require`, Jest's resolver in CommonJS mode and
 * an ESM `import`.
 *
 * Node's `require` of an ES module needs Node 20.19 or 22.12 and up, and a
 * module graph without top-level `await`. Run `bun run build:wyw`,
 * `bun run build:js` and `bun run build:types` first: the test packs the
 * built files.
 */

interface ExportConditions {
  readonly [condition: string]: string;
}

interface JestResolver {
  findNodeModule(
    path: string,
    options: { readonly basedir: string; readonly conditions: readonly string[] },
  ): null | string;
}

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
// The resolver that Jest's runtime uses, installed with `jest`.
const { default: jestResolver } = createRequire(import.meta.url)("jest-resolve") as {
  readonly default: JestResolver;
};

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

function specifierOf(subpath: string): string {
  return subpath === "." ? "dx-styles" : `dx-styles/${subpath.slice(2)}`;
}

/** Runs a script under Node in the consumer and returns the export names it printed. */
function runNode(args: readonly string[]): string[] {
  const output = execFileSync("node", args, { cwd: consumerRoot, encoding: "utf8" });

  return JSON.parse(output) as string[];
}

describe("published package", () => {
  it("gives every subpath a default condition equal to import", () => {
    const subpaths = Object.keys(exportsMap);
    expect(subpaths).toEqual([
      ".",
      "./runtime",
      "./preeval-runtime",
      "./diagnostics",
      "./test-support",
    ]);

    for (const subpath of subpaths) {
      const conditions = exportsMap[subpath];
      expect(conditions.default, subpath).toBe(conditions.import);
    }
  });

  it("loads every subpath with Node's require", () => {
    for (const subpath of Object.keys(exportsMap)) {
      const specifier = specifierOf(subpath);
      const names = runNode([
        "-e",
        `console.log(JSON.stringify(Object.keys(require(${JSON.stringify(specifier)}))))`,
      ]);

      expect(names.length, specifier).toBeGreaterThan(0);
    }
  });

  it("resolves every subpath with Jest's resolver in CommonJS mode", () => {
    for (const subpath of Object.keys(exportsMap)) {
      const specifier = specifierOf(subpath);
      const resolved = jestResolver.findNodeModule(specifier, {
        basedir: consumerRoot,
        conditions: ["require", "default"],
      });

      expect(resolved, specifier).toBe(join(packageRoot, exportsMap[subpath].import));
    }
  });

  it("loads every subpath with an ESM import", () => {
    for (const subpath of Object.keys(exportsMap)) {
      const specifier = specifierOf(subpath);
      const names = runNode([
        "--input-type=module",
        "-e",
        `console.log(JSON.stringify(Object.keys(await import(${JSON.stringify(specifier)}))))`,
      ]);

      expect(names.length, specifier).toBeGreaterThan(0);
    }
  });

  it("keeps the development checks out of the root entry, and the other way round", () => {
    /** The files of the package that an ESM import of `specifier` loads. */
    const loadedBy = (specifier: string) =>
      runNode([
        "--input-type=module",
        "-e",
        `import { registerHooks } from "node:module";
const urls = [];
registerHooks({ load: (url, context, next) => (urls.push(url), next(url, context)) });
await import(${JSON.stringify(specifier)});
console.log(JSON.stringify(urls));`,
      ]).map((url) => url.slice(url.lastIndexOf("/dx-styles/") + "/dx-styles/".length));

    expect(loadedBy("dx-styles/diagnostics")).toEqual(["dist/diagnostics.js"]);
    const root = loadedBy("dx-styles");
    expect(root).toContain("dist/index.js");
    expect(root).not.toContain("dist/diagnostics.js");
  });

  it("keeps the parser of references out of a page that only sets properties", async () => {
    /** What a page that uses one export of the root entry loads. */
    const pageWith = async (name: string) => {
      const { outputFiles } = await build({
        bundle: true,
        format: "esm",
        logLevel: "silent",
        stdin: {
          contents: `export { ${name} } from "dx-styles";`,
          resolveDir: consumerRoot,
        },
        write: false,
      });
      return outputFiles[0].text;
    };
    // The brackets that the parser pairs in a fallback: the names in `dist/` are minified.
    const parser = /\["\{",\s*"\}"\]/u;

    expect(await pageWith("parseVarRef")).toMatch(parser);
    for (const name of ["assignVars", "setVar", "varName"]) {
      expect(await pageWith(name), name).not.toMatch(parser);
    }
  });

  // `files` lists "!docs/adr" after "docs": with npm 11.19.1 the same entry
  // placed before "docs" removes nothing. It excludes the folder rather than
  // "!docs/adr/*.md", with which npm 11.19.1 still packs docs/adr/README.md.
  it("carries the guides of docs/ and none of the decision records of docs/adr/", () => {
    const files = listPackedFiles(projectRoot);

    expect(files).toContain("docs/README.md");
    expect(files.filter((file) => file.startsWith("docs/adr/"))).toEqual([]);
  });
});
