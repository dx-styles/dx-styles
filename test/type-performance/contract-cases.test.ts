import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readdirSync, statSync } from "node:fs";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { transform } from "esbuild";

import { createTokenContract } from "../../src/index.ts";
import { branchCopy } from "../kit-builds.ts";
import {
  runTypeScript,
  typeScriptVersionNames,
  type TypeScriptVersion,
} from "../typescript-versions.ts";
import { projectRoot } from "../wyw-transform.ts";
import {
  createBlocksCase,
  createExtensionsCase,
  createFlatCase,
  createNestedCase,
  createPackageCase,
  type GeneratedCase,
} from "./contract-cases.ts";

/**
 * What the types of token contracts and of parts cost to check at the size of a
 * large kit.
 *
 * Each case is checked at a size and at its double with every supported
 * TypeScript: the library itself, and an application against the library's
 * emitted declarations. A case fails when its fastest check of three takes more
 * than 2.5 times longer at the double size, three times in a row, when TypeScript
 * gives up on a type (TS2589, TS2590), or when the library makes more type
 * instantiations than its ceiling. Two contracts of 10,000 leaves are measured
 * once, with no budget.
 *
 * The results go to `.tmp/type-performance/results.json` and to the console,
 * with the sizes of the declarations and of the published contract object.
 *
 * Run it with `bun run test:type-performance`, which builds the package first. `SHARD=1/3` checks
 * the first case of every three, as the parallel jobs of the CI do.
 */

const workRoot = join(projectRoot, ".tmp/type-performance");
const RUNS = 3;
const MAX_GROWTH = 2.5;
/**
 * How often a growth over the limit is measured, each time at both sizes anew. A
 * load on the computer that hits only the double size makes one of them look so;
 * a type whose cost grows too fast makes all of them.
 */
const GROWTH_ATTEMPTS = 3;
/** Below this, a check is start-up noise, and its growth says nothing. */
const MIN_COMPARED_SECONDS = 0.1;

type Ceilings = Readonly<Record<TypeScriptVersion, number>>;

interface PerformanceCase {
  /**
   * The most instantiations at the first size: at most 1.5 times what the case
   * takes, rounded up to 10,000. A new call in its sources needs new ceilings.
   */
  readonly ceilings?: Ceilings;
  readonly generate: (size: number) => GeneratedCase;
  readonly name: string;
  readonly sizes: readonly number[];
}

const allCases: readonly PerformanceCase[] = [
  {
    ceilings: { "5.8": 1_710_000, "6.0": 1_500_000, "7.0": 1_500_000, "7.1": 1_510_000 },
    generate: createFlatCase,
    name: "a contract without groups",
    sizes: [2600, 5200],
  },
  {
    ceilings: { "5.8": 2_570_000, "6.0": 2_200_000, "7.0": 2_210_000, "7.1": 2_210_000 },
    generate: createNestedCase,
    name: "a nested contract",
    sizes: [84, 168],
  },
  {
    ceilings: { "5.8": 540_000, "6.0": 480_000, "7.0": 530_000, "7.1": 530_000 },
    generate: (size) => createPackageCase(size, false),
    name: "a package of contracts",
    sizes: [85, 170],
  },
  {
    ceilings: { "5.8": 590_000, "6.0": 540_000, "7.0": 680_000, "7.1": 680_000 },
    generate: (size) => createPackageCase(size, true),
    name: "a package whose defaults refer to a global contract",
    sizes: [85, 170],
  },
  {
    ceilings: { "5.8": 40_000, "6.0": 40_000, "7.0": 50_000, "7.1": 50_000 },
    generate: createBlocksCase,
    name: "a package of blocks",
    sizes: [90, 180],
  },
  {
    ceilings: { "5.8": 110_000, "6.0": 90_000, "7.0": 110_000, "7.1": 110_000 },
    generate: createExtensionsCase,
    name: "a package of blocks that are extended once",
    sizes: [90, 180],
  },
  { generate: createFlatCase, name: "10,000 leaves without groups", sizes: [10_000] },
  { generate: createNestedCase, name: "10,000 nested leaves", sizes: [313] },
];

/** The cases of this process: all of them, or those that `SHARD=<index>/<count>` leaves to it. */
function casesOfShard(shard: string | undefined): readonly PerformanceCase[] {
  if (shard === undefined) {
    return allCases;
  }

  const [index, count] = shard.split("/").map(Number);

  if (!Number.isInteger(index) || !Number.isInteger(count) || index < 1 || index > count) {
    throw new Error(`SHARD is <index>/<count>, from 1/<count> on, not ${JSON.stringify(shard)}.`);
  }

  return allCases.filter((_entry, position) => position % count === index - 1);
}

const cases = casesOfShard(process.env.SHARD);

interface Measure {
  readonly checkSeconds: number;
  readonly errors: readonly string[];
  readonly instantiations: number;
}

const results: Record<string, unknown>[] = [];
const folderOf = (entry: PerformanceCase, size: number) =>
  join(workRoot, `${entry.name.replaceAll(/\W+/gu, "-")}-${size}`);

async function writeCase(dir: string, generated: GeneratedCase): Promise<void> {
  const copy = await branchCopy(workRoot);
  const compilerOptions = {
    lib: ["ES2022"],
    module: "ESNext",
    moduleResolution: "Bundler",
    skipLibCheck: false,
    strict: true,
    target: "ES2022",
    types: [],
  };
  const kit = join(dir, "node_modules/acme-kit");

  await mkdir(join(kit, "src"), { recursive: true });
  await symlink(copy, join(dir, "node_modules/dx-styles"), "junction");
  await symlink(
    join(projectRoot, "node_modules/csstype"),
    join(dir, "node_modules/csstype"),
    "junction",
  );
  await writeFile(
    join(kit, "package.json"),
    JSON.stringify({ name: "acme-kit", type: "module", types: "./dist/index.d.ts", version: "1.0.0" }),
  );
  for (const [file, text] of generated.library) {
    await writeFile(join(kit, "src", file), text);
  }
  await writeFile(
    join(kit, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { ...compilerOptions, noEmit: true }, include: ["src"] }),
  );
  await writeFile(
    join(kit, "tsconfig.emit.json"),
    JSON.stringify({
      compilerOptions: {
        ...compilerOptions,
        declaration: true,
        emitDeclarationOnly: true,
        outDir: "dist",
        rootDir: "src",
      },
      include: ["src"],
    }),
  );
  await writeFile(join(dir, "app.ts"), generated.app);
  await writeFile(
    join(dir, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { ...compilerOptions, noEmit: true }, files: ["app.ts"] }),
  );
}

function readNumber(output: string, label: string): number {
  const text = new RegExp(`^${label}:\\s+(?<value>[\\d.]+)`, "mu").exec(output)?.groups?.value;

  if (text === undefined) {
    throw new Error(`The compiler printed no "${label}":\n${output}`);
  }

  return Number(text);
}

function measure(version: TypeScriptVersion, project: string, cwd: string, runs: number): Measure {
  let fastest: Measure | null = null;

  for (let run = 0; run < runs; run += 1) {
    const { errors, output } = runTypeScript(
      version,
      ["--extendedDiagnostics", "--pretty", "false", "-p", project],
      cwd,
    );
    const current = {
      checkSeconds: readNumber(output, "Check time"),
      errors,
      instantiations: readNumber(output, "Instantiations"),
    };

    if (fastest === null || current.checkSeconds < fastest.checkSeconds) {
      fastest = current;
    }
  }

  if (fastest === null) {
    throw new Error("A case needs at least one run.");
  }

  return fastest;
}

function sizeOf(dir: string): number {
  return readdirSync(dir).reduce((sum, file) => sum + statSync(join(dir, file)).size, 0);
}

/** Takes the measures of both sizes, and measures them again while their growth is over the limit. */
function expectGrowth(
  parts: readonly Measure[],
  measureAgain: () => readonly Measure[],
  subject: string,
): void {
  const attempts: string[] = [];
  let [small, large] = parts;

  while (
    large.checkSeconds >= MIN_COMPARED_SECONDS &&
    large.checkSeconds / Math.max(small.checkSeconds, MIN_COMPARED_SECONDS / 2) > MAX_GROWTH
  ) {
    attempts.push(`${small.checkSeconds} s, then ${large.checkSeconds} s at the double size`);

    if (attempts.length === GROWTH_ATTEMPTS) {
      throw new Error(
        `${subject} takes more than ${MAX_GROWTH} times longer each time: ${attempts.join("; ")}.`,
      );
    }

    [small, large] = measureAgain();
  }
}

beforeAll(async () => {
  await rm(workRoot, { force: true, recursive: true });

  for (const entry of cases) {
    for (const size of entry.sizes) {
      await writeCase(folderOf(entry, size), entry.generate(size));
    }
  }
}, 120_000);

afterAll(async () => {
  await writeFile(join(workRoot, "results.json"), `${JSON.stringify(results, null, 2)}\n`);
  console.info(results.map((result) => JSON.stringify(result)).join("\n"));
});

it("records the size of the contract that a build publishes", async () => {
  const contract = createTokenContract(
    Object.fromEntries(
      Array.from({ length: 2600 }, (_, index) => [
        `token${index}`,
        index % 3 === 0 ? { $default: `${index}px` } : null,
      ]),
    ),
    { prefix: "acme" },
  );
  const { code } = await transform(`export const tokens = ${JSON.stringify(contract)};`, {
    minify: true,
  });

  results.push({
    case: "the published object of 2,600 leaves",
    gzipBytes: gzipSync(code).length,
    minifiedBytes: code.length,
  });
  expect(code).toContain("var(--acme-token2599)");
});

describe.each([...cases])("$name", (entry) => {
  it("emits its declarations without an error", () => {
    for (const size of entry.sizes) {
      const kit = join(folderOf(entry, size), "node_modules/acme-kit");
      const { errors } = runTypeScript("6.0", ["--pretty", "false", "-p", "tsconfig.emit.json"], kit);

      expect(errors).toEqual([]);
      results.push({
        case: entry.name,
        declarationBytes: sizeOf(join(kit, "dist")),
        leaves: entry.generate(size).leafCount,
        size,
      });
    }
  }, 120_000);

  for (const version of typeScriptVersionNames) {
    it(`is within its budget with TypeScript ${version}`, () => {
      const runs = entry.sizes.length === 1 ? 1 : RUNS;
      const measureApp = (size: number) =>
        measure(version, "tsconfig.json", folderOf(entry, size), runs);
      const measureLibrary = (size: number) =>
        measure(
          version,
          "tsconfig.json",
          join(folderOf(entry, size), "node_modules/acme-kit"),
          runs,
        );
      const measures = entry.sizes.map((size) => {
        const measured = { app: measureApp(size), library: measureLibrary(size) };
        results.push({ case: entry.name, size, typescript: version, ...measured });
        return measured;
      });

      for (const { app, library } of measures) {
        expect(library.errors).toEqual([]);
        expect(app.errors).toEqual([]);
      }

      if (entry.ceilings !== undefined) {
        expect(measures[0].library.instantiations).toBeLessThanOrEqual(entry.ceilings[version]);
        expectGrowth(
          measures.map(({ library }) => library),
          () => entry.sizes.map(measureLibrary),
          "The library",
        );
        expectGrowth(
          measures.map(({ app }) => app),
          () => entry.sizes.map(measureApp),
          "The application",
        );
      }
    }, 300_000);
  }
});
