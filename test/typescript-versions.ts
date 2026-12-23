import { spawnSync } from "node:child_process";
import { join } from "node:path";

import { projectRoot } from "./wyw-transform.ts";

/**
 * The TypeScript versions that dx-styles' types are checked with: the oldest
 * one they support, the checkout's own, and both releases of the native
 * compiler. All but the checkout's own come from aliased dev dependencies.
 */
export const typeScriptVersions = {
  "5.8": "typescript-5.8",
  "6.0": "typescript",
  "7.0": "typescript-7.0",
  "7.1": "typescript-7.1",
} as const;

export type TypeScriptVersion = keyof typeof typeScriptVersions;

export const typeScriptVersionNames = Object.keys(typeScriptVersions) as readonly TypeScriptVersion[];

export interface TypeScriptRun {
  /** The errors as `<file>(<line>,<column>): error TS<code>: <text>` lines. */
  readonly errors: readonly string[];
  /** The errors with every line of their text. */
  readonly messages: readonly string[];
  readonly output: string;
  readonly status: null | number;
}

/** Runs `tsc` of one version in `cwd`. */
export function runTypeScript(
  version: TypeScriptVersion,
  args: readonly string[],
  cwd: string,
): TypeScriptRun {
  const compiler = join(projectRoot, "node_modules", typeScriptVersions[version], "bin", "tsc");
  const { status, stderr, stdout } = spawnSync("node", [compiler, ...args], {
    cwd,
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
  const output = `${stdout}${stderr}`;

  return {
    errors: output.split("\n").filter((line) => /error TS\d+:/u.test(line)),
    messages: output.split(/\n(?=\S)/u).filter((message) => /error TS\d+:/u.test(message)),
    output,
    status,
  };
}
