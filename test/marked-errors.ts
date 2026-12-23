import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect } from "bun:test";

import { runTypeScript, type TypeScriptVersion } from "./typescript-versions.ts";

interface Mark {
  readonly code?: string;
  readonly text?: string;
}

/** The lines of `files` that end in an error mark, as `<file>:<line>`, with what the mark says of the error. */
function readMarks(dir: string, files: readonly string[]): Map<string, Mark> {
  const marks = new Map<string, Mark>();

  for (const file of files) {
    readFileSync(join(dir, file), "utf8")
      .split("\n")
      .forEach((line, index) => {
        const mark = /\/\/ error(?: (?<code>TS\d+))?(?:: (?<text>.+))?$/u.exec(line);
        if (mark !== null) {
          marks.set(`${file}:${index + 1}`, { ...mark.groups });
        }
      });
  }

  return marks;
}

/**
 * Checks the project of `dir` and compares its errors with the marks in
 * `files`: a line marked `// error` or `// error TS<code>` must fail, and nothing
 * else may. After `// error: ` a mark holds a text that the message must have.
 */
export function expectMarkedErrors(
  version: TypeScriptVersion,
  dir: string,
  files: readonly string[],
): void {
  const marks = readMarks(dir, files);
  const failed = new Map<string, { code: string; message: string }[]>();
  const elsewhere: string[] = [];

  for (const error of runTypeScript(version, ["--pretty", "false", "-p", "tsconfig.json"], dir)
    .messages) {
    const place = /^(?<file>[^(]+)\((?<line>\d+),\d+\): error (?<code>TS\d+):/u.exec(error)?.groups;
    const line = place === undefined ? "" : `${place.file}:${place.line}`;

    if (place !== undefined && marks.has(line)) {
      failed.set(line, [...(failed.get(line) ?? []), { code: place.code, message: error }]);
    } else {
      elsewhere.push(error);
    }
  }

  expect(elsewhere).toEqual([]);
  expect([...failed.keys()].sort()).toEqual([...marks.keys()].sort());

  for (const [line, { code, text }] of marks) {
    const errors = failed.get(line) ?? [];

    if (code !== undefined) {
      expect(
        errors.map((error) => error.code),
        line,
      ).toEqual([code]);
    }

    if (text !== undefined) {
      expect(errors.map((error) => error.message).join("\n"), line).toContain(text);
    }
  }
}
