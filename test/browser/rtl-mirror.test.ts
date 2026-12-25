import { describe, expect, test } from "vitest";

import { fixtures, inFrameAsync } from "./cascade-frame";
import type { Frame } from "./render";

// `$rtl` as a whole: in right-to-left every element has the values of left-to-right with the sides
// swapped, whatever wins there. No value is written down here, so a style that both directions
// resolve in the same wrong way passes; the CSS of single styles is in `rtl-vectors.test.ts`.

const SIDES = ["", "margin-", "padding-"].flatMap((family) => [`${family}left`, `${family}right`]);
const PROPERTIES = [...SIDES, "top", "margin-top", "margin-bottom", "padding-top", "text-align"];
const OTHER: Readonly<Record<string, string>> = { left: "right", right: "left" };

type Values = Readonly<Record<string, string>>;

const swapSides = (values: Values): Values =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key.replace(/(?:left|right)$/u, (side) => OTHER[side]),
      key === "text-align" ? (OTHER[value] ?? value) : value,
    ]),
  );

function readValues(frame: Frame, element: Element, pseudo?: string): Values {
  const style = frame.window.getComputedStyle(element, pseudo);
  const [start, end] = style.direction === "rtl" ? ["right", "left"] : ["left", "right"];
  return Object.fromEntries(
    PROPERTIES.map((property) => {
      const value = style.getPropertyValue(property);
      return [property, value === "start" ? start : value === "end" ? end : value];
    }),
  );
}

for (const title of ["without cascade", "with cascade", "as atoms"]) {
  describe(`$rtl mirrors left-to-right, ${title}`, () => {
    // Each style alone, in the state `.h`, below the ancestor `.d`, and in both.
    const markup = (classes: Readonly<Record<string, string>>) =>
      Object.values(classes)
        .flatMap((className) => ["", "d"].flatMap((ancestor) => ["", " h"].map((state) => `<div class="${ancestor}"><p class="${className}${state}"><i class="c">a</i></p></div>`)))
        .join("");

    const read = (html: string, wrap: string, width: number) => {
      const { classes, css } = fixtures().mirrored[title];
      return inFrameAsync([`:where(*)::before { content: ""; }`, css], `<div${wrap}>${markup(classes)}</div>`, (frame) => {
        const names = Object.keys(classes);
        return Array.from(frame.document.querySelectorAll("p")).flatMap((element, index) =>
          (["self", "::before", "child"] as const).map((target) => [
            `${names[Math.floor(index / 4)]}, ${index % 4}, ${target}`,
            target === "child" ? readValues(frame, element.firstElementChild as Element) : readValues(frame, element, target === "self" ? undefined : target),
          ] as const),
        );
      }, { html, width });
    };

    test("the set of styles is whole", () => {
      expect(Object.keys(fixtures().mirrored[title].classes).length).toBeGreaterThan(title === "as atoms" ? 35 : 100);
    });

    for (const width of [400, 1000]) {
      test(`on a page, on an island and by the direction property, ${width}px wide`, async () => {
        const ltr = await read(' lang="en"', "", width);
        const rtl = ltr.map(([name, values]) => [name, swapSides(values)] as const);
        expect(rtl).not.toEqual(ltr);
        expect(await read(' lang="en" dir="rtl"', "", width)).toEqual(rtl);
        expect(await read(' lang="en"', ' dir="rtl"', width)).toEqual(rtl);
        expect(await read(' lang="en"', ' style="direction:rtl"', width)).toEqual(rtl);
        expect(await read(' lang="ar" dir="rtl"', ' dir="ltr"', width)).toEqual(ltr);
      });
    }
  });
}
