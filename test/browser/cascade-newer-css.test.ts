import { describe, expect, test } from "vitest";

import { classOf, cssOf, element, fixtures, inFrameAsync, property, styleRules } from "./cascade-frame";

// Newer CSS in a style under cascade, built through WyW with stylis 4.4.0, with WyW's stylis
// preprocessor on stylis 4.3.6, and with preprocessor: "none", read in every engine of the runner.
const variants = [
  ["stylis 4.4.0", "newer-stylis-4-4-0"],
  ["stylis 4.3.6", "newer-stylis-4-3-6"],
  ['preprocessor: "none"', "newer-none"],
] as const;

const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);

describe.each(variants)("newer CSS under cascade, %s", (label, name) => {
  const cls = (binding: string) => classOf(name, binding);

  test(`@starting-style directly in a style applies when the element is inserted, ${label}`, async () => {
    await inFrameAsync([cssOf(name)], `<div class="${cls("fades")}">a</div>`, (frame) => {
      expect(Number(property(frame, `.${cls("fades")}`, "opacity"))).toBeLessThan(0.1);
    });
  });

  test(`@starting-style around &:popover-open applies after showPopover(), ${label}`, async () => {
    await inFrameAsync([cssOf(name)], `<div popover class="${cls("popover")}">a</div>`, (frame) => {
      const popover = element(frame, `.${cls("popover")}`);
      expect(Number(property(frame, `.${cls("popover")}`, "opacity"))).toBe(0);
      popover.showPopover();
      expect(Number(property(frame, `.${cls("popover")}`, "opacity"))).toBeLessThan(0.1);
      expect(popover.matches(":popover-open")).toBe(true);
    });
  });

  test(`@starting-style around &[open] applies after show(), ${label}`, async () => {
    await inFrameAsync([cssOf(name)], `<dialog class="${cls("details")}">a</dialog>`, (frame) => {
      const dialog = element(frame, `.${cls("details")}`) as HTMLDialogElement;
      dialog.show();
      expect(Number(property(frame, `.${cls("details")}`, "opacity"))).toBeLessThan(0.1);
    });
  });

  test(`@starting-style with &::backdrop applies after showModal(), ${label}`, async () => {
    await inFrameAsync([cssOf(name)], `<dialog class="${cls("details")}">a</dialog>`, (frame) => {
      const dialog = element(frame, `.${cls("details")}`) as HTMLDialogElement;
      dialog.showModal();
      const backdrop = property(frame, `.${cls("details")}`, "background-color", "::backdrop");
      const [red, , blue] = (backdrop.match(/\d+/gu) ?? []).map(Number);
      expect(red).toBeGreaterThan(200);
      expect(blue).toBeLessThan(55);
    });
  });

  test(`anchor-name, position-anchor, anchor() and anchor-size() keep their prefixed names, ${label}`, async () => {
    await inFrameAsync(
      [cssOf(name)],
      `<div class="${cls("anchor")}"></div><div class="${cls("placed")}"></div>`,
      (frame) => {
        expect(property(frame, `.${cls("anchor")}`, "anchor-name")).toBe("--acme-Anchor-A");
        expect(property(frame, `.${cls("placed")}`, "position-anchor")).toBe("--acme-Anchor-A");
        const anchor = element(frame, `.${cls("anchor")}`).getBoundingClientRect();
        const placed = element(frame, `.${cls("placed")}`).getBoundingClientRect();
        near(placed.top, anchor.bottom);
        near(placed.left, anchor.left);
        near(placed.width, anchor.width);
      },
    );
  });

  test(`position-area places the element where the anchor puts it, ${label}`, async () => {
    await inFrameAsync(
      [cssOf(name)],
      `<div class="${cls("anchor")}"></div><div class="${cls("areaPlaced")}"></div>`,
      (frame) => {
        const anchor = element(frame, `.${cls("anchor")}`).getBoundingClientRect();
        const placed = element(frame, `.${cls("areaPlaced")}`).getBoundingClientRect();
        near(placed.top, anchor.bottom);
        near(placed.left, anchor.left);
      },
    );
  });

  test(`anchor-scope keeps an anchor name to its subtree, ${label}`, async () => {
    await inFrameAsync(
      [cssOf(name)],
      `<div class="${cls("scope")}" id="first"><div class="${cls("scopedAnchor")}"></div><div class="${cls("scopedPlaced")}"></div></div>` +
        `<div class="${cls("scope")}" id="second"><div class="${cls("scopedAnchor")}" style="top:80px"></div><div class="${cls("scopedPlaced")}"></div></div>`,
      (frame) => {
        expect(property(frame, "#first", "anchor-scope")).toBe("--acme-Scoped");
        for (const scope of ["#first", "#second"]) {
          const anchor = element(frame, `${scope} .${cls("scopedAnchor")}`).getBoundingClientRect();
          const placed = element(frame, `${scope} .${cls("scopedPlaced")}`).getBoundingClientRect();
          near(placed.top, anchor.bottom);
        }
      },
    );
  });

  test(`a hand-written @position-try inside the library's layer and at the top level applies, ${label}`, async () => {
    for (const handwritten of ["handwritten-position-try-layer", "handwritten-position-try-top"]) {
      await inFrameAsync(
        [cssOf(handwritten), cssOf(name)],
        `<div class="${cls("tryAnchor")}"></div><div class="${cls("tryPlaced")}"></div>`,
        (frame) => {
          expect(element(frame, `.${cls("tryPlaced")}`).getBoundingClientRect().bottom).toBeLessThanOrEqual(
            element(frame, `.${cls("tryAnchor")}`).getBoundingClientRect().top + 1,
          );
        },
        { height: 200 },
      );
    }
  });

  if (name === "newer-none") {
    test(`a @position-try key is a build error, ${label}`, () => {
      expect(fixtures().errors["newer-try-key-none"]).toContain(`uses "@position-try --acme-Flip-Up"`);
    });

    test(`the :global(::view-transition-group()) rule of view-transition-name is dropped, ${label}`, async () => {
      await inFrameAsync([cssOf(name)], `<div class="${cls("transitionName")}">a</div>`, (frame) => {
        expect(property(frame, `.${cls("transitionName")}`, "view-transition-name")).toBe("acme-card");
        expect(styleRules(frame).some((selector) => selector.includes("::view-transition-group"))).toBe(false);
      });
    });
  } else {
    test(`a @position-try key lands in the components layer and its fallback applies, ${label}`, async () => {
      const tryKey = `newer-try-key-${name.slice("newer-".length)}`;
      expect(cssOf(tryKey)).toMatch(/@layer acme\.components\s*\{[^]*@position-try --acme-Flip-Up/u);
      await inFrameAsync(
        [cssOf(name), cssOf(tryKey)],
        `<div class="${cls("tryAnchor")}"></div><div class="${classOf(tryKey, "tryKeyPlaced")}"></div>`,
        (frame) => {
          expect(element(frame, `.${classOf(tryKey, "tryKeyPlaced")}`).getBoundingClientRect().bottom).toBeLessThanOrEqual(
            element(frame, `.${cls("tryAnchor")}`).getBoundingClientRect().top + 1,
          );
        },
        { height: 200 },
      );
    });

    test(`view-transition-name keeps its :global(::view-transition-group()) rule, ${label}`, async () => {
      await inFrameAsync([cssOf(name)], `<div class="${cls("transitionName")}">a</div>`, (frame) => {
        expect(property(frame, `.${cls("transitionName")}`, "view-transition-name")).toBe("acme-card");
        expect(styleRules(frame)).toContain("::view-transition-group(acme-card)");
      });
    });
  }
});
