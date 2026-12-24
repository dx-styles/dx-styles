import { describe, expect, test } from "vitest";

import { fixtures } from "./cascade-frame";
import { inFrame } from "./render";

// An application selects a variant of a kit's part by the class of the part and an attribute, with
// a selector that it copies from the kit's styling manifest. `select-app.ts` builds both.

type Selection = Readonly<Record<string, boolean | string>>;

/** Each axis alone, so that every other axis has its default or nothing, and some axes together. */
const selections: readonly Selection[] = [
  {},
  { size: "sm" },
  { size: "md" },
  { modal: true },
  { modal: false },
  { checked: true },
  { checked: false },
  { checked: "mixed" },
  { fullWidth: true },
  { fullWidth: false },
  { raised: true },
  { raised: false },
  { tone: "loud" },
  { checked: true, fullWidth: true, modal: true, raised: true, size: "sm", tone: "quiet" },
];

describe.each(["semantic", "semantic, minified", "atomic", "atomic, minified"])("%s", (name) => {
  /** What `read` gives for the trigger and the popup after each selection. */
  function readSelect<T>(read: (style: CSSStyleDeclaration, axes: readonly string[]) => T): T[][] {
    const { css, recipe, script } = fixtures().selectApps[name];
    const axes = recipe.variants.map(({ axis }) => axis);

    return inFrame([css], "<main></main>", ({ document, window }) => {
      const element = document.createElement("script");
      element.textContent = script;
      document.body.append(element);
      const { renderSelect } = window as unknown as { renderSelect: (selection: Selection) => void };

      return selections.map((selection) => {
        renderSelect(selection);
        // The popup is in a portal: no attribute on the trigger or around it can select it.
        return ["main > .acme-select__trigger", "body > .acme-select__popup"].map((selector) =>
          read(window.getComputedStyle(document.querySelector(selector) as Element), axes),
        );
      });
    });
  }

  test("the application's rules apply where the kit's variant does, on the trigger and in the portal", () => {
    const owners = (owner: "acme" | "app") =>
      readSelect((style, axes) =>
        Object.fromEntries(axes.map((axis) => [axis, style.getPropertyValue(`--${owner}-${axis}`)])),
      );
    const kit = owners("acme");

    // By default, and with every axis chosen.
    const defaults = { checked: "mixed", fullWidth: "", modal: "false", raised: "", size: "md", tone: "" };
    expect(kit[0]).toEqual([defaults, defaults]);
    const chosen = { checked: "true", fullWidth: "true", modal: "true", raised: "true", size: "sm", tone: "quiet" };
    expect(kit.at(-1)).toEqual([chosen, chosen]);

    // Where an axis has no default, `false` has no selector: nothing chosen has no attribute too.
    expect(owners("app")).toEqual(
      kit.map((parts) =>
        parts.map((values) => ({ ...values, raised: values.raised === "false" ? "" : values.raised })),
      ),
    );
  });

  test("plain CSS wins over the style of the variant", () => {
    const [byDefault, small] = readSelect(({ color, opacity }) => ({ color, opacity }));
    expect(byDefault[0].color).toBe("rgb(255, 0, 0)");
    expect(small[0].color).toBe("rgb(0, 0, 0)");

    const opacities = readSelect(({ opacity }) => opacity).map(([, popup]) => popup);
    expect(opacities).toEqual(selections.map(({ modal }) => (modal === true ? "1" : "0.5")));
  });
});
