import { spawnSync } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { buildKit, type KitConfig } from "./kit-builds.ts";
import { runTypeScript, type TypeScriptVersion } from "./typescript-versions.ts";

/**
 * A kit and an application on two copies of dx-styles: the kit is built and
 * typed with its own copy, and the application installs the kit with that copy
 * nested in it, as a package manager does for two versions.
 */

export interface Package {
  /** The folder of the dx-styles that the package builds with. */
  readonly dxStyles: string;
  /** The version that the copy gets: TypeScript takes two copies of one version for one package. */
  readonly dxStylesVersion?: string;
  /** The text of `src/index.ts`. */
  readonly source: string;
}

const kitConfig: KitConfig = { displayName: true, dxStyles: {} };

const tsconfig = (compilerOptions: Readonly<Record<string, unknown>>) =>
  JSON.stringify({
    compilerOptions: {
      lib: ["ES2022", "DOM"],
      module: "ESNext",
      moduleResolution: "Bundler",
      skipLibCheck: false,
      strict: true,
      target: "ES2022",
      types: [],
      ...compilerOptions,
    },
    files: ["src/index.ts"],
  });

async function writePackage(dir: string, pack: Package): Promise<void> {
  await rm(dir, { force: true, recursive: true });
  await mkdir(join(dir, "src"), { recursive: true });
  await writeFile(join(dir, "src/index.ts"), pack.source);
  await cp(pack.dxStyles, join(dir, "node_modules/dx-styles"), {
    dereference: true,
    recursive: true,
  });

  if (pack.dxStylesVersion !== undefined) {
    const manifest = join(dir, "node_modules/dx-styles/package.json");
    const fields = JSON.parse(await readFile(manifest, "utf8")) as Record<string, unknown>;
    await writeFile(manifest, JSON.stringify({ ...fields, version: pack.dxStylesVersion }));
  }
}

/** Builds the kit `acme-kit` into `<dir>`, a folder that installs as the package. */
export async function buildLibrary(dir: string, kit: Package): Promise<void> {
  await writePackage(dir, kit);
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({
      exports: { ".": { default: "./dist/index.js", types: "./types/index.d.ts" } },
      name: "acme-kit",
      type: "module",
      version: "1.0.0",
    }),
  );
  await writeFile(
    join(dir, "tsconfig.json"),
    tsconfig({ declaration: true, emitDeclarationOnly: true, outDir: "types", rootDir: "src" }),
  );
  await buildKit(dir, "vite", kitConfig, join(dir, "dist"));

  const { output, status } = runTypeScript("6.0", ["-p", "tsconfig.json"], dir);
  if (status !== 0) {
    throw new Error(`The declarations of the kit failed:\n${output}`);
  }
}

/** Writes an application into `dir`, with the kit of `kitDir` and its nested copy installed. */
export async function writeApplication(
  dir: string,
  application: Package,
  kitDir: string,
): Promise<void> {
  await writePackage(dir, application);
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({ name: "acme-app", private: true, type: "module" }),
  );
  await writeFile(join(dir, "tsconfig.json"), tsconfig({ noEmit: true }));
  await cp(kitDir, join(dir, "node_modules/acme-kit"), { recursive: true });
}

export interface BuiltApplication {
  readonly css: string;
  /** The exports of the built module, read in Node. */
  readonly exports: Readonly<Record<string, unknown>>;
}

export async function buildApplication(dir: string): Promise<BuiltApplication> {
  const files = await buildKit(
    dir,
    "vite",
    { ...kitConfig, bundlesDxStyles: true },
    join(dir, "dist"),
  );
  const entry = pathToFileURL(join(dir, "dist/index.js")).href;
  const { status, stderr, stdout } = spawnSync(
    "node",
    [
      "--input-type=module",
      "--eval",
      `console.log(JSON.stringify({ ...(await import(${JSON.stringify(entry)})) }));`,
    ],
    { cwd: dir, encoding: "utf8" },
  );
  if (status !== 0) {
    throw new Error(`The built application failed:\n${stderr}`);
  }

  return {
    css: Object.keys(files)
      .filter((file) => file.endsWith(".css"))
      .map((file) => files[file])
      .join("\n"),
    exports: JSON.parse(stdout) as Record<string, unknown>,
  };
}

/** The type errors of an application. */
export const typeErrors = (dir: string, version: TypeScriptVersion) =>
  runTypeScript(version, ["--pretty", "false", "-p", "tsconfig.json"], dir).errors;
