// The packages of a framework's fixtures, copied from `<root>/<folder>` into `<root>/.tmp/<folder>`,
// built there with their own `build` scripts and installed into each other as packed tarballs. Every
// other dependency of a copy resolves up the tree from `<root>/`, whose own lockfile pins it.
import { cpSync, readFileSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { run } from "../../kit-layouts.ts";
import { installTarball, packPackage } from "../../packed-package.ts";

/** Unsets what Vitest sets for its tests, `NODE_ENV=test` among it: a fixture is built as its author builds it. */
export const outsideVitest: NodeJS.ProcessEnv = {
  ...Object.fromEntries(
    Object.keys(process.env)
      .filter(
        (name) =>
          name === "NODE_ENV" ||
          name === "FORCE_COLOR" ||
          name.startsWith("VITEST"),
      )
      .map((name) => [name, undefined]),
  ),
  NO_COLOR: "1",
};

export interface Fixtures {
  /** `<root>/.tmp`. */
  readonly dir: string;
  /** Runs an npm script of a copied package, `build` by default, and returns its output. */
  readonly script: (
    folder: string,
    name?: string,
    args?: readonly string[],
  ) => string;
  /** Packs a built package and unpacks it into the `node_modules` of each consumer; returns the tarball. */
  readonly install: (
    packageDir: string,
    consumers: readonly string[],
  ) => Promise<string>;
}

/** What a module exports in a plain run: the test imports it, with neither WyW nor an application's build. */
export const runModule = async (
  file: string,
): Promise<Record<string, unknown>> => ({
  ...((await import(pathToFileURL(file).href)) as Record<string, unknown>),
});

export async function copyFixtures(
  root: string,
  folders: readonly string[],
): Promise<Fixtures> {
  const dir = join(root, ".tmp");
  const tarballs = join(dir, "tarballs");
  await mkdir(tarballs, { recursive: true });
  for (const folder of folders) {
    await rm(join(dir, folder), { force: true, recursive: true });
    cpSync(join(root, folder), join(dir, folder), { recursive: true });
  }
  return {
    dir,
    script: (folder, name = "build", args = []) =>
      run(
        "npm",
        ["run", name, "--", ...args],
        join(dir, folder),
        outsideVitest,
      ),
    install: async (packageDir, consumers) => {
      const { name } = JSON.parse(
        readFileSync(join(packageDir, "package.json"), "utf8"),
      ) as { name: string };
      const tarball = packPackage(packageDir, tarballs);
      for (const consumer of consumers)
        await installTarball(
          tarball,
          join(dir, consumer, "node_modules"),
          name,
        );
      return tarball;
    },
  };
}
