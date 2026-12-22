/**
 * The cost of the default salt's lookup, measured on this checkout. No
 * threshold, not run in CI: `bun run build:wyw && node tooling/salt-lookup-cost.ts`,
 * on a machine with no other heavy run. The runtime is part of every number:
 * the lookup takes about three times longer on Node than on Bun.
 *
 * It writes two scenes under `.tmp/salt-lookup-cost/`, of the size and depth of
 * the earlier measurement: 43 style modules three folders below their package
 * (81 processor calls), and 2,043 four folders below (7,041 calls). On each it
 * measures, in process, with the compiled `processors/default-salt.js` and
 * `processors/package-walk.js`, each fresh copy of them starting from empty caches:
 *
 * - one module with nothing cached (walk, package.json read, path, slug function), and one cached;
 * - one lookup per processor call of the scene's sources, in module order, from empty caches;
 * - an estimate of the time inside the lookup per build: WyW makes each processor twice in a
 *   build (preeval and collect), so N = 2 x the calls, priced as a first pass from empty caches
 *   plus a second pass of cached calls. It is N calls times the in-process price of a call, not
 *   a time measured inside a build.
 *
 * It also times Vite library builds of both scenes with the default salt and with an explicit
 * slug, in alternating rounds. The numbers go to the console and, with the `git hash-object` of
 * the two measured sources, to `.tmp/salt-lookup-cost/result.txt`.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import wyw from "@wyw-in-js/vite";
import { build } from "vite";

const checkout = fileURLToPath(new URL("..", import.meta.url));
const root = join(checkout, ".tmp", "salt-lookup-cost");

interface Scene {
  readonly name: string;
  readonly modules: number;
  /** The folders between a module and its package's folder, the module's own included. */
  readonly folders: readonly string[];
  readonly css: number;
  readonly recipes: number;
}

const scenes: readonly Scene[] = [
  { css: 45, folders: ["src", "components"], modules: 43, name: "market", recipes: 34 },
  { css: 7005, folders: ["src", "features", "catalog"], modules: 2043, name: "app", recipes: 34 },
];

interface WrittenScene {
  readonly dir: string;
  readonly files: readonly string[];
  /** The processor calls of each file, in file order. */
  readonly callsPerFile: readonly number[];
  readonly calls: number;
}

function writeScene(scene: Scene): WrittenScene {
  const dir = join(root, scene.name);
  rmSync(dir, { force: true, recursive: true });
  const moduleDir = join(dir, ...scene.folders);
  mkdirSync(moduleDir, { recursive: true });
  mkdirSync(join(dir, "node_modules"), { recursive: true });
  symlinkSync(checkout, join(dir, "node_modules", "dx-styles"), "junction");
  writeFileSync(join(dir, "package.json"), `${JSON.stringify({ name: `salt-${scene.name}`, type: "module" })}\n`);

  // The token contract and its theme in the first module, the other calls round-robin.
  const bodies: string[][] = Array.from({ length: scene.modules }, () => []);
  bodies[0].push(`export const tokens = createTokenContract({ brand: null }, { prefix: "s" });`);
  bodies[0].push(`export const theme = createTheme(tokens, { brand: "red" });`);
  for (let i = 0; i < scene.css + scene.recipes; i++) {
    const call = i < scene.css ? `css({ color: "rgb(${i % 256}, 0, 0)" })` : `recipe({ base: { color: "green" }, variants: { tone: { brand: { color: "teal" } } } })`;
    bodies[i % scene.modules].push(`export const s${i} = ${call};`);
  }
  const files = bodies.map((body, index) => {
    const file = join(moduleDir, `m${index}.styles.ts`);
    writeFileSync(file, `import { createTheme, createTokenContract, css, recipe } from "dx-styles";\n\n${body.join("\n")}\n`);
    return file;
  });
  writeFileSync(join(dir, "index.ts"), files.map((_file, index) => `export * as m${index} from "./${scene.folders.join("/")}/m${index}.styles";`).join("\n"));
  const callsPerFile = bodies.map((body) => body.length);
  return { callsPerFile, calls: callsPerFile.reduce((sum, count) => sum + count, 0), dir, files };
}

type WithDefaultSalt = (options: Record<string, unknown>, context: unknown) => { classNameSlug?: unknown };

let copies = 0;
/** A fresh copy of the compiled salt and walk modules: its caches start empty. */
async function freshSalt(): Promise<WithDefaultSalt> {
  const dir = join(root, "fresh", String(copies++));
  mkdirSync(dir, { recursive: true });
  for (const file of ["default-salt.js", "package-walk.js"]) copyFileSync(join(checkout, "processors", file), join(dir, file));
  const module = (await import(pathToFileURL(join(dir, "default-salt.js")).href)) as { withDefaultSalt: WithDefaultSalt };
  return module.withDefaultSalt;
}

type Slug = (hash: string, title: string, vars: { index: number }) => string;

function lookUp(withDefaultSalt: WithDefaultSalt, filename: string, index: number): string {
  const options = withDefaultSalt({ displayName: true }, { filename });
  return (options.classNameSlug as Slug)("", "s", { index });
}

const now = () => performance.now();

function summary(values: number[]): string {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return `median ${at(0.5).toFixed(4)}, p10 ${at(0.1).toFixed(4)}, p90 ${at(0.9).toFixed(4)}, mean ${mean.toFixed(4)}`;
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

async function inProcess(scene: Scene, written: WrittenScene, out: string[]): Promise<void> {
  const uncached: number[] = [];
  for (let i = 0; i < 200; i++) {
    const salt = await freshSalt();
    const file = written.files[i % written.files.length];
    const start = now();
    lookUp(salt, file, 0);
    uncached.push(now() - start);
  }
  const warm = await freshSalt();
  lookUp(warm, written.files[0], 0);
  const cached: number[] = [];
  for (let i = 0; i < 20_000; i++) {
    const start = now();
    lookUp(warm, written.files[0], i);
    cached.push(now() - start);
  }
  const firstPass: number[] = [];
  for (let round = 0; round < 50; round++) {
    const salt = await freshSalt();
    const start = now();
    written.files.forEach((file, index) => {
      for (let call = 0; call < written.callsPerFile[index]; call++) lookUp(salt, file, call);
    });
    firstPass.push(now() - start);
  }
  const lookups = 2 * written.calls;
  const estimate = median(firstPass) + written.calls * median(cached);
  out.push(
    `## ${scene.name} scene: ${scene.modules} style modules, ${scene.folders.length + 1} folders walked from a module to its package, ${written.calls} processor calls in its sources`,
    `per module, nothing cached (walk + package.json read + path + slug function), 200 calls: ${summary(uncached)}`,
    `per call, cached, 20000 calls: ${summary(cached)}`,
    `first pass, one lookup per processor call in module order from empty caches, 50 rounds: ${summary(firstPass)}`,
    `N = 2 x ${written.calls} calls = ${lookups} lookups per build; N calls x the in-process price of a call, first pass from empty caches, second with the cache: ${estimate.toFixed(3)} ms`,
  );
}

async function viteBuild(written: WrittenScene, salt: "default" | "explicit"): Promise<number> {
  rmSync(join(written.dir, "dist"), { force: true, recursive: true });
  const start = now();
  await build({
    build: { emptyOutDir: true, lib: { entry: join(written.dir, "index.ts"), fileName: "index", formats: ["es"] }, minify: false, outDir: join(written.dir, "dist") },
    configFile: false,
    logLevel: "silent",
    plugins: [wyw({ configFile: false, displayName: true, ...(salt === "explicit" ? { classNameSlug: "[title]_[hash]" } : {}) })],
    root: written.dir,
  });
  return now() - start;
}

async function builds(scene: Scene, written: WrittenScene, out: string[]): Promise<void> {
  const rounds = scene.modules > 100 ? 3 : 7;
  await viteBuild(written, "default");
  await viteBuild(written, "explicit");
  const times = { default: [] as number[], explicit: [] as number[] };
  for (let round = 0; round < rounds; round++) {
    const order: ("default" | "explicit")[] = round % 2 === 0 ? ["default", "explicit"] : ["explicit", "default"];
    for (const salt of order) times[salt].push(await viteBuild(written, salt));
  }
  const line = (label: string, values: number[]) => `${label}: ${values.map((value) => value.toFixed(0)).join(", ")} (median ${median(values).toFixed(0)})`;
  out.push(
    `Vite library builds, ${rounds} alternating rounds after one warm-up build per variant, wall ms:`,
    line("default salt", times.default),
    line("explicit classNameSlug", times.explicit),
  );
}

const hashes = ["processors/default-salt.ts", "processors/package-walk.ts"].map(
  (file) => `${file} ${execFileSync("git", ["hash-object", file], { cwd: checkout, encoding: "utf8" }).trim()}`,
);
if (!existsSync(join(checkout, "processors", "default-salt.js"))) throw new Error("run bun run build:wyw first");
rmSync(join(root, "fresh"), { force: true, recursive: true });
const out = [`# The default salt's lookup (${process.versions.bun === undefined ? `node ${process.version}` : `bun ${process.versions.bun}`}, ${new Date().toISOString()}); times in milliseconds`, ...hashes.map((line) => `source: ${line}`)];
for (const scene of scenes) {
  const written = writeScene(scene);
  await inProcess(scene, written, out);
  await builds(scene, written, out);
}
mkdirSync(root, { recursive: true });
writeFileSync(join(root, "result.txt"), `${out.join("\n")}\n`);
console.log(out.join("\n"));
