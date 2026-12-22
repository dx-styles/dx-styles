import { describe, expect, test } from "vitest";

import { renderCase } from "../render";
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
//
// Where the fixture expects `<unstyled button>`, Chrome 158 gave `rgb(239, 239, 239)`, the
// background of its own button without any stylesheet. Another engine may paint that button in
// another colour, so the test expects the background of a button that the same engine renders without any
// stylesheet, and checks that it is not the kit's reset colour.
const fixture = await loadFixture<Fixture<CascadeCase>>("library-layer.json");

const UNSTYLED_BUTTON = "<unstyled button>";
const KIT_RESET = "rgb(1, 2, 3)";

let unstyled: Promise<string> | undefined;
function unstyledButton(): Promise<string> {
  unstyled ??= renderCase(
    { order: "body-then-sheets", sheets: [], body: '<button id="b">x</button>' },
    (frame) => readProperties(frame, [["background", "#b", "background-color"]]).background,
  );
  return unstyled;
}

for (const group of fixture.groups) {
  describe(group.title, () => {
    for (const entry of group.cases) {
      test(entry.name, async (context) => {
        await startCase(context);
        let expected = entry.expect;
        if (Object.values(expected).includes(UNSTYLED_BUTTON)) {
          const background = await unstyledButton();
          context.task.meta.unstyledButton = background;
          expect(background).not.toBe(KIT_RESET);
          expected = Object.fromEntries(
            Object.entries(expected).map(([key, value]) => [
              key,
              value === UNSTYLED_BUTTON ? background : value,
            ]),
          );
        }
        const values = await renderCascade(fixture, entry, (frame) =>
          readProperties(frame, entry.reads),
        );
        expect(values).toEqual(expected);
      });
    }
  });
}
