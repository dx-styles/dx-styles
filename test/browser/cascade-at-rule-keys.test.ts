import { describe, expect, test } from "vitest";

import { classOf, cssOf, element, inFrameAsync, property } from "./cascade-frame";

// The at-rule keys of a style under cascade with stylis, read on the built output: each row of
// the at-rule fixture through every minifier at Vite's default CSS target and at a
// nesting-capable one. Every case runs in every engine of the runner.
const minifiers = ["lightningcss-vite", "lightningcss-latest", "esbuild", "cssnano"];
const variants = ["nesting", "vite-default"].flatMap((target) =>
  ["unminified", ...minifiers].map((minifier) => ({ minifier, target })),
);

const fixtureName = (row: string, variant: (typeof variants)[number]) =>
  `row-${row}-${variant.target}${variant.minifier === "unminified" ? "" : `-${variant.minifier}`}`;

describe.each(variants.map((variant) => [`${variant.minifier}, ${variant.target}`, variant] as const))(
  "at-rule keys with stylis, %s",
  (_label, variant) => {
    test("A1: a top-level @keyframes key runs, its animation renamed with it", async () => {
      const name = fixtureName("A1", variant);
      const probe = classOf(name, "probe");
      await inFrameAsync([cssOf(name)], `<div class="${probe}">a</div>`, (frame) => {
        const animations = element(frame, `.${probe}`).getAnimations();
        expect(animations.length).toBe(1);
        expect(property(frame, `.${probe}`, "opacity")).toBe("0.25");
      });
    });

    test("A5: a @font-face key with a data: URL loads its font", async () => {
      const name = fixtureName("A5", variant);
      const probe = classOf(name, "probe");
      await inFrameAsync(
        [cssOf(name)],
        `<span id="font" class="${probe}" style="display:inline-block">iiiiiiiiii</span><br><span id="control" style="display:inline-block;font-family:monospace;font-size:20px">iiiiiiiiii</span>`,
        async (frame) => {
          await frame.document.fonts.load("20px AcmeProbe");
          expect(element(frame, "#font").getBoundingClientRect().width).not.toBe(
            element(frame, "#control").getBoundingClientRect().width,
          );
        },
      );
    });

    test("A6: the initial value of a @property key applies", async () => {
      const name = fixtureName("A6", variant);
      const probe = classOf(name, "probe");
      await inFrameAsync([cssOf(name)], `<div class="${probe}"></div>`, (frame) => {
        expect(property(frame, `.${probe}`, "width")).toBe("4px");
      });
    });

    test("A7: counter() uses the style of a @counter-style key", async () => {
      const name = fixtureName("A7", variant);
      const probe = classOf(name, "probe");
      await inFrameAsync(
        [cssOf(name)],
        `<span id="counter" class="${probe}" style="display:inline-block;font:20px monospace"></span><br><span id="control" style="display:inline-block;font:20px monospace">WWWWWWWWWW</span>`,
        (frame) => {
          expect(element(frame, "#counter").getBoundingClientRect().width).toBe(
            element(frame, "#control").getBoundingClientRect().width,
          );
        },
      );
    });

    test("A11: the fallback of a @position-try key applies", async () => {
      const name = fixtureName("A11", variant);
      const anchor = classOf(name, "anchor");
      const probe = classOf(name, "probe");
      await inFrameAsync(
        [cssOf(name)],
        `<div class="${anchor}"></div><div class="${probe}"></div>`,
        (frame) => {
          // Below the anchor the element would overflow the 200px viewport, so the fallback puts it above.
          expect(element(frame, `.${probe}`).getBoundingClientRect().bottom).toBeLessThanOrEqual(
            element(frame, `.${anchor}`).getBoundingClientRect().top + 1,
          );
        },
        { height: 200 },
      );
    });

    test("A12: a @scope key styles the style's element inside the scope root, not the root's elements inside it", async () => {
      const name = fixtureName("A12", variant);
      const probe = classOf(name, "probe");
      await inFrameAsync(
        [cssOf(name)],
        `<div class="acme-root"><span id="inside" class="${probe}">a</span></div><span id="outside" class="${probe}">b<span id="root-inside" class="acme-root">c</span></span>`,
        (frame) => {
          expect(property(frame, "#inside", "color")).toBe("rgb(10, 20, 30)");
          expect(property(frame, "#outside", "color")).toBe("rgb(0, 0, 0)");
          expect(property(frame, "#root-inside", "color")).toBe("rgb(0, 0, 0)");
        },
      );
    });

    test("A14: @media, @supports, @container, @layer reset and @starting-style keys apply", async () => {
      const name = fixtureName("A14", variant);
      const probe = classOf(name, "probe");
      await inFrameAsync(
        [cssOf(name)],
        `<div style="container-type:inline-size"><div class="${probe}"><p>a</p></div></div>`,
        (frame) => {
          expect(property(frame, `.${probe}`, "color")).toBe("rgb(1, 1, 1)");
          expect(property(frame, `.${probe}`, "background-color")).toBe("rgb(2, 2, 2)");
          expect(property(frame, `.${probe}`, "border-top-color")).toBe("rgb(3, 3, 3)");
          expect(property(frame, `.${probe} > p`, "margin-top")).toBe("5px");
          // A 100s transition from the starting style has just begun.
          expect(Number(property(frame, `.${probe}`, "opacity"))).toBeLessThan(0.1);
        },
      );
    });

    test("A15: @keyframes :global(acme-wave) inside &.acme-on and inside @media runs", async () => {
      const name = fixtureName("A15", variant);
      const probe = classOf(name, "probe");
      await inFrameAsync(
        [cssOf(name)],
        `<div id="state" class="${probe} acme-on">a</div><div id="media" class="${probe} acme-in-media">b</div>`,
        (frame) => {
          for (const selector of ["#state", "#media"]) {
            expect(element(frame, selector).getAnimations().length).toBe(1);
            expect(property(frame, selector, "opacity")).toBe("0.25");
          }
        },
      );
    });
  },
);

describe.each(["vite-default", "nesting"])("P4: the module of row A14 under none, Vite 8 build, %s target", (target) => {
  test("every rule applies, and the @starting-style rule as well", async () => {
    const name = `P4-${target}`;
    const probe = classOf(name, "probe");
    await inFrameAsync(
      [cssOf(name)],
      `<div style="container-type:inline-size"><div class="${probe}"><p>a</p></div></div>`,
      (frame) => {
        expect(property(frame, `.${probe}`, "color")).toBe("rgb(1, 1, 1)");
        expect(property(frame, `.${probe}`, "background-color")).toBe("rgb(2, 2, 2)");
        expect(property(frame, `.${probe}`, "border-top-color")).toBe("rgb(3, 3, 3)");
        expect(property(frame, `.${probe} > p`, "margin-top")).toBe("5px");
        expect(Number(property(frame, `.${probe}`, "opacity"))).toBeLessThan(0.1);
      },
    );
  });
});
