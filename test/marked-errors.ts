import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect } from "bun:test";

import { runTypeScript, type TypeScriptVersion } from "./typescript-versions.ts";

/** The lines of `files` that end in `// error`, as `<file>:<line>`, with the code where the mark names one. */
function readMarks(dir: string, files: readonly string[]): Map<string, string | undefined> {
  const marks = new Map<string, string | undefined>();

  for (const file of files) {
    readFileSync(join(dir, file), "utf8")
      .split("\n")
      .forEach((line, index) => {
        const mark = /\/\/ error(?: (?<code>TS\d+))?$/u.exec(line);
        if (mark !== null) {
          marks.set(`${file}:${index + 1}`, mark.groups?.code);
        }
      });
  }

  return marks;
}

/**
 * Checks the project of `dir` and compares its errors with the marks in
 * `files`: a line marked `// error` or `// error TS<code>` must fail, and nothing
 * else may.
 */
export function expectMarkedErrors(
  version: TypeScriptVersion,
  dir: string,
  files: readonly string[],
): void {
  const marks = readMarks(dir, files);
  const failed = new Map<string, string[]>();
  const elsewhere: string[] = [];

  for (const error of runTypeScript(version, ["--pretty", "false", "-p", "tsconfig.json"], dir)
    .errors) {
    const place = /^(?<file>[^(]+)\((?<line>\d+),\d+\): error (?<code>TS\d+):/u.exec(error)?.groups;
    const line = place === undefined ? "" : `${place.file}:${place.line}`;

    if (place !== undefined && marks.has(line)) {
      failed.set(line, [...(failed.get(line) ?? []), place.code]);
    } else {
      elsewhere.push(error);
    }
  }

  expect(elsewhere).toEqual([]);
  expect([...failed.keys()].sort()).toEqual([...marks.keys()].sort());

  for (const [line, code] of marks) {
    if (code !== undefined) {
      expect(failed.get(line), line).toEqual([code]);
    }
  }
}
