import { beforeAll, describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { builtinModules } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";

/**
 * The dependencies of each published package are the packages that its
 * published files import.
 *
 * An application or a library lists `dx-styles` under `dependencies`, so the
 * `dependencies` of dx-styles and everything they depend on join its
 * production dependency tree, and the license reports made from that tree. A
 * dependency that no published file imports only makes that tree bigger.
 *
 * A peer dependency, even an optional one, does the same once the consumer has
 * the package anywhere: npm and pnpm then count it as a production dependency
 * of dx-styles. That is why `dx-styles` does not name `@dx-styles/wyw` at all,
 * though WyW finds the processors through it: the consumer installs
 * `@dx-styles/wyw` as a dev dependency, and the build is all that reads it.
 *
 * Run the build first: the tests read the files that it emits.
 */

interface PackageJson {
  readonly name: string;
  readonly version: string;
  readonly files: readonly string[];
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

interface PublishedPackage {
  readonly packageJson: PackageJson;
  // The packages that the published files import, each with the files that do.
  readonly importedPackages: Map<string, Set<string>>;
}

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const packageRoots = {
  "dx-styles": repositoryRoot,
  "@dx-styles/wyw": join(repositoryRoot, "packages", "wyw"),
} as const;

const publishedPackages = new Map<string, PublishedPackage>();

function packageNameOf(specifier: string): string {
  const segments = specifier.split("/");
  return specifier.startsWith("@")
    ? segments.slice(0, 2).join("/")
    : (segments[0] ?? specifier);
}

function isBuiltin(specifier: string): boolean {
  return specifier.startsWith("node:") || builtinModules.includes(specifier);
}

async function readPublishedPackage(
  packageRoot: string,
): Promise<PublishedPackage> {
  const packageJson = JSON.parse(
    await readFile(join(packageRoot, "package.json"), "utf8"),
  ) as PackageJson;
  const importedPackages = new Map<string, Set<string>>();

  for (const pattern of packageJson.files) {
    for await (const file of new Bun.Glob(pattern).scan({ cwd: packageRoot })) {
      if (!file.endsWith(".js") && !file.endsWith(".d.ts")) {
        continue;
      }

      const source = await readFile(join(packageRoot, file), "utf8");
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

        const files = importedPackages.get(name) ?? new Set<string>();
        files.add(file);
        importedPackages.set(name, files);
      }
    }
  }

  return { packageJson, importedPackages };
}

function publishedPackage(name: string): PublishedPackage {
  const found = publishedPackages.get(name);
  if (found === undefined) {
    throw new Error(`${name} was not read.`);
  }
  return found;
}

beforeAll(async () => {
  for (const [name, packageRoot] of Object.entries(packageRoots)) {
    publishedPackages.set(name, await readPublishedPackage(packageRoot));
  }

  // The build has run: the processors import WyW.
  expect(
    publishedPackage("@dx-styles/wyw").importedPackages.has(
      "@wyw-in-js/processor-utils",
    ),
  ).toBe(true);
});

describe.each(Object.keys(packageRoots))(
  "published dependencies of %s",
  (name) => {
    it("are all imported by a published file", () => {
      const { packageJson, importedPackages } = publishedPackage(name);
      const unused = [
        ...Object.keys(packageJson.dependencies ?? {}),
        ...Object.keys(packageJson.peerDependencies ?? {}),
      ].filter((dependency) => !importedPackages.has(dependency));

      // The processors do not import dx-styles: the peer dependency keeps the
      // two packages at one version.
      expect(unused).toEqual(name === "@dx-styles/wyw" ? ["dx-styles"] : []);
    });

    it("cover every package that a published file imports", () => {
      const { packageJson, importedPackages } = publishedPackage(name);
      const declared = new Set([
        ...Object.keys(packageJson.dependencies ?? {}),
        ...Object.keys(packageJson.peerDependencies ?? {}),
      ]);
      const undeclared = [...importedPackages]
        .filter(([dependency]) => !declared.has(dependency))
        .map(
          ([dependency, files]) =>
            `${dependency} (${[...files].sort().join(", ")})`,
        );

      expect(undeclared).toEqual([]);
    });
  },
);

describe("@dx-styles/wyw", () => {
  it("has the version of dx-styles and asks for that version of it", () => {
    const runtime = publishedPackage("dx-styles").packageJson;
    const build = publishedPackage("@dx-styles/wyw").packageJson;

    expect(build.version).toBe(runtime.version);
    expect(build.peerDependencies).toEqual({ "dx-styles": runtime.version });
  });
});
