import { expect, mock, test } from "bun:test";

// The root is loaded first, as a preload that imports `dx-styles` would load it.
import * as root from "dx-styles";
import * as testSupport from "dx-styles/test-support";

/**
 * The mixed mock: a setup that loads `dx-styles` and then mocks part of it with
 * `test-support`. Bun patches a module that is already loaded, so every name the
 * mock leaves out keeps the root's value. This is an internal compatibility test,
 * not a documented setup; each new value export of the root joins it through the
 * root's export list. Run it in a `bun test` process of its own, since
 * `mock.module` holds for the whole process, after `bun run build:wyw` and
 * `bun run build:js`.
 */

const rootValues: Record<string, unknown> = { ...root };
const mocked = { recipe: testSupport.recipe, slotRecipe: testSupport.slotRecipe };

void mock.module("dx-styles", () => mocked);

const patched = (await import("dx-styles")) as unknown as Record<string, unknown>;

test("keeps every value export the mock leaves out", () => {
  const names = Object.keys(rootValues);
  expect(names.length).toBeGreaterThan(0);

  for (const name of names) {
    const expected = Object.hasOwn(mocked, name)
      ? mocked[name as keyof typeof mocked]
      : rootValues[name];

    expect(patched[name], name).toBe(expected);
  }
});

test("runs a root function next to a test-support slot recipe", () => {
  const css = patched.css as typeof root.css;
  const cx = patched.cx as typeof root.cx;
  const slotRecipe = patched.slotRecipe as typeof testSupport.slotRecipe;

  const field = slotRecipe({
    slots: ["root", "label"],
    base: { root: { display: "grid" }, label: { fontWeight: 600 } },
  });
  const className = cx(css({ color: "red" }), field().root);

  expect(className.split(" ")).toEqual([root.css({ color: "red" }), field().root]);
  expect(testSupport.resolveStyle(field().label)).toEqual({ fontWeight: 600 });
});
