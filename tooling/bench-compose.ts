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
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type * as baselineRuntime from "dx-styles-1x/runtime";

import type * as headRuntime from "../src/runtime/index.ts";

export type RuntimeModule = Pick<
  typeof headRuntime,
  "createRuntimeRecipe" | "createRuntimeSlotRecipe"
>;

export const CASE_NAMES = ["recipe", "slotRecipe"] as const;

export type CaseName = (typeof CASE_NAMES)[number];

export interface MeasureOptions {
  /** How long one batch of calls of one side takes, found while warming up. */
  readonly batchMilliseconds: number;
  /** The measured rounds; each runs one batch of each side. */
  readonly rounds: number;
  /** The rounds run before the measured ones, whose timings are dropped. */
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
  readonly rounds: number;
}

export type Verdict = "below" | "pass";

type Selection = Record<string, boolean | string | undefined> | undefined;

type RecipeDefinition = Parameters<typeof headRuntime.createRuntimeRecipe>[0] &
  Parameters<typeof baselineRuntime.createRuntimeRecipe>[0];

type SlotRecipeDefinition = Parameters<
  typeof headRuntime.createRuntimeSlotRecipe
>[0] &
  Parameters<typeof baselineRuntime.createRuntimeSlotRecipe>[0];

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const thresholdFile = join(
  projectRoot,
  "tooling",
  "bench-compose.threshold.json",
);

const MEASURED: MeasureOptions = {
  batchMilliseconds: 50,
  rounds: 30,
  warmupRounds: 5,
};
const QUICK: MeasureOptions = {
  batchMilliseconds: 5,
  rounds: 3,
  warmupRounds: 1,
};

// Definitions in the shape that the recipe and slotRecipe processors emit:
// atom classes (`dx-<key>_<8 chars>`) mixed with readable ones.
const buttonDefinition: RecipeDefinition = {
  baseClassName: "dx-0a_aaaaaaaa dx-0b_bbbbbbbb dx-1c_cccccccc button",
  compoundVariants: [
    {
      className: "dx-0b_dddddddd button-loud",
      matches: { size: "lg", tone: "brand" },
    },
    {
      className: "dx-2a_eeeeeeee",
      matches: { disabled: "true", tone: "danger" },
    },
  ],
  defaultVariants: { size: "md", tone: "neutral" },
  variantOrder: ["size", "tone", "disabled"],
  variants: {
    disabled: { false: "", true: "dx-3a_ffffffff button-disabled" },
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

const buttonSelections: readonly Selection[] = [
  undefined,
  { size: "lg" },
  { size: "lg", tone: "brand" },
  { disabled: true, tone: "danger" },
  { disabled: false, size: "sm", tone: "brand" },
  { size: undefined, tone: "neutral" },
];

const cardDefinition: SlotRecipeDefinition = {
  baseClassNames: {
    body: "dx-0a_aaaaaaaa card-body",
    header: "dx-0b_bbbbbbbb dx-1c_cccccccc",
    root: "dx-0a_dddddddd dx-2d_eeeeeeee card",
  },
  compoundVariants: [
    {
      classNames: {
        body: "dx-0a_ffffffff",
        header: "card-header-dense",
        root: "card-loud",
      },
      matches: { density: "compact", tone: "brand" },
    },
  ],
  defaultVariants: { density: "comfortable" },
  slots: ["root", "header", "body"],
  variantOrder: ["tone", "density"],
  variants: {
    density: {
      comfortable: {
        body: "dx-0a_gggggggg",
        header: "dx-1c_hhhhhhhh",
        root: "",
      },
      compact: {
        body: "dx-0a_iiiiiiii",
        header: "dx-1c_jjjjjjjj",
        root: "card-compact",
      },
    },
    tone: {
      brand: {
        body: "",
        header: "dx-0b_kkkkkkkk card-brand",
        root: "dx-2d_llllllll",
      },
      neutral: { body: "card-neutral", header: "", root: "dx-2d_mmmmmmmm" },
    },
  },
};

const cardSelections: readonly Selection[] = [
  undefined,
  { tone: "brand" },
  { density: "compact", tone: "brand" },
  { density: "compact", tone: "neutral" },
  { density: undefined, tone: "neutral" },
];

interface BenchCase {
  readonly name: CaseName;
  readonly selections: readonly Selection[];
  /** Returns the selector of one side, made once per run. */
  readonly select: (side: RuntimeModule) => (selection: Selection) => unknown;
  /** Turns a result into a number, so that no call is dropped as dead code. */
  readonly weigh: (result: unknown) => number;
}

const CASES: readonly BenchCase[] = [
  {
    name: "recipe",
    select: (side) => side.createRuntimeRecipe(buttonDefinition),
    selections: buttonSelections,
    weigh: (result) => (result as string).length,
  },
  {
    name: "slotRecipe",
    select: (side) => side.createRuntimeSlotRecipe(cardDefinition),
    selections: cardSelections,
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

function assertSameResults(
  benchCase: BenchCase,
  baseline: (selection: Selection) => unknown,
  head: (selection: Selection) => unknown,
): void {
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
}

/** Runs `calls` calls and returns how long they took, in seconds. */
function timeBatch(
  benchCase: BenchCase,
  select: (selection: Selection) => unknown,
  calls: number,
): { readonly seconds: number; readonly sink: number } {
  const { selections, weigh } = benchCase;
  let sink = 0;

  Bun.gc(true);
  const start = Bun.nanoseconds();
  for (let index = 0; index < calls; index += 1) {
    sink += weigh(select(selections[index % selections.length]));
  }
  const seconds = (Bun.nanoseconds() - start) / 1e9;

  return { seconds, sink };
}

function measureCase(
  benchCase: BenchCase,
  sides: { readonly baseline: RuntimeModule; readonly head: RuntimeModule },
  options: MeasureOptions,
): CaseResult {
  const baseline = benchCase.select(sides.baseline);
  const head = benchCase.select(sides.head);

  assertSameResults(benchCase, baseline, head);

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

    if (round < options.warmupRounds) {
      continue;
    }

    const baselineRate = calls / (headFirst ? second : first).seconds;
    const headRate = calls / (headFirst ? first : second).seconds;
    baselineRates.push(baselineRate);
    headRates.push(headRate);
    ratios.push(headRate / baselineRate);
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
    rounds: ratios.length,
  };
}

/**
 * Measures every case on both sides. Before any timing it checks that both
 * sides compose the same classes for every selection, and throws if not.
 */
export function measureComposition(
  sides: { readonly baseline: RuntimeModule; readonly head: RuntimeModule },
  options: MeasureOptions,
): CaseResult[] {
  return CASES.map((benchCase) => measureCase(benchCase, sides, options));
}

/** Compares the ratio of each case with its threshold. */
export function judgeRatios(
  ratios: Readonly<Record<CaseName, number>>,
  minRatio: Readonly<Record<CaseName, number>>,
): Record<CaseName, Verdict> {
  return {
    recipe: ratios.recipe >= minRatio.recipe ? "pass" : "below",
    slotRecipe: ratios.slotRecipe >= minRatio.slotRecipe ? "pass" : "below",
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readThreshold(): Promise<Record<CaseName, number>> {
  const data: unknown = JSON.parse(await readFile(thresholdFile, "utf8"));
  const minRatio = isRecord(data) ? data.minRatio : undefined;

  if (!isRecord(minRatio)) {
    throw new Error(`${thresholdFile} has no "minRatio" object.`);
  }

  for (const name of Object.keys(minRatio)) {
    if (!(CASE_NAMES as readonly string[]).includes(name)) {
      throw new Error(
        `${thresholdFile} has a threshold for an unknown case: ${name}.`,
      );
    }
  }

  const read = (name: CaseName): number => {
    const value = minRatio[name];

    if (typeof value !== "number" || !(value > 0)) {
      throw new Error(
        `${thresholdFile} has no positive threshold for the case ${name}.`,
      );
    }

    return value;
  };

  return { recipe: read("recipe"), slotRecipe: read("slotRecipe") };
}

async function loadHead(): Promise<RuntimeModule> {
  const packageJson = JSON.parse(
    await readFile(join(projectRoot, "package.json"), "utf8"),
  ) as {
    readonly exports?: Readonly<
      Record<string, Readonly<Record<string, string>>>
    >;
  };
  const entry = packageJson.exports?.["./runtime"];
  const target = entry?.bun ?? entry?.import;

  if (target === undefined) {
    throw new Error(
      'package.json has no "bun" or "import" condition in exports["./runtime"].',
    );
  }

  const file = join(projectRoot, target);
  if (!existsSync(file)) {
    throw new Error(
      `The head build is missing: ${file}. Run \`bun run build:js\` first.`,
    );
  }

  return (await import(pathToFileURL(file).href)) as RuntimeModule;
}

function parseArgs(args: readonly string[]): { readonly quick: boolean } {
  let quick = false;

  for (const arg of args) {
    if (arg === "--quick") {
      quick = true;
    } else {
      throw new Error(`Unknown argument: ${arg}. Known flags: --quick`);
    }
  }

  return { quick };
}

function formatRate(callsPerSecond: number): string {
  return `${Math.round(callsPerSecond)} calls/s`;
}

async function main(args: readonly string[]): Promise<number> {
  let quick: boolean;
  try {
    ({ quick } = parseArgs(args));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }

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

  const results = measureComposition(
    { baseline, head },
    quick ? QUICK : MEASURED,
  );

  for (const result of results) {
    console.log(
      `${result.name.padEnd(11)} ratio ${result.ratio.toFixed(3)} ` +
        `(min ${result.minRatio.toFixed(3)}, max ${result.maxRatio.toFixed(3)} over ${result.rounds} rounds), ` +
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
