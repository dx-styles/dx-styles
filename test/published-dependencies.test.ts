import { beforeAll, describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { builtinModules } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";

/**
 * The dependencies of the package are the packages that its published files
 * import.
 *
 * An application or a library lists `dx-styles` under `dependencies`, so the
 * `dependencies` of dx-styles and everything they depend on join its
 * production dependency tree, and the license reports made from that tree. A
 * dependency that no published file imports only makes that tree bigger.
 *
 * A peer dependency, even an optional one, does the same once the consumer has
 * the package anywhere: npm and pnpm then count it as a production dependency
 * of dx-styles. `@wyw-in-js/transform` is such a package, since every WyW
 * integration (`@wyw-in-js/vite` and the like) installs it.
 *
 * Run the build first: the tests read the files that it emits.
 */

interface PackageJson {
  readonly name: string;
  readonly files: readonly string[];
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

let packageJson: PackageJson;
// The packages that the published files import, each with the files that do.
let importedPackages: Map<string, Set<string>>;

function packageNameOf(specifier: string): string {
  const segments = specifier.split("/");
  return specifier.startsWith("@")
    ? segments.slice(0, 2).join("/")
    : (segments[0] ?? specifier);
}

function isBuiltin(specifier: string): boolean {
  return specifier.startsWith("node:") || builtinModules.includes(specifier);
}

async function readImportedPackages(): Promise<Map<string, Set<string>>> {
  const imported = new Map<string, Set<string>>();

  for (const pattern of packageJson.files) {
    for await (const file of new Bun.Glob(pattern).scan({ cwd: projectRoot })) {
      if (!file.endsWith(".js") && !file.endsWith(".d.ts")) {
        continue;
      }

      const source = await readFile(join(projectRoot, file), "utf8");
      // Takes `import`, `export ... from`, `import()`, `require()` and the
      // module augmentations (`declare module "..."`) of declaration files.
      const { importedFiles } = ts.preProcessFile(source, true, true);

      for (const { fileName: specifier } of importedFiles) {
        if (specifier.startsWith(".") || isBuiltin(specifier)) {
          continue;
        }

        const name = packageNameOf(specifier);
        if (name === packageJson.name) {
          continue;
        }

        const files = imported.get(name) ?? new Set<string>();
        files.add(file);
        imported.set(name, files);
      }
    }
  }

  return imported;
}

beforeAll(async () => {
  packageJson = JSON.parse(
    await readFile(join(projectRoot, "package.json"), "utf8"),
  ) as PackageJson;
  importedPackages = await readImportedPackages();

  // The build has run: the processors import WyW.
  expect(importedPackages.has("@wyw-in-js/processor-utils")).toBe(true);
});

describe("published dependencies", () => {
  it("are all imported by a published file", () => {
    const unused = [
      ...Object.keys(packageJson.dependencies ?? {}),
      ...Object.keys(packageJson.peerDependencies ?? {}),
    ].filter((name) => !importedPackages.has(name));

    expect(unused).toEqual([]);
  });

  it("cover every package that a published file imports", () => {
    const declared = new Set([
      ...Object.keys(packageJson.dependencies ?? {}),
      ...Object.keys(packageJson.peerDependencies ?? {}),
    ]);
    const undeclared = [...importedPackages]
      .filter(([name]) => !declared.has(name))
      .map(([name, files]) => `${name} (${[...files].sort().join(", ")})`);

    expect(undeclared).toEqual([]);
  });
});
