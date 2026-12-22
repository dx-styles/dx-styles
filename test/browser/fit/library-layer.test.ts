import { describe, expect, test } from "vitest";

import {
  loadFixture,
  readProperties,
  renderCascade,
  startCase,
  type CascadeCase,
  type Fixture,
} from "./cases";

// CSS that the library writes into its own layer: utilities in a sublayer of `acme` and a global
// rule in a nested reset layer, against the application's statement and layers, on the raw CSS and
// after Lightning CSS and esbuild. Each case expects the values that Chrome 158 gave.
const fixture = await loadFixture<Fixture<CascadeCase>>("library-layer.json");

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
