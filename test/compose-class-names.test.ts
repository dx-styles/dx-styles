import { describe, expect, it } from "bun:test";

import { cx } from "../src/index";
import { createRuntimeRecipe, createRuntimeSlotRecipe } from "../src/runtime";

/**
 * Pins how class names are joined at render time, through the public entries:
 * `cx` from `dx-styles` and the recipe factories of `dx-styles/runtime`.
 *
 * Atom class names have the shape `dx-<key>_<8 chars>`; the last atom of a key
 * wins, every other class keeps its first place and drops its repeats. The
 * expected strings are written out by hand.
 */

describe("cx", () => {
  it("keeps the last atom of a key and the first place of other classes", () => {
    expect(cx("dx-0a_aaaaaaaa x", "dx-0b_bbbbbbbb", "x dx-0a_cccccccc")).toBe(
      "x dx-0b_bbbbbbbb dx-0a_cccccccc",
    );
  });

  it("splits on every Unicode white space character", () => {
    expect(cx("a b\tc\nb", " d﻿a")).toBe("a b c d");
  });

  it("skips false, null, undefined and blank strings", () => {
    expect(cx(false, null, undefined, "  ", "")).toBe("");
  });

  it("tells a two-character key from a nine-character key", () => {
    expect(cx("dx-0azzzzzzz_aaaaaaaa", "dx-0a_bbbbbbbb", "dx-0azzzzzzz_cccccccc")).toBe(
      "dx-0a_bbbbbbbb dx-0azzzzzzz_cccccccc",
    );
  });

  it("reads an eight-character key that starts with z", () => {
    expect(cx("dx-zabcdefg_aaaaaaaa", "dx-zabcdefg_bbbbbbbb")).toBe("dx-zabcdefg_bbbbbbbb");
  });

  it("treats tokens that only look like atoms as plain classes", () => {
    expect(cx("dx-0a_aaaaaaa", "dx-0a_aaaaaaa", "DX-0a_aaaaaaaa", "dx-0A_aaaaaaaa")).toBe(
      "dx-0a_aaaaaaa DX-0a_aaaaaaaa dx-0A_aaaaaaaa",
    );
  });

  it("moves a repeated atom to its last place", () => {
    expect(cx("dx-0a_aaaaaaaa", "x", "dx-0a_aaaaaaaa")).toBe("x dx-0a_aaaaaaaa");
  });
});

describe("createRuntimeRecipe", () => {
  describe("atomic model", () => {
    const createButton = () =>
      createRuntimeRecipe({
        baseClassName: "dx-0a_aaaaaaaa base",
        compoundVariants: [{ className: "dx-0a_eeeeeeee c", matches: { on: "true", size: "lg" } }],
        defaultVariants: { size: "sm" },
        variantOrder: ["size", "on"],
        variants: {
          on: { true: "dx-0b_dddddddd base" },
          size: { lg: "dx-0a_cccccccc l", sm: "dx-0a_bbbbbbbb s" },
        },
      });

    const cases: readonly [Record<string, boolean | string | undefined> | undefined, string][] = [
      [undefined, "base dx-0a_bbbbbbbb s"],
      [{ size: "lg" }, "base dx-0a_cccccccc l"],
      [{ on: true, size: "lg" }, "base l dx-0b_dddddddd dx-0a_eeeeeeee c"],
      [{ on: true, size: undefined }, "base dx-0a_bbbbbbbb s dx-0b_dddddddd"],
      [{ size: "toString" }, "dx-0a_aaaaaaaa base"],
      [{ size: "__proto__" }, "dx-0a_aaaaaaaa base"],
    ];

    it("joins the base, the selected variants and the matching compound variants", () => {
      const button = createButton();

      cases.forEach(([selection, expected]) => {
        expect(button(selection)).toBe(expected);
      });
    });

    it("returns the same strings when selections repeat in any order", () => {
      const button = createButton();

      [...cases, ...[...cases].reverse(), ...cases].forEach(([selection, expected]) => {
        expect(button(selection)).toBe(expected);
      });
    });

    it("gives each recipe its own result for the same class strings", () => {
      const first = createButton();
      const second = createRuntimeRecipe({
        baseClassName: "dx-0a_aaaaaaaa base",
        compoundVariants: [],
        defaultVariants: {},
        variantOrder: ["size"],
        variants: { size: { lg: "dx-0a_bbbbbbbb s" } },
      });

      expect(first({ size: "lg" })).toBe("base dx-0a_cccccccc l");
      expect(second({ size: "lg" })).toBe("base dx-0a_bbbbbbbb s");
      expect(second()).toBe("dx-0a_aaaaaaaa base");
      expect(first()).toBe("base dx-0a_bbbbbbbb s");
    });

    it("works without a base class and with padded variant strings", () => {
      const badge = createRuntimeRecipe({
        compoundVariants: [],
        defaultVariants: {},
        variantOrder: ["size"],
        variants: { size: { lg: "\t dx-0a_cccccccc  l ", sm: "" } },
      });

      expect(badge()).toBe("");
      expect(badge({ size: "sm" })).toBe("");
      expect(badge({ size: "lg" })).toBe("dx-0a_cccccccc l");
      expect(badge({ size: "lg" })).toBe("dx-0a_cccccccc l");
    });
  });

  describe("semantic model", () => {
    const createButton = () =>
      createRuntimeRecipe({
        baseClassName: "base",
        compoundVariants: [{ className: "c base", matches: { on: "true", size: "lg" } }],
        defaultVariants: { size: "sm" },
        variantOrder: ["size", "on"],
        variants: {
          on: { true: "on base" },
          size: { lg: "l", sm: "s" },
        },
      });

    const cases: readonly [Record<string, boolean | string | undefined> | undefined, string][] = [
      [undefined, "base s"],
      [{ size: "lg" }, "base l"],
      [{ on: true, size: "lg" }, "base l on c"],
      [{ on: true, size: undefined }, "base s on"],
      [{ size: "toString" }, "base"],
      [{ size: "__proto__" }, "base"],
    ];

    it("keeps each class at its first place without repeats", () => {
      const button = createButton();

      cases.forEach(([selection, expected]) => {
        expect(button(selection)).toBe(expected);
      });
    });

    it("returns the same strings when selections repeat in any order", () => {
      const button = createButton();

      [...cases, ...[...cases].reverse(), ...cases].forEach(([selection, expected]) => {
        expect(button(selection)).toBe(expected);
      });
    });
  });
});

describe("createRuntimeSlotRecipe", () => {
  describe("atomic model", () => {
    const createCard = () =>
      createRuntimeSlotRecipe({
        baseClassNames: { icon: "icon", root: "dx-0a_aaaaaaaa root" },
        compoundVariants: [
          {
            classNames: { icon: "dx-0c_gggggggg", root: "root extra" },
            matches: { tone: "red" },
          },
        ],
        defaultVariants: {},
        slots: ["root", "icon"],
        variantOrder: ["tone"],
        variants: {
          tone: { red: { icon: "dx-0c_ffffffff", root: "dx-0a_bbbbbbbb" } },
        },
      });

    const cases: readonly [Record<string, string> | undefined, Record<string, string>][] = [
      [undefined, { icon: "icon", root: "dx-0a_aaaaaaaa root" }],
      [{ tone: "red" }, { icon: "icon dx-0c_gggggggg", root: "root dx-0a_bbbbbbbb extra" }],
      [{ tone: "blue" }, { icon: "icon", root: "dx-0a_aaaaaaaa root" }],
    ];

    it("joins the classes of every slot", () => {
      const card = createCard();

      cases.forEach(([selection, expected]) => {
        expect(card(selection)).toEqual(expected);
      });
    });

    it("returns the same classes when selections repeat in any order", () => {
      const card = createCard();

      [...cases, ...[...cases].reverse(), ...cases].forEach(([selection, expected]) => {
        expect(card(selection)).toEqual(expected);
      });
    });
  });

  describe("semantic model", () => {
    const createCard = () =>
      createRuntimeSlotRecipe({
        baseClassNames: { icon: "icon", root: "root" },
        compoundVariants: [
          {
            classNames: { icon: "icon", root: "root extra" },
            matches: { tone: "red" },
          },
        ],
        defaultVariants: {},
        slots: ["root", "icon"],
        variantOrder: ["tone"],
        variants: {
          tone: { red: { icon: "red-icon", root: "red root" } },
        },
      });

    const cases: readonly [Record<string, string> | undefined, Record<string, string>][] = [
      [undefined, { icon: "icon", root: "root" }],
      [{ tone: "red" }, { icon: "icon red-icon", root: "root red extra" }],
      [{ tone: "blue" }, { icon: "icon", root: "root" }],
    ];

    it("keeps each class at its first place without repeats in every slot", () => {
      const card = createCard();

      cases.forEach(([selection, expected]) => {
        expect(card(selection)).toEqual(expected);
      });
    });

    it("returns the same classes when selections repeat in any order", () => {
      const card = createCard();

      [...cases, ...[...cases].reverse(), ...cases].forEach(([selection, expected]) => {
        expect(card(selection)).toEqual(expected);
      });
    });
  });
});
