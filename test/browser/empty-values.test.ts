import { emptyValue, setVar } from "dx-styles";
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

// The pipeline suite checks that every build and minifier of its matrix keeps this text.
describe("emptyValue", () => {
  const onElement = '<span class="x on">x</span>';

  test("works as a space toggle where initial does not", () => {
    expect(colorOf(toggle(`--t:${emptyValue};`), onElement, ".x")).toBe(red);
    expect(colorOf(toggle("--t:initial;"), onElement, ".x")).toBe("rgb(0, 0, 255)");
  });

  test("is inherited", () => {
    expect(colorOf(toggle(`--t:${emptyValue};`), toggleBody, ".x")).toBe(red);
  });

  test("is a fallback", () => {
    const css = `.x{color:var(--unset, ${emptyValue}) rgb(255,0,0)}`;
    expect(colorOf(css, onElement, ".x")).toBe(red);
  });

  test("switches inside @media", () => {
    const css = (condition: string) => `${toggle("")}@media ${condition}{.on{--t:${emptyValue}}}`;
    expect(colorOf(css("(min-width: 1px)"), toggleBody, ".x")).toBe(red);
    expect(colorOf(css("(max-width: 1px)"), toggleBody, ".x")).toBe("rgb(0, 0, 255)");
  });

  test("works from an inline style and from style.setProperty()", () => {
    const result = inFrame(
      [toggle("")],
      `<p style="--t: ${emptyValue}"><span class="x">x</span></p><div id="set"><b class="x">x</b></div>`,
      (frame) => {
        const [name, value] = Object.entries(setVar("var(--t)", emptyValue))[0];
        frame.document.getElementById("set")?.style.setProperty(name, String(value));
        return [computed(frame, "p .x", "color"), computed(frame, "#set .x", "color")];
      },
    );
    expect(result).toEqual([red, red]);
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
