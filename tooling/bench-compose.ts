/**
 * Class composition benchmark: the published 1.7.1, installed as
 * `dx-styles-1x`, against the head build of this repository.
 *
 * It calls the recipe and slot recipe selectors of `dx-styles/runtime`, the
 * functions that compiled application code calls on render, with the same
 * definitions on both sides. Both sides are measured in one process and one
 * run, in rounds that alternate which side goes first, and each case reports
 * the median of the per-round ratios of head calls per second to 1.7.1 calls
 * per second. No absolute number is stored: the baseline is measured again in
 * every run, so a new Bun or another machine moves both sides alike.
 *
 * The threshold lives next to this script in `bench-compose.threshold.json`:
 * per case, the head makes at least 90% of the calls per second of 1.7.1.
 * A full run exits with 1 when a case falls below it. `--quick` is a smoke run
 * that only checks that the benchmark works and judges nothing.
 *
 * A measured run needs a machine with no other heavy run.
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import type * as baselineRuntime from "dx-styles-1x/runtime";

import type * as headRuntime from "../src/runtime/index.ts";

export type RuntimeModule = Pick<
  typeof headRuntime,
  "createRuntimeRecipe" | "createRuntimeSlotRecipe"
>;

export const CASE_NAMES = ["recipe", "slotRecipe"] as const;

export type CaseName = (typeof CASE_NAMES)[number];

/** Batch length, measured rounds and dropped warm-up rounds. */
export interface MeasureOptions {
  readonly batchMilliseconds: number;
  readonly rounds: number;
  readonly warmupRounds: number;
}

export interface CaseResult {
  readonly baselineCallsPerSecond: number;
  readonly headCallsPerSecond: number;
  readonly maxRatio: number;
  readonly minRatio: number;
  readonly name: CaseName;
  /** The median of the per-round ratios of head to 1.7.1 calls per second. */
  readonly ratio: number;
}

type Sides = { readonly baseline: RuntimeModule; readonly head: RuntimeModule };

type Selection = Record<string, boolean | string | undefined> | undefined;

type Select = (selection: Selection) => unknown;

const MEASURED = { batchMilliseconds: 50, rounds: 30, warmupRounds: 5 };
const QUICK = { batchMilliseconds: 5, rounds: 3, warmupRounds: 1 };

// Definitions in the shape that the recipe and slotRecipe processors emit:
// atom classes (`dx-<key>_<8 chars>`) mixed with readable ones. Both runtimes
// must accept them, so they are typed against both.
const button: Parameters<typeof headRuntime.createRuntimeRecipe>[0] &
  Parameters<typeof baselineRuntime.createRuntimeRecipe>[0] = {
  baseClassName: "dx-0a_aaaaaaaa dx-0b_bbbbbbbb dx-1c_cccccccc button",
  compoundVariants: [
    {
      className: "dx-0b_dddddddd loud",
      matches: { size: "lg", tone: "brand" },
    },
    { className: "dx-2a_eeeeeeee", matches: { off: "true", tone: "danger" } },
  ],
  defaultVariants: { size: "md", tone: "neutral" },
  variantOrder: ["size", "tone", "off"],
  variants: {
    off: { false: "", true: "dx-3a_ffffffff button-off" },
    size: {
      lg: "dx-0a_gggggggg dx-4b_hhhhhhhh button-lg",
      md: "dx-0a_iiiiiiii dx-4b_jjjjjjjj",
      sm: "dx-0a_kkkkkkkk dx-4b_llllllll button-sm",
    },
    tone: {
      brand: "dx-0b_mmmmmmmm dx-5c_nnnnnnnn",
      danger: "dx-0b_oooooooo dx-5c_pppppppp button-danger",
      neutral: "dx-0b_qqqqqqqq",
    },
  },
};

const card: Parameters<typeof headRuntime.createRuntimeSlotRecipe>[0] &
  Parameters<typeof baselineRuntime.createRuntimeSlotRecipe>[0] = {
  baseClassNames: {
    body: "dx-0a_aaaaaaaa card-body",
    head: "dx-0b_bbbbbbbb dx-1c_cccccccc",
    root: "dx-0a_dddddddd dx-2d_eeeeeeee card",
  },
  compoundVariants: [
    {
      classNames: { body: "dx-0a_ffffffff", head: "dense", root: "loud" },
      matches: { density: "compact", tone: "brand" },
    },
  ],
  defaultVariants: { density: "comfortable" },
  slots: ["root", "head", "body"],
  variantOrder: ["tone", "density"],
  variants: {
    density: {
      comfortable: { body: "dx-0a_gggggggg", head: "dx-1c_hhhhhhhh", root: "" },
      compact: {
        body: "dx-0a_iiiiiiii",
        head: "dx-1c_jjjjjjjj",
        root: "tight",
      },
    },
    tone: {
      brand: { body: "", head: "dx-0b_kkkkkkkk brand", root: "dx-2d_llllllll" },
      neutral: { body: "muted", head: "", root: "dx-2d_mmmmmmmm" },
    },
  },
};

interface BenchCase {
  readonly name: CaseName;
  readonly selections: readonly Selection[];
  /** Makes the selector of one side once; its calls are what is timed. */
  readonly select: (side: RuntimeModule) => Select;
  /** Turns a result into a number, so that no call is dropped as dead code. */
  readonly weigh: (result: unknown) => number;
}

const CASES: readonly BenchCase[] = [
  {
    name: "recipe",
    select: (side) => side.createRuntimeRecipe(button),
    selections: [
      undefined,
      { size: "lg" },
      { size: "lg", tone: "brand" },
      { off: true, tone: "danger" },
      { off: false, size: "sm", tone: "brand" },
      { size: undefined, tone: "neutral" },
    ],
    weigh: (result) => (result as string).length,
  },
  {
    name: "slotRecipe",
    select: (side) => side.createRuntimeSlotRecipe(card),
    selections: [
      undefined,
      { tone: "brand" },
      { density: "compact", tone: "brand" },
      { density: "compact", tone: "neutral" },
      { density: undefined, tone: "neutral" },
    ],
    weigh: (result) => (result as Record<string, string>).root.length,
  },
];

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Runs `calls` calls and returns how long they took, in seconds. */
function timeBatch(benchCase: BenchCase, select: Select, calls: number) {
  const { selections, weigh } = benchCase;
  let sink = 0;

  Bun.gc(true);
  const start = Bun.nanoseconds();
  for (let index = 0; index < calls; index += 1) {
    sink += weigh(select(selections[index % selections.length]));
  }
  return { seconds: (Bun.nanoseconds() - start) / 1e9, sink };
}

function measureCase(
  benchCase: BenchCase,
  sides: Sides,
  options: MeasureOptions,
): CaseResult {
  const baseline = benchCase.select(sides.baseline);
  const head = benchCase.select(sides.head);

  for (const selection of benchCase.selections) {
    const expected = baseline(selection);
    const actual = head(selection);

    if (!Bun.deepEquals(actual, expected, true)) {
      throw new Error(
        `${benchCase.name}: head and 1.7.1 compose different classes for the selection ` +
          `${JSON.stringify(selection ?? {})}: ${JSON.stringify(actual)} against ` +
          `${JSON.stringify(expected)}. The ratio of two different computations says ` +
          "nothing about speed: a change of the composed classes updates this benchmark.",
      );
    }
  }

  let sink = 0;
  let calls = benchCase.selections.length;
  while (
    timeBatch(benchCase, baseline, calls).seconds * 1000 <
    options.batchMilliseconds
  ) {
    calls *= 2;
  }

  const ratios: number[] = [];
  const baselineRates: number[] = [];
  const headRates: number[] = [];

  for (
    let round = 0;
    round < options.warmupRounds + options.rounds;
    round += 1
  ) {
    const headFirst = round % 2 === 1;
    const first = timeBatch(benchCase, headFirst ? head : baseline, calls);
    const second = timeBatch(benchCase, headFirst ? baseline : head, calls);
    sink += first.sink + second.sink;

    if (round >= options.warmupRounds) {
      const baselineRate = calls / (headFirst ? second : first).seconds;
      const headRate = calls / (headFirst ? first : second).seconds;
      baselineRates.push(baselineRate);
      headRates.push(headRate);
      ratios.push(headRate / baselineRate);
    }
  }

  if (sink < 0) {
    throw new Error("Unreachable: class names have no negative length.");
  }

  return {
    baselineCallsPerSecond: median(baselineRates),
    headCallsPerSecond: median(headRates),
    maxRatio: Math.max(...ratios),
    minRatio: Math.min(...ratios),
    name: benchCase.name,
    ratio: median(ratios),
  };
}

/**
 * Measures every case on both sides. Before any timing it checks that both
 * sides compose the same classes for every selection, and throws if not.
 */
export function measureComposition(
  sides: Sides,
  options: MeasureOptions,
): CaseResult[] {
  return CASES.map((benchCase) => measureCase(benchCase, sides, options));
}

/** Compares the ratio of each case with its threshold. */
export function judgeRatios(
  ratios: Readonly<Record<CaseName, number>>,
  minRatio: Readonly<Record<CaseName, number>>,
): Record<CaseName, "below" | "pass"> {
  return {
    recipe: ratios.recipe >= minRatio.recipe ? "pass" : "below",
    slotRecipe: ratios.slotRecipe >= minRatio.slotRecipe ? "pass" : "below",
  };
}

async function readJson(relativePath: string): Promise<unknown> {
  const url = new URL(relativePath, import.meta.url);
  return JSON.parse(await readFile(url, "utf8")) as unknown;
}

async function readThreshold(): Promise<Record<CaseName, number>> {
  const file = "tooling/bench-compose.threshold.json";
  const data = await readJson("./bench-compose.threshold.json");
  const minRatio = (data as { minRatio?: Record<string, unknown> }).minRatio;
  const names = new Set([...CASE_NAMES, ...Object.keys(minRatio ?? {})]);

  for (const name of names) {
    if (!(CASE_NAMES as readonly string[]).includes(name)) {
      throw new Error(`${file} has a threshold for an unknown case: ${name}.`);
    }
    const value = minRatio?.[name];
    if (typeof value !== "number" || !(value > 0)) {
      throw new Error(
        `${file} has no positive threshold for the case ${name}.`,
      );
    }
  }

  return minRatio as Record<CaseName, number>;
}

async function loadHead(): Promise<RuntimeModule> {
  const { exports } = (await readJson("../package.json")) as {
    exports?: Record<string, Record<string, string> | undefined>;
  };
  const target = exports?.["./runtime"]?.bun ?? exports?.["./runtime"]?.import;

  if (target === undefined) {
    throw new Error(
      'package.json has no "bun" or "import" condition in exports["./runtime"].',
    );
  }

  const url = new URL(`../${target}`, import.meta.url);
  if (!existsSync(url)) {
    throw new Error(
      `The head build is missing: ${fileURLToPath(url)}. Run \`bun run build:js\` first.`,
    );
  }

  return (await import(url.href)) as RuntimeModule;
}

function formatRate(callsPerSecond: number): string {
  return `${Math.round(callsPerSecond)} calls/s`;
}

async function main(args: readonly string[]): Promise<number> {
  const unknown = args.find((arg) => arg !== "--quick");
  if (unknown !== undefined) {
    console.error(`Unknown argument: ${unknown}. Known flags: --quick`);
    return 2;
  }
  const quick = args.includes("--quick");

  const threshold = await readThreshold();
  const baseline: RuntimeModule = await import("dx-styles-1x/runtime");
  const head = await loadHead();

  console.log(
    "Class composition: published 1.7.1 (dx-styles-1x) against the head build",
  );
  console.log(
    `Bun ${Bun.version}, ${process.platform} ${process.arch}, ${quick ? "quick" : "measured"} run`,
  );
  console.log("A measured run needs a machine with no other heavy run.");
  if (quick) {
    console.log(
      "quick smoke run: not a measurement, the threshold is not judged",
    );
  }

  const options = quick ? QUICK : MEASURED;
  const results = measureComposition({ baseline, head }, options);

  for (const result of results) {
    console.log(
      `${result.name.padEnd(11)} ratio ${result.ratio.toFixed(3)} ` +
        `(min ${result.minRatio.toFixed(3)}, max ${result.maxRatio.toFixed(3)} over ${options.rounds} rounds), ` +
        `1.7.1 ${formatRate(result.baselineCallsPerSecond)}, head ${formatRate(result.headCallsPerSecond)}`,
    );
  }

  if (quick) {
    return 0;
  }

  const ratios = Object.fromEntries(
    results.map(({ name, ratio }) => [name, ratio]),
  ) as Record<CaseName, number>;
  const verdicts = judgeRatios(ratios, threshold);

  for (const name of CASE_NAMES) {
    console.log(`${name}: ${verdicts[name]} (threshold ${threshold[name]})`);
  }

  return CASE_NAMES.every((name) => verdicts[name] === "pass") ? 0 : 1;
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
