import { describe, expect, test } from "vitest";

import {
  loadFixture,
  readProperties,
  renderCascade,
  startCase,
  type CascadeCase,
  type Fixture,
} from "./cases";

// Theme routing ranges: defaults, attribute, class and media-keyed themes in the sublayers of
// `@layer acme.tokens,acme.themes,acme.contrast,acme.components;`, on the raw CSS and after
// Lightning CSS and esbuild. The root reads `--acme-bg`, `--acme-fg` and `--acme-accent`; each case
// expects the values that Chrome 158 gave.
const fixture = await loadFixture<Fixture<CascadeCase>>("theme-ranges.json");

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
