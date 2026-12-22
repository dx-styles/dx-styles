import { describe, expect, test } from "vitest";

import {
  loadFixture,
  readProperties,
  renderCascade,
  startCase,
  type CascadeCase,
  type Fixture,
} from "./cases";

// A selector state with a default value, `:is(:not([data-density]), [data-density="comfortable"])`:
// it matches when the attribute is absent and when it holds the default, at the specificity (0,2,0)
// of a class and an attribute, and on the root it reaches every part inside. Three triggers read
// their padding, outline style and color; each case expects the values that Chrome 158 gave.
const fixture = await loadFixture<Fixture<CascadeCase>>("selector-state.json");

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
