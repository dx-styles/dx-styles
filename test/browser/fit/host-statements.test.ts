import { describe, expect, test } from "vitest";

import { renderCase, type Frame } from "../render";
import { loadFixture, startCase, type Fixture } from "./cases";

interface StaticCase {
  readonly name: string;
  readonly sheets: readonly number[];
  readonly body: string;
  readonly expect: {
    readonly order: string;
    readonly top: string;
    readonly pairs: Readonly<Record<string, string>>;
  };
}

interface AfterCase {
  readonly name: string;
  readonly sheets: readonly number[];
  readonly body: string;
  /** The layers each page measures, by index. */
  readonly measured: readonly string[];
  readonly expect: { readonly order: readonly string[]; readonly top: readonly string[] };
}

// The layer order that a host's statement and the kits' own statements give, on whole pages with
// their sheets in the order a host parses them. The static pages hold the sheets of an application,
// of `acme` and of the kit `northwind` (layers L0 to L8 by index); the other pages measure every
// layer of their kits and of their application. On `#probe` and `#p` every pair of layers sets
// one custom property to the index of its own layer, so the computed value names the pair's winner
// and the winners give the resolved order. Each case expects the order that Chrome 158 gave.
const fixture = await loadFixture<
  Fixture<StaticCase | AfterCase> & {
    readonly groups: readonly { readonly kind: "static" | "after" }[];
  }
>("host-statements.json");

function render<T>(
  entry: StaticCase | AfterCase,
  read: (frame: Frame) => T,
): Promise<T> {
  return renderCase(
    {
      order: "whole-document",
      sheets: entry.sheets.map((index) => fixture.sheets[index]),
      body: entry.body,
    },
    read,
  );
}

/** The reads of the static pages: the pairs `--o-<a>-<b>`, the order by wins, and `--top`. */
function readStatic(frame: Frame): StaticCase["expect"] {
  const probe = frame.document.getElementById("probe");
  if (!probe) {
    throw new Error("No #probe on the page");
  }
  const style = frame.window.getComputedStyle(probe);
  const wins = Array.from({ length: 9 }, () => 0);
  const pairs: Record<string, string> = {};
  for (let a = 0; a < 9; a++) {
    for (let b = a + 1; b < 9; b++) {
      const value = style.getPropertyValue(`--o-${a}-${b}`).trim();
      pairs[`${a}-${b}`] = value;
      if (value === `L${a}`) wins[a]++;
      else if (value === `L${b}`) wins[b]++;
    }
  }
  const order = [0, 1, 2, 3, 4, 5, 6, 7, 8]
    .sort((x, y) => wins[x] - wins[y])
    .map((i) => `L${i}`)
    .join(" < ");
  return { order, top: style.getPropertyValue("--top").trim(), pairs };
}

/**
 * The reads of the pages that measure every layer of their kits: the order by pairwise wins and its
 * top-level layers. The pair `--w<i>_<j>` holds the index of its winner, `i` or `j`.
 */
function readAfter(frame: Frame, measured: readonly string[]): AfterCase["expect"] {
  const element = frame.document.getElementById("p");
  if (!element) {
    throw new Error("No #p on the page");
  }
  const style = frame.window.getComputedStyle(element);
  const wins = measured.map(() => 0);
  for (let i = 0; i < measured.length; i++) {
    for (let j = i + 1; j < measured.length; j++) {
      const value = style.getPropertyValue(`--w${i}_${j}`).trim();
      if (value !== String(i) && value !== String(j)) {
        throw new Error(`--w${i}_${j} is ${JSON.stringify(value)}, ${i} or ${j} expected`);
      }
      wins[Number(value)]++;
    }
  }
  const order = measured
    .map((layer, i) => [layer, wins[i]] as const)
    .sort((a, b) => a[1] - b[1])
    .map(([layer]) => layer);
  const top: string[] = [];
  for (const layer of order) {
    const name = layer.split(".")[0];
    if (!top.includes(name)) top.push(name);
  }
  return { order, top };
}

for (const group of fixture.groups) {
  describe(group.title, () => {
    for (const entry of group.cases) {
      test(entry.name, async (context) => {
        await startCase(context);
        const values = await render(entry, (frame) =>
          group.kind === "static"
            ? readStatic(frame)
            : readAfter(frame, (entry as AfterCase).measured),
        );
        expect(values).toEqual(entry.expect);
      });
    }
  });
}
