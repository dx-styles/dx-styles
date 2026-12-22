// Checks the JSON reports of the browser suite in Firefox and WebKit against the Chromium report of
// the same run. A failed test already fails its engine's step; a skipped one does not, so this
// script is what holds the skips of those engines to their rules. The Chromium report is the
// reference: it must hold the test files of the recorded cases, and none of its tests may be
// skipped, as a test or by a form, outside the feature-check file.
//
// Usage: node test/browser/check-engine-results.mjs <directory with chromium.json, firefox.json and
// webkit.json>. Prints each violation with its file and test, and exits with 1 when there is one.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { argv, exit, stdout } from "node:process";

const directory = argv[2];
if (!directory) {
  stdout.write("usage: check-engine-results.mjs <results directory>\n");
  exit(2);
}

// Files of the cascade pages, where no test may be skipped in any engine.
const noSkips = new Set([
  "test/browser/fit/nested-layers.test.ts",
  "test/browser/fit/theme-ranges.test.ts",
  "test/browser/fit/library-layer.test.ts",
  "test/browser/fit/one-layer-limit.test.ts",
]);
const fitDirectory = "test/browser/fit/";
// The only file whose tests may skip in Chromium: it proves that an unknown feature is skipped.
const featuresFile = "test/browser/fit/features.test.ts";
const recordingFile = "test/browser/fit/pseudo-elements.test.ts";
const recordingFeature = "selector(select::picker-icon)";

const violations = [];
const report = (where, message) => violations.push(`${where}: ${message}`);

/** The path of a test file from the root of the repository; reports hold absolute paths. */
function relativePath(name) {
  const at = name.lastIndexOf("/test/browser/");
  return at < 0 ? name : name.slice(at + 1);
}

function load(engine) {
  const file = join(directory, `${engine}.json`);
  if (!existsSync(file)) {
    report(`${engine}.json`, "no result file of this engine");
    return null;
  }
  try {
    const result = JSON.parse(readFileSync(file, "utf8"));
    const files = new Map();
    for (const entry of result.testResults ?? []) {
      files.set(relativePath(entry.name), entry);
    }
    return files;
  } catch (error) {
    report(`${engine}.json`, `unreadable: ${String(error)}`);
    return null;
  }
}

const isRecord = (recorded) =>
  !!recorded &&
  typeof recorded === "object" &&
  ["supports", "serialized", "error"].every((key) => key in recorded) &&
  typeof recorded.supports === "boolean";

function check(engine, reference) {
  const files = load(engine);
  if (!files || !reference) {
    return;
  }
  const engineName = new RegExp(`^${engine} \\d`);
  const reason = new RegExp(`^not supported in ${engine} \\d`);
  for (const [path, expected] of reference) {
    const where = `${engine}.json ${path}`;
    const entry = files.get(path);
    if (!entry) {
      report(where, "the test file is missing");
      continue;
    }
    if (entry.status !== "passed" && entry.message) {
      report(where, `the file failed: ${entry.message}`);
    }
    const tests = entry.assertionResults ?? [];
    const names = new Set(tests.map((test) => test.fullName));
    if (tests.length !== (expected.assertionResults ?? []).length) {
      report(
        where,
        `${tests.length} tests, ${(expected.assertionResults ?? []).length} in chromium.json`,
      );
    }
    for (const test of expected.assertionResults ?? []) {
      if (!names.has(test.fullName)) {
        report(where, `missing test: ${test.fullName}`);
      }
    }
    const fit = path.startsWith(fitDirectory);
    let recorded = 0;
    let recordingSkipped = false;
    for (const test of tests) {
      const at = `${where} > ${test.fullName}`;
      const meta = test.meta ?? {};
      const skipped = Array.isArray(meta.skipped) ? meta.skipped : [];
      if (fit && !engineName.test(meta.engine ?? "")) {
        report(at, `no meta.engine of ${engine}`);
      }
      if (test.status === "skipped" && !skipped.length) {
        report(at, "skipped without meta.skipped (a harness error)");
      } else if (test.status !== "passed" && test.status !== "skipped") {
        report(at, test.status);
      }
      for (const skip of skipped) {
        if (!reason.test(skip.reason ?? "")) {
          report(at, `skip reason ${JSON.stringify(skip.reason)}`);
        }
      }
      if (noSkips.has(path) && (test.status === "skipped" || skipped.length)) {
        report(at, "a cascade page case is skipped");
      }
      if (
        test.status === "skipped" &&
        skipped.some((skip) => skip.feature === recordingFeature)
      ) {
        recordingSkipped = true;
      }
      if (test.status === "passed" && isRecord(meta.recorded)) {
        recorded += 1;
      }
    }
    if (path === recordingFile && !recordingSkipped && recorded !== 1) {
      report(
        where,
        `${recorded} passed tests with meta.recorded holding supports, serialized and error, exactly 1 expected`,
      );
    }
  }
}

/** Reports a reference that could not hold the other engines to it. */
function checkReference(reference) {
  if (!reference) {
    return;
  }
  if (!reference.size) {
    report("chromium.json", "no test file");
    return;
  }
  if (![...reference.keys()].some((path) => path.startsWith(fitDirectory))) {
    report("chromium.json", `no test file of ${fitDirectory}`);
  }
  for (const [path, entry] of reference) {
    if (path === featuresFile) {
      continue;
    }
    for (const test of entry.assertionResults ?? []) {
      const skipped = Array.isArray(test.meta?.skipped) ? test.meta.skipped : [];
      if (test.status === "skipped" || skipped.length) {
        report(
          `chromium.json ${path} > ${test.fullName}`,
          `skipped in chromium${skipped.length ? `: ${JSON.stringify(skipped)}` : ""}`,
        );
      }
    }
  }
}

const reference = load("chromium");
checkReference(reference);
check("firefox", reference);
check("webkit", reference);

if (violations.length) {
  stdout.write(`${violations.join("\n")}\n`);
  exit(1);
}
stdout.write("The Firefox and WebKit result files hold every test of chromium.json, and their skips follow the rules.\n");
