import { describe, expect, it } from "bun:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import * as baseline from "dx-styles-1x/runtime";

import {
  judgeRatios,
  measureComposition,
  type RuntimeModule,
} from "../tooling/bench-compose.ts";

/**
 * Checks that the class composition benchmark runs and judges, not how fast
 * anything is: these runs share the machine with the rest of the tests, so no
 * number they print is a measurement.
 *
 * Run the build first: the benchmark reads the head from `dist`.
 */

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const script = join(projectRoot, "tooling", "bench-compose.ts");

function runBenchmark(args: readonly string[]) {
  const result = Bun.spawnSync([process.execPath, script, ...args], {
    cwd: projectRoot,
    stderr: "pipe",
    stdout: "pipe",
  });

  return {
    exitCode: result.exitCode,
    stderr: result.stderr.toString(),
    stdout: result.stdout.toString(),
  };
}

describe("bench:compose", () => {
  it("prints a ratio per case in a quick smoke run and exits with 0", () => {
    const { exitCode, stderr, stdout } = runBenchmark(["--quick"]);

    expect(stderr).toBe("");
    expect(exitCode).toBe(0);
    expect(stdout).toContain(
      "A measured run needs a machine with no other heavy run.",
    );
    expect(stdout).toContain(
      "quick smoke run: not a measurement, the threshold is not judged",
    );

    for (const name of ["recipe", "slotRecipe"]) {
      const line = stdout
        .split("\n")
        .find((text) => text.startsWith(`${name} `));
      const ratio = Number(/ ratio (\S+)/.exec(line ?? "")?.[1]);

      expect(ratio).toBeGreaterThan(0);
    }
  }, 60_000);

  it("refuses an unknown argument and names the known flag", () => {
    const { exitCode, stderr } = runBenchmark(["--fast"]);

    expect(exitCode).not.toBe(0);
    expect(stderr).toContain("Unknown argument: --fast. Known flags: --quick");
  });
});

describe("measureComposition", () => {
  const options = { batchMilliseconds: 1, rounds: 1, warmupRounds: 1 };

  it("stops when the head composes other classes than 1.7.1", () => {
    const head: RuntimeModule = {
      createRuntimeRecipe: (definition) => {
        const recipe = baseline.createRuntimeRecipe(definition);
        return (selection) =>
          selection === undefined ? "other" : recipe(selection);
      },
      createRuntimeSlotRecipe: baseline.createRuntimeSlotRecipe,
    };

    expect(() => measureComposition({ baseline, head }, options)).toThrow(
      'recipe: head and 1.7.1 compose different classes for the selection {}: "other" against ',
    );
  });

  it("stops when the head composes other slot classes than 1.7.1", () => {
    const head: RuntimeModule = {
      createRuntimeRecipe: baseline.createRuntimeRecipe,
      createRuntimeSlotRecipe: (definition) => {
        const slotRecipe = baseline.createRuntimeSlotRecipe(definition);
        return (selection) =>
          selection === undefined
            ? { ...slotRecipe(), extra: "x" }
            : slotRecipe(selection);
      },
    };

    expect(() => measureComposition({ baseline, head }, options)).toThrow(
      "slotRecipe: head and 1.7.1 compose different classes for the selection {}: ",
    );
  });
});

describe("judgeRatios", () => {
  it("passes a case at 90% of 1.7.1 and fails it below", () => {
    expect(
      judgeRatios(
        { recipe: 0.9, slotRecipe: 0.89 },
        { recipe: 0.9, slotRecipe: 0.9 },
      ),
    ).toEqual({ recipe: "pass", slotRecipe: "below" });
  });
});
