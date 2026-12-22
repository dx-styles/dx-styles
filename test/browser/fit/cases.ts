// Shared parts of the recorded browser cases: the engine each case runs in, the feature checks a
// case stands behind, the fixtures, and the computed-style reads of a case.
//
// Each case was first judged on a standalone HTML page in headless Chrome 158. The comments of these
// tests call those pages the probe pages; they are not in this repository. Ten cases are not as
// their pages had them: the seven sign rows of rtl-probe and the two anchor cases "absolute like their
// triggers" changed their sheets, and the anchor case "triggers in the flow" is new. Their test files
// say why; their values were confirmed in the suite's Chromium.
//
// Each case is one test. A test writes every `meta` field it sets before its first `expect`, so the
// result file of an engine keeps the engine, the skipped features and the recorded values of a case
// that fails there.

import type { TestContext } from "vitest";
import { commands } from "vitest/browser";

import { renderCase, type Frame } from "../render";

declare module "vitest/browser" {
  interface BrowserCommands {
    engineVersion: () => Promise<string>;
    emulateReducedMotion: (reducedMotion: "reduce" | null) => Promise<void>;
    fontBase64: () => Promise<string>;
  }
}

/** A feature check that failed in the running engine. */
export interface SkippedFeature {
  readonly feature: string;
  readonly reason: string;
}

/** A value read in every engine and compared with nothing. */
export interface RecordedRead {
  readonly supports: boolean;
  readonly serialized: string | null;
  readonly error: string | null;
}

declare module "vitest" {
  interface TaskMeta {
    /** The engine and the version of its build, as `chromium 160.0.8195.19`. */
    engine?: string;
    /** The feature checks that failed, for the whole test or for one form or row of it. */
    skipped?: SkippedFeature[];
    /** Raw widths of a case that compares the predicate of its width reads. */
    widths?: Record<string, number>;
    /** A read that the test records without comparing it. */
    recorded?: RecordedRead;
    /** The background of a button rendered without any stylesheet in this engine. */
    unstyledButton?: string;
  }
}

let engineName: Promise<string> | undefined;

/** The engine of this run, as `<name> <version>`. */
export function engine(): Promise<string> {
  engineName ??= commands.engineVersion();
  return engineName;
}

/** Starts a case: writes `meta.engine` before anything is compared. */
export async function startCase(context: TestContext): Promise<string> {
  const name = await engine();
  context.task.meta.engine = name;
  return name;
}

/** Reads a JSON fixture of `test/fixtures/fit/`. */
export async function loadFixture<T>(name: string): Promise<T> {
  return JSON.parse(await commands.readFile(`test/fixtures/fit/${name}`)) as T;
}

/** The feature check of a language that a shadow tree takes from its host. */
export const LANG_THROUGH_HOST = "lang inherited through a shadow host";

/**
 * Whether the running engine has a feature, by the engine's own check:
 * - the name of a CSSOM interface (`CSSStartingStyleRule`) checks that the interface exists, since
 *   `CSS.supports` has no portable form for an at-rule;
 * - `showPopover({ source })` checks that `showPopover` reads the `source` of its options;
 * - `LANG_THROUGH_HOST` checks that an element at the top of a shadow tree matches `:lang(ar)`
 *   when only an ancestor of its host has `lang="ar"`;
 * - anything else goes to `CSS.supports`, as a declaration (`color: red`) or a `selector(…)`.
 */
export function supports(check: string): boolean {
  if (/^CSS[A-Za-z]+$/.test(check)) {
    return check in globalThis;
  }
  if (check === LANG_THROUGH_HOST) {
    const outer = document.createElement("div");
    outer.lang = "ar";
    const host = document.createElement("div");
    outer.appendChild(host);
    const inner = document.createElement("span");
    host.attachShadow({ mode: "open" }).appendChild(inner);
    document.body.appendChild(outer);
    try {
      return inner.matches(":lang(ar)");
    } finally {
      outer.remove();
    }
  }
  if (check === "showPopover({ source })") {
    if (typeof HTMLElement.prototype.showPopover !== "function") {
      return false;
    }
    let read = false;
    const element = document.createElement("div");
    element.popover = "manual";
    document.body.appendChild(element);
    try {
      element.showPopover({
        get source() {
          read = true;
          return undefined;
        },
      } as ShowPopoverOptions);
      element.hidePopover();
    } catch {
      // A missing popover API or a refused option leaves `read` as it is.
    } finally {
      element.remove();
    }
    return read;
  }
  return CSS.supports(check);
}

function skipsOf(name: string, checks: readonly string[]): SkippedFeature[] {
  return checks
    .filter((check) => !supports(check))
    .map((feature) => ({ feature, reason: `not supported in ${name}` }));
}

function record(context: TestContext, skipped: readonly SkippedFeature[]) {
  if (skipped.length) {
    context.task.meta.skipped = [
      ...(context.task.meta.skipped ?? []),
      ...skipped,
    ];
  }
}

/**
 * Runs the test only when the engine has every feature in `checks`: otherwise records each missing
 * feature in `meta.skipped` and skips the test, which then counts as not run in this engine.
 */
export async function requireFeatures(
  context: TestContext,
  checks: readonly string[],
): Promise<void> {
  const skipped = skipsOf(await startCase(context), checks);
  if (skipped.length) {
    record(context, skipped);
    context.skip(skipped.map((s) => `${s.feature}: ${s.reason}`).join("; "));
  }
}

/**
 * Whether the engine has every feature in `checks`; records each missing one in `meta.skipped`
 * and lets the test go on without the reads that stand behind it.
 */
export async function hasFeatures(
  context: TestContext,
  checks: readonly string[],
): Promise<boolean> {
  const skipped = skipsOf(await startCase(context), checks);
  record(context, skipped);
  return !skipped.length;
}

/**
 * Keeps the forms or rows of one test whose feature checks the engine passes, and records each
 * missing feature of the others in `meta.skipped`; the test goes on with the kept ones.
 */
export async function supportedForms<T extends { readonly checks?: readonly string[] }>(
  context: TestContext,
  forms: readonly T[],
): Promise<T[]> {
  const name = await startCase(context);
  const kept: T[] = [];
  for (const form of forms) {
    const skipped = skipsOf(name, form.checks ?? []);
    record(context, skipped);
    if (!skipped.length) {
      kept.push(form);
    }
  }
  return kept;
}

/** The first element of a document or shadow root that matches `selector`; throws when none does. */
export function element<T extends Element = HTMLElement>(
  scope: ParentNode | undefined,
  selector: string | undefined,
): T {
  const found = scope?.querySelector(selector ?? "");
  if (!found) {
    throw new Error(`No element matches ${selector}`);
  }
  return found as unknown as T;
}

/** A computed-style read: `key` gets the value of `property` on the first match of `selector`. */
export type PropertyRead = readonly [key: string, selector: string, property: string];

/**
 * The computed values of the reads, trimmed, or `<no element>` where no element matches, as the
 * probe pages read them.
 */
export function readProperties(
  frame: Frame,
  reads: readonly PropertyRead[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, selector, property] of reads) {
    const element = frame.document.querySelector(selector);
    out[key] = element
      ? frame.window
          .getComputedStyle(element)
          .getPropertyValue(property)
          .trim()
      : "<no element>";
  }
  return out;
}

/** A fixture: a table of stylesheets and groups of cases that name their sheets by index. */
export interface Fixture<C> {
  readonly sheets: readonly string[];
  readonly groups: readonly ({ readonly title: string; readonly cases: readonly C[] } & Record<string, unknown>)[];
}

/** A case of the cascade pages: its sheets in load order, the body, the reads and their values. */
export interface CascadeCase {
  readonly name: string;
  readonly sheets: readonly number[];
  readonly body: string;
  readonly htmlAttrs?: string;
  readonly reads: readonly PropertyRead[];
  readonly expect: Readonly<Record<string, string>>;
}

/**
 * Renders a case of the cascade pages as they do: the body first, then each sheet appended to the
 * head of a fresh iframe of the default size, then the reads.
 */
export function renderCascade<T>(
  fixture: Fixture<CascadeCase>,
  entry: CascadeCase,
  read: (frame: Frame) => T,
): Promise<T> {
  return renderCase(
    {
      order: "body-then-sheets",
      sheets: entry.sheets.map((index) => fixture.sheets[index]),
      body: entry.body,
      htmlAttrs: entry.htmlAttrs,
    },
    read,
  );
}
