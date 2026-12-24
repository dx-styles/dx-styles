import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { cp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";

import { installTarball, packPackage } from "./packed-package.ts";
import { projectRoot } from "./wyw-transform.ts";

/**
 * Builds of a kit from its sources with the checkout's WyW CLI (`-r src`) and a
 * Vite library build (root: the kit's folder), against this checkout's
 * dx-styles or the published 1.7.1 (`dx-styles-1x`).
 */

export type DxStylesCopy = "1.7.1" | "branch";
export type KitTool = "cli" | "vite";

export interface KitConfig {
  /** Takes dx-styles into the bundle of a Vite build, as an application does; a kit leaves it out. */
  readonly bundlesDxStyles?: boolean;
  /** WyW's classNameSlug; unset leaves the default salt on. */
  readonly classNameSlug?: string;
  readonly displayName: boolean;
  readonly dxStyles: Readonly<Record<string, unknown>>;
  /** Whether the build writes metadata files. Unset, the CLI writes them and Vite does not. */
  readonly outputMetadata?: boolean;
}

/** The explicit slug that reproduces WyW's unsalted names. */
export const explicitSlug = (displayName: boolean) => (displayName ? "[title]_[hash]" : "[hash]");

const branchCopies = new Map<string, Promise<string>>();

/**
 * This checkout's dx-styles, packed and unpacked into `<workRoot>/branch/node_modules`
 * as an install puts it; its own dependencies resolve from the checkout's.
 */
export function branchCopy(workRoot: string): Promise<string> {
  let copy = branchCopies.get(workRoot);

  if (copy === undefined) {
    copy = (async () => {
      const modules = join(workRoot, "branch/node_modules");
      await rm(join(workRoot, "branch"), { force: true, recursive: true });
      await mkdir(modules, { recursive: true });
      const tarball = packPackage(projectRoot, join(workRoot, "branch"));
      return installTarball(tarball, modules, "dx-styles");
    })();
    branchCopies.set(workRoot, copy);
  }

  return copy;
}

async function dxStylesTarget(copy: DxStylesCopy, workRoot: string): Promise<string> {
  return copy === "branch" ? branchCopy(workRoot) : join(projectRoot, "node_modules/dx-styles-1x");
}

/**
 * Copies a kit's sources into `dir`, with a `node_modules/dx-styles` link to
 * the copy it builds against. `transformSource` may edit each source file.
 */
export async function prepareKit(
  source: string,
  dir: string,
  copy: DxStylesCopy,
  workRoot: string,
  transformSource: (file: string, text: string) => string = (_file, text) => text,
): Promise<void> {
  await rm(dir, { force: true, recursive: true });
  await cp(source, dir, { recursive: true });

  for (const file of listFiles(join(dir, "src"))) {
    const path = join(dir, "src", file);
    const text = readFileSync(path, "utf8");
    const changed = transformSource(file, text);
    if (changed !== text) {
      await writeFile(path, changed);
    }
  }

  await mkdir(join(dir, "node_modules"), { recursive: true });
  await symlink(await dxStylesTarget(copy, workRoot), join(dir, "node_modules/dx-styles"), "junction");
}

export function listFiles(dir: string): string[] {
  const files: string[] = [];
  const walk = (current: string) => {
    for (const entry of readdirSync(current).sort()) {
      const path = join(current, entry);
      if (statSync(path).isDirectory()) {
        walk(path);
      } else {
        files.push(relative(dir, path));
      }
    }
  };

  if (existsSync(dir)) {
    walk(dir);
  }

  return files;
}

function configSource(config: KitConfig): string {
  return `module.exports = ${JSON.stringify(
    {
      displayName: config.displayName,
      ...(config.classNameSlug === undefined ? {} : { classNameSlug: config.classNameSlug }),
      outputMetadata: config.outputMetadata,
      processors: { dxStyles: config.dxStyles },
    },
    null,
    2,
  )};\n`;
}

const VITE_CONFIG = `import { createRequire } from "node:module";
import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

const options = createRequire(import.meta.url)(process.env.KIT_WYW_CONFIG);
export default defineConfig({
  logLevel: "warn",
  plugins: [wyw({ ...options, prefixer: false })],
  build: {
    outDir: process.env.KIT_OUT,
    emptyOutDir: true,
    minify: false,
    cssMinify: false,
    lib: { entry: "src/index.ts", formats: ["es"], fileName: "index", cssFileName: "style" },
    rollupOptions: { external: process.env.KIT_BUNDLES_DX_STYLES === "true" ? [] : [/^dx-styles/] },
  },
});
`;

/** Builds a prepared kit and returns its output files by path, with the kit's folder written `<kit>`. */
export async function buildKit(dir: string, tool: KitTool, config: KitConfig, out: string): Promise<Record<string, string>> {
  const configFile = join(dir, `wyw.${tool}.config.cjs`);
  await writeFile(configFile, configSource(config));
  await rm(out, { force: true, recursive: true });

  const result =
    tool === "cli"
      ? spawnSync(
          join(projectRoot, "node_modules/.bin/wyw-in-js"),
          ["-c", configFile, "-r", "src", "-o", out, "-i", out, "-t", "-m", "esnext", "--no-prefixer", ...(config.outputMetadata === false ? [] : ["--output-metadata"]), "src/**/*.ts"],
          { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
        )
      : await (async () => {
          const viteConfig = join(dir, "vite.kit.config.mjs");
          await writeFile(viteConfig, VITE_CONFIG);
          return spawnSync(
            "node",
            [join(projectRoot, "node_modules/vite/bin/vite.js"), "build", "--config", viteConfig],
            {
              cwd: dir,
              encoding: "utf8",
              env: {
                ...process.env,
                KIT_BUNDLES_DX_STYLES: String(config.bundlesDxStyles ?? false),
                KIT_OUT: out,
                KIT_WYW_CONFIG: configFile,
              },
              maxBuffer: 64 * 1024 * 1024,
            },
          );
        })();

  if (result.status !== 0) {
    throw new Error(`The ${tool} build of ${dir} failed:\n${result.stdout}\n${result.stderr}`);
  }

  return Object.fromEntries(
    listFiles(out).map((file) => [file, readFileSync(join(out, file), "utf8").replaceAll(dir, "<kit>")]),
  );
}

/** The CSS files of a build, joined. */
export const cssOf = (files: Readonly<Record<string, string>>) =>
  Object.entries(files)
    .filter(([file]) => file.endsWith(".css"))
    .map(([, text]) => text)
    .join("\n");

/** Takes the declarations for the styling manifest, which 1.7.1 does not write, out of a metadata file. */
export function withoutDeclarations(file: string, text: string): string {
  return file.endsWith(".wyw-in-js.json")
    ? `${JSON.stringify(
        JSON.parse(text, (key, value: unknown) =>
          key === "artifacts"
            ? (value as [string, unknown][]).filter(([name]) => name !== "dx-styles:manifest")
            : value,
        ),
        null,
        2,
      )}\n`
    : text;
}
