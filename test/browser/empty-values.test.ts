import { describe, expect, test } from "vitest";

import { colorOf, computed, inFrame } from "./render";

const red = "rgb(255, 0, 0)";
const green = "rgb(0, 128, 0)";

// A space toggle: `--t` is `initial` (off) on :root and set by `.on`. `.x` reads
// `var(--t) rgb(255, 0, 0)`: red when `--t` holds a valid empty value; otherwise the declaration is
// invalid at computed-value time and `color` falls back to the inherited blue.
const toggle = (onBlock: string) =>
  `:root{--t:initial;color:rgb(0,0,255)}.on{${onBlock}}.x{color:var(--t) rgb(255,0,0)}`;
const toggleBody = '<div class="on"><span class="x">x</span></div>';

describe("an empty custom property value works as a space toggle", () => {
  test("--t: ; (a space)", () => {
    expect(colorOf(toggle("--t: ;"), toggleBody, ".x")).toBe(red);
  });

  test("--t:; (no space)", () => {
    expect(colorOf(toggle("--t:;"), toggleBody, ".x")).toBe(red);
  });

  test("--t: at the end of a block", () => {
    expect(colorOf(toggle("--t:"), toggleBody, ".x")).toBe(red);
  });

  test("--t:/**/; (a comment)", () => {
    expect(colorOf(toggle("--t:/**/;"), toggleBody, ".x")).toBe(red);
  });
});

describe("an empty value set from a script or an inline style", () => {
  test("an inline style --t: /**/ works as a space toggle and reads back as an empty string", () => {
    const result = inFrame(
      [],
      '<div id="t" style="--t: /**/; color: var(--t) rgb(0, 128, 0);">x</div>',
      (frame) => {
        const element = frame.document.getElementById("t");
        if (!element) {
          throw new Error("No element #t");
        }
        return {
          color: computed(frame, "#t", "color"),
          value: element.style.getPropertyValue("--t"),
        };
      },
    );
    expect(result).toEqual({ color: green, value: "" });
  });

  test("style.setProperty('--t', ' /**/') works as a space toggle and reads back as an empty string", () => {
    const result = inFrame([], '<div id="t">x</div>', (frame) => {
      const element = frame.document.getElementById("t");
      if (!element) {
        throw new Error("No element #t");
      }
      element.style.setProperty("--t", " /**/");
      element.style.color = "var(--t) rgb(0, 128, 0)";
      return {
        color: computed(frame, "#t", "color"),
        value: element.style.getPropertyValue("--t"),
      };
    });
    expect(result).toEqual({ color: green, value: "" });
  });
});
