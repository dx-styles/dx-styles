import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { join } from "node:path";

import { packPackage } from "./packed-package.ts";
import { projectRoot } from "./wyw-transform.ts";

/**
 * Kits packed with ESM-only `exports`, installed under npm and pnpm layouts,
 * for the cases of `cascade.after` and of the default salt. Every install keeps
 * its caches and stores under `.tmp/`.
 */

export const SCOPE = "@kits";
export const scoped = (short: string) => `${SCOPE}/${short}`;

export interface KitDefinition {
  readonly short: string;
  readonly version?: string;
  /** The raw `"dx-styles"` value of its package.json; absent when undefined. */
  readonly field?: unknown;
  readonly peers?: readonly (readonly [string, string])[];
  readonly dependencies?: Readonly<Record<string, string>>;
}

export const WYW_PACKAGES = ["processor-utils", "shared", "transform"] as const;

/** The version of each `@wyw-in-js/*` package that the checkout's own node_modules holds. */
export function rootWywVersions(): Record<string, string> {
  return Object.fromEntries(
    WYW_PACKAGES.map((name) => {
      const manifest = join(projectRoot, "node_modules/@wyw-in-js", name, "package.json");
      return [`@wyw-in-js/${name}`, (JSON.parse(readFileSync(manifest, "utf8")) as { version: string }).version];
    }),
  );
}

export function run(command: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv = {}): string {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
    maxBuffer: 64 * 1024 * 1024,
  });

  if (result.status !== 0) {
    throw new Error(
      `${[command, ...args].join(" ")} failed in ${cwd} (${String(result.status ?? result.signal)}):\n${result.stdout}\n${result.stderr}`,
    );
  }

  return result.stdout;
}

/** Writes a kit's package.json and an ESM entry, and packs it into `tarballs`. */
export async function packKit(workRoot: string, kit: KitDefinition, tarballs: string): Promise<string> {
  const dir = join(workRoot, "sources", `${kit.short}-${kit.version ?? "1.0.0"}`);
  await rm(dir, { force: true, recursive: true });
  await mkdir(join(dir, "dist"), { recursive: true });
  const manifest: Record<string, unknown> = {
    name: scoped(kit.short),
    version: kit.version ?? "1.0.0",
    type: "module",
    // ESM only, with no "require" or "default" condition.
    exports: { ".": { import: "./dist/index.js" } },
    files: ["dist"],
    sideEffects: ["**/*.css"],
    ...(kit.dependencies === undefined ? {} : { dependencies: kit.dependencies }),
    ...(kit.peers === undefined
      ? {}
      : { peerDependencies: Object.fromEntries(kit.peers.map(([short, range]) => [scoped(short), range])) }),
  };

  if (kit.field !== undefined) {
    manifest["dx-styles"] = kit.field;
  }

  await writeFile(join(dir, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  await writeFile(join(dir, "dist/index.js"), `export const kit = ${JSON.stringify(kit.short)};\n`);
  await mkdir(tarballs, { recursive: true });

  return packPackage(dir, tarballs);
}

/** Packs this checkout's built dx-styles. */
export async function packDxStyles(tarballs: string): Promise<string> {
  await mkdir(tarballs, { recursive: true });
  return packPackage(projectRoot, tarballs);
}

/**
 * A read-only package server on 127.0.0.1 for the kits' scope, made from their
 * tarballs, so that pnpm installs a peer of a peer by its range as it does from
 * a registry. Each set of versions has its URL prefix.
 */
export async function serveKits(
  tarballs: string,
  sets: Readonly<Record<string, (name: string, version: string) => boolean>>,
): Promise<{ readonly close: () => Promise<void>; readonly url: (set: string) => string }> {
  interface PackedVersion {
    readonly file: string;
    readonly integrity: string;
    readonly manifest: Record<string, unknown>;
    readonly shasum: string;
  }
  const packages = new Map<string, Map<string, PackedVersion>>();

  for (const file of readdirSync(tarballs).filter((entry) => entry.endsWith(".tgz") && entry.startsWith("kits-"))) {
    const bytes = readFileSync(join(tarballs, file));
    const manifest = JSON.parse(
      run("tar", ["-xzOf", join(tarballs, file), "package/package.json"], tarballs),
    ) as Record<string, unknown> & { name: string; version: string };
    const versions = packages.get(manifest.name) ?? new Map<string, PackedVersion>();
    versions.set(manifest.version, {
      file,
      integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}`,
      manifest,
      shasum: createHash("sha1").update(bytes).digest("hex"),
    });
    packages.set(manifest.name, versions);
  }

  const server: Server = createServer((request, response) => {
    const url = decodeURIComponent(request.url ?? "/");
    const match = /^\/([\w-]+)\/(.*)$/u.exec(url);
    const allow = match === null ? undefined : sets[match[1]];

    if (match === null || allow === undefined) {
      response.writeHead(404).end();
      return;
    }

    const [, set, rest] = match;

    if (rest.startsWith("-/tarballs/")) {
      const file = join(tarballs, rest.slice("-/tarballs/".length));
      if (!existsSync(file)) {
        response.writeHead(404).end();
        return;
      }

      const bytes = readFileSync(file);
      response.writeHead(200, { "content-length": bytes.length, "content-type": "application/octet-stream" }).end(bytes);
      return;
    }

    const versions = [...(packages.get(rest)?.entries() ?? [])].filter(([version]) => allow(rest, version));
    if (versions.length === 0) {
      response.writeHead(404, { "content-type": "application/json" }).end('{"error":"not found"}');
      return;
    }

    const address = server.address();
    const port = typeof address === "object" && address !== null ? address.port : 0;
    const base = `http://127.0.0.1:${port}/${set}/-/tarballs/`;
    versions.sort(([left], [right]) => left.localeCompare(right, undefined, { numeric: true }));
    response.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        "dist-tags": { latest: versions[versions.length - 1][0] },
        name: rest,
        time: Object.fromEntries(versions.map(([version]) => [version, "2026-01-01T00:00:00.000Z"])),
        versions: Object.fromEntries(
          versions.map(([version, entry]) => [
            version,
            {
              ...entry.manifest,
              _id: `${rest}@${version}`,
              dist: { integrity: entry.integrity, shasum: entry.shasum, tarball: `${base}${entry.file}` },
            },
          ]),
        ),
      }),
    );
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;

  return {
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      }),
    url: (set) => `http://127.0.0.1:${port}/${set}/`,
  };
}

export type Layout = "npm" | "pnpm" | "pnpm-strict";

export interface LayoutInstall {
  /** Kit names to install, each `short` with its tarball or its registry range. */
  readonly devDependencies: Readonly<Record<string, { readonly range: string; readonly tarball: string }>>;
  readonly dir: string;
  readonly dxStylesTarball: string;
  readonly layout: Layout;
  /** More keys of the project's package.json: its name, its peers. */
  readonly manifest?: Readonly<Record<string, unknown>>;
  /** Versions of kits that npm pins through overrides, `short` → tarball. */
  readonly npmOverrides?: Readonly<Record<string, string>>;
  /** The registry URL of the kits' scope, for pnpm. */
  readonly registry?: string;
  readonly workRoot: string;
}

/**
 * Installs a project of packed kits with npm or pnpm. Every `@wyw-in-js/*`
 * package that the layout installs as a dependency of dx-styles is pinned to
 * the version of the checkout's own node_modules, so one build never mixes two
 * versions of WyW.
 */
export async function installLayout(install: LayoutInstall): Promise<void> {
  const pins = rootWywVersions();
  const { dir, layout } = install;
  await rm(dir, { force: true, recursive: true });
  await mkdir(dir, { recursive: true });
  const devDependencies = Object.fromEntries(
    Object.entries(install.devDependencies).map(([short, { range, tarball }]) => [
      scoped(short),
      layout === "npm" ? `file:${tarball}` : range,
    ]),
  );
  const manifest: Record<string, unknown> = {
    name: "kit-layout",
    private: true,
    type: "module",
    ...install.manifest,
    dependencies: { "dx-styles": `file:${install.dxStylesTarball}` },
    devDependencies,
  };

  if (layout === "npm") {
    manifest.overrides = {
      ...pins,
      ...Object.fromEntries(
        Object.entries(install.npmOverrides ?? {}).map(([short, tarball]) => [scoped(short), `file:${tarball}`]),
      ),
    };
  } else {
    manifest.pnpm = { overrides: pins };
    await writeFile(
      join(dir, ".npmrc"),
      [
        `${SCOPE}:registry=${install.registry ?? ""}`,
        "auto-install-peers=true",
        `store-dir=${join(install.workRoot, "pnpm-store")}`,
        ...(layout === "pnpm-strict" ? ["hoist=false", "public-hoist-pattern="] : []),
        "",
      ].join("\n"),
    );
  }

  await writeFile(join(dir, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);

  // Asynchronous: the package server of the kits runs in this process.
  if (layout === "npm") {
    await runChecked("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--cache", join(install.workRoot, "npm-cache")], dir);
  } else {
    await runChecked(join(projectRoot, "node_modules/.bin/pnpm"), ["install", "--ignore-scripts", "--reporter=append-only"], dir, {
      npm_config_cache: join(install.workRoot, "npm-cache"),
    });
  }
}

/** The `@wyw-in-js/*` versions that a layout's dx-styles resolves, for the report. */
export function layoutWywVersions(dir: string): Record<string, string> {
  const dxStyles = join(dir, "node_modules/dx-styles");
  return Object.fromEntries(
    WYW_PACKAGES.filter((name) => name !== "transform").map((name) => {
      const manifest = run(
        process.execPath,
        ["-e", `process.stdout.write(require.resolve(${JSON.stringify(`@wyw-in-js/${name}/package.json`)}, { paths: [${JSON.stringify(dxStyles)}] }))`],
        dir,
      );
      return [`@wyw-in-js/${name}`, (JSON.parse(readFileSync(manifest, "utf8")) as { version: string }).version];
    }),
  );
}

/** A fresh folder of a case whose node_modules links to an installed layout. */
export async function caseFolder(
  dir: string,
  layoutDir: string,
  files: Readonly<Record<string, string>>,
): Promise<void> {
  await rm(dir, { force: true, recursive: true });
  await mkdir(dir, { recursive: true });
  await symlink(join(layoutDir, "node_modules"), join(dir, "node_modules"), "junction");

  for (const [file, text] of Object.entries(files)) {
    await mkdir(join(dir, file, ".."), { recursive: true });
    await writeFile(join(dir, file), text);
  }
}

/** Runs the checkout's WyW CLI over the style modules of a folder; the CSS or the dx-styles error. */
export function runWywCli(dir: string, sourceRoot = "src"): { readonly css?: string; readonly error?: string } {
  const result = spawnSync(
    join(projectRoot, "node_modules/.bin/wyw-in-js"),
    ["-c", "wyw.config.cjs", "-r", sourceRoot, "-o", "out", "-i", "out", "-t", "-m", "esnext", "--no-prefixer", `${sourceRoot}/**/*.ts`],
    { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const output = `${result.stdout}\n${result.stderr}`;

  if (result.status !== 0) {
    const message = [...output.matchAll(/dx-styles: [^\n]*/gu)].map((match) => match[0]).find((text) => !text.includes("${"));
    return { error: message ?? output.split("\n").filter(Boolean).slice(-3).join(" | ") };
  }

  const out = join(dir, "out");
  const css = existsSync(out)
    ? readdirSync(out, { recursive: true })
        .map(String)
        .filter((file) => file.endsWith(".css"))
        .sort()
        .map((file) => readFileSync(join(out, file), "utf8"))
        .join("\n")
    : "";

  return { css };
}

/** Runs a command without blocking this process; fails with its output when it fails. */
export function runChecked(
  command: string,
  args: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env } });
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.on("close", (status) => {
      if (status === 0) {
        resolve(output);
      } else {
        reject(new Error(`${[command, ...args].join(" ")} failed in ${cwd} (${String(status)}):\n${output}`));
      }
    });
  });
}
