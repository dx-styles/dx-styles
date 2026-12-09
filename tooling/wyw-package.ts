/**
 * Tasks for `packages/wyw`, the `@dx-styles/wyw` package.
 *
 * dx-styles ships in two packages of one version: `dx-styles`, the root of this
 * repository, holds what an application runs, and `@dx-styles/wyw` holds the
 * WyW processors, which only the build runs. Changesets versions and publishes
 * the root package alone (a `workspaces` field would hide it), so this script
 * keeps the second package in step with it:
 *
 * - `build`: completes the build of `tsconfig.wyw.json`, which compiles the
 *   processors into `packages/wyw`, with the files that tsc does not emit.
 * - `sync-version`: gives `packages/wyw` the version of the root package, and
 *   asks for that same version of `dx-styles` as its peer dependency.
 * - `publish`: publishes `packages/wyw` unless its version is on npm already.
 */
import { spawnSync } from "node:child_process";
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

interface PackageJson {
  name: string;
  version: string;
  peerDependencies?: Record<string, string>;
}

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const packageRoot = join(repositoryRoot, "packages", "wyw");

async function readPackageJson(directory: string): Promise<PackageJson> {
  return JSON.parse(
    await readFile(join(directory, "package.json"), "utf8"),
  ) as PackageJson;
}

async function build(): Promise<void> {
  const processorsDirectory = join(repositoryRoot, "processors");
  const manifests = (await readdir(processorsDirectory)).filter((file) =>
    file.endsWith(".manifest.json"),
  );

  await mkdir(join(packageRoot, "processors"), { recursive: true });
  await Promise.all(
    manifests.map((file) =>
      copyFile(
        join(processorsDirectory, file),
        join(packageRoot, "processors", file),
      ),
    ),
  );
}

async function syncVersion(): Promise<void> {
  const { name, version } = await readPackageJson(repositoryRoot);
  const packageJsonPath = join(packageRoot, "package.json");
  const packageJson = await readPackageJson(packageRoot);

  packageJson.version = version;
  packageJson.peerDependencies = {
    ...packageJson.peerDependencies,
    [name]: version,
  };
  await writeFile(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);
}

async function publish(): Promise<void> {
  const root = await readPackageJson(repositoryRoot);
  const { name, version } = await readPackageJson(packageRoot);

  if (version !== root.version) {
    throw new Error(
      `${name} is at ${version} and ${root.name} at ${root.version}: run \`bun tooling/wyw-package.ts sync-version\`.`,
    );
  }

  const published = spawnSync(
    "npm",
    ["view", `${name}@${version}`, "version"],
    {
      encoding: "utf8",
    },
  );
  if (published.status === 0 && published.stdout.trim() === version) {
    console.log(`${name}@${version} is on npm already.`);
    return;
  }

  const result = spawnSync("npm", ["publish"], {
    cwd: packageRoot,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    throw new Error(`npm publish of ${name}@${version} failed.`);
  }
}

const tasks: Record<string, () => Promise<void>> = {
  build,
  publish,
  "sync-version": syncVersion,
};

const task = tasks[process.argv[2] ?? ""];
if (task === undefined) {
  throw new Error(
    `Usage: bun tooling/wyw-package.ts ${Object.keys(tasks).join(" | ")}`,
  );
}

await task();
