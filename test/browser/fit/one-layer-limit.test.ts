import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { commands } from "vitest/browser";

import {
  loadFixture,
  readProperties,
  renderCascade,
  startCase,
  type CascadeCase,
  type Fixture,
} from "./cases";

interface LimitCase extends CascadeCase {
  /** An animation case, whose reads depend on `prefers-reduced-motion`. */
  readonly motion?: boolean;
}

// What one top-level library layer cannot win: an application layer after it, a trailing library
// layer, animations and transitions against application rules, and `!important` against the
// application's layers and inline styles, on the raw CSS and after Lightning CSS and esbuild. The
// second group runs with `prefers-reduced-motion: reduce` emulated. Each case expects the values
// that Chrome 158 gave in the same run.
const fixture = await loadFixture<
  Fixture<LimitCase> & {
    readonly groups: readonly { readonly reducedMotion?: boolean }[];
  }
>("one-layer-limit.json");

for (const group of fixture.groups) {
  describe(group.title, () => {
    if (group.reducedMotion) {
      beforeAll(async () => {
        await commands.emulateReducedMotion("reduce");
      });
      afterAll(async () => {
        await commands.emulateReducedMotion(null);
      });
    }
    for (const entry of group.cases) {
      test(entry.name, async (context) => {
        await startCase(context);
        const values = await renderCascade(fixture, entry, (frame) => {
          const reduced = frame.window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          if (entry.motion && reduced !== !!group.reducedMotion) {
            throw new Error(
              `prefers-reduced-motion: reduce is ${reduced ? "on" : "off"} in the frame, ${group.reducedMotion ? "on" : "off"} expected`,
            );
          }
          return readProperties(frame, entry.reads);
        });
        expect(values).toEqual(entry.expect);
      });
    }
  });
}
