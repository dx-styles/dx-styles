import { execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

/**
 * Packs a package with `npm pack` into `destination` and returns the tarball's
 * path. The package must be built first: the tarball holds what `files` lists.
 */
export function packPackage(packageRoot: string, destination: string): string {
  const output = execFileSync(
    "npm",
    ["pack", "--json", "--ignore-scripts", "--pack-destination", destination],
    { cwd: packageRoot, encoding: "utf8" },
  );
  const [packed] = JSON.parse(output) as readonly { readonly filename: string }[];

  return join(destination, packed.filename);
}

/** Lists the files that `npm pack` would put into the package, without packing it. */
export function listPackedFiles(packageRoot: string): string[] {
  const output = execFileSync("npm", ["pack", "--json", "--dry-run", "--ignore-scripts"], {
    cwd: packageRoot,
    encoding: "utf8",
  });
  const [packed] = JSON.parse(output) as readonly {
    readonly files: readonly { readonly path: string }[];
  }[];

  return packed.files.map((file) => file.path);
}

/**
 * Unpacks a tarball into `<nodeModules>/<name>`, the way a package manager
 * installs it. The package's own dependencies are found where Node looks for
 * them, up the directory tree.
 */
export async function installTarball(
  tarball: string,
  nodeModules: string,
  name: string,
): Promise<string> {
  const target = join(nodeModules, name);
  await mkdir(target, { recursive: true });
  execFileSync("tar", ["-xzf", tarball, "-C", target, "--strip-components=1"]);

  return target;
}
