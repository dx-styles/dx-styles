import { describe, expect, test } from "vitest";

import {
  loadFixture,
  readProperties,
  renderCascade,
  startCase,
  type CascadeCase,
  type Fixture,
} from "./cases";

// Nested layers of a library's components layer (`acme.components.reset` before
// `acme.components.base`), written the ways a library's CSS can declare their order, after each
// tool and in each load order. `#p` reads `--rb` (reset or base), `--bc` (base or the components
// layer's own rule) and `--tr` (themes or reset); each case expects the values that Chrome 158 gave.
//
// A test name is the form, the tool and, outside the minimal forms, the load order. In the names
// of the forms, the role statement is the library's in full names,
// `@layer acme.tokens,acme.themes,acme.components;` (cascade-order.test.ts reads the block that a build
// writes), the verbatim rule is the first, top-level part of a module's CSS, outside every style rule,
// and a wrapper is the library's layer block of one style. The combinations whose CSS Lightning CSS
// refused to parse are left out.
const fixture = await loadFixture<Fixture<CascadeCase>>("nested-layers.json");

for (const group of fixture.groups) {
  describe(group.title, () => {
    for (const entry of group.cases) {
      test(entry.name, async (context) => {
        await startCase(context);
        const values = await renderCascade(fixture, entry, (frame) =>
          readProperties(frame, entry.reads),
        );
        expect(values).toEqual(entry.expect);
      });
    }
  });
}
