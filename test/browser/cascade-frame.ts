// Helpers of the cascade cases: an iframe that lives until an asynchronous read finishes, and
// the fixtures that the global setup built.
import { expect, inject } from "vitest";

import { type Frame, renderCase } from "./render";

export const fixtures = () => inject("cascadeFixtures");

/** A length within one pixel of the expected one. */
export const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);

/**
 * The fallback of a @position-try above its anchor applies: the 100px-high
 * element ends at the top of the anchor, which stands at 120px.
 */
export function expectPlacedAbove(placed: DOMRect, anchor: DOMRect): void {
  near(anchor.top, 120);
  near(placed.height, 100);
  near(placed.bottom, anchor.top);
}

/** The CSS of a fixture; fails for a name the global setup did not build. */
export function cssOf(name: string): string {
  const css = fixtures().css[name];
  if (css === undefined) {
    throw new Error(`No CSS fixture ${name}`);
  }
  return css;
}

/** A class name of a fixture by its binding. */
export function classOf(name: string, binding: string): string {
  const value = fixtures().classes[name]?.[binding];
  if (value === undefined || value === "") {
    throw new Error(`No class ${binding} in the fixture ${name}`);
  }
  return value;
}

/**
 * Renders `body` after the sheets, and keeps the iframe until `read` settles.
 *
 * The body's content is set once the sheets are in: `@starting-style` applies only to an element
 * that has no style yet, and WebKit computes styles in `document.close()`. The extra read is for
 * Firefox 162, whose first computed style of a new element gives the end value of its transition.
 */
export function inFrameAsync<T>(
  sheets: readonly string[],
  body: string,
  read: (frame: Frame) => Promise<T> | T,
  options: { readonly html?: string; readonly width?: number; readonly height?: number } = {},
): Promise<T> {
  return renderCase(
    {
      order: "sheets-recalc-body",
      sheets,
      body,
      htmlAttrs: options.html?.trim(),
      bodyAttrs: 'style="margin:0"',
      frameStyle: `width:${options.width ?? 400}px;height:${options.height ?? 300}px`,
    },
    read,
    (frame) => {
      const first = frame.document.body.firstElementChild;
      if (first) {
        void frame.window.getComputedStyle(first).opacity;
      }
    },
  );
}

/** The element of a frame that matches a selector. */
export function element(frame: Frame, selector: string): HTMLElement {
  const found = frame.document.querySelector<HTMLElement>(selector);
  if (!found) {
    throw new Error(`No element matches ${selector}`);
  }
  return found;
}

/** A computed property of an element, trimmed. */
export function property(frame: Frame, selector: string, name: string, pseudo?: string): string {
  return frame.window.getComputedStyle(element(frame, selector), pseudo).getPropertyValue(name).trim();
}

/** Every style rule of the frame's stylesheets, at any depth, with its selector text. */
export function styleRules(frame: Frame): string[] {
  const found: string[] = [];
  const walk = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if ("selectorText" in rule && typeof rule.selectorText === "string") {
        found.push(rule.selectorText);
      }
      // The frame's rules come from another window, so no instanceof check.
      const nested = (rule as { readonly cssRules?: CSSRuleList }).cssRules;
      if (nested !== undefined && nested !== null) {
        walk(nested);
      }
    }
  };
  for (const sheet of Array.from(frame.document.styleSheets)) {
    walk(sheet.cssRules);
  }
  return found;
}

/** The opacity a transition has reached right after its start: near the starting value. */
export function opacityNow(frame: Frame, selector: string): number {
  return Number(property(frame, selector, "opacity"));
}

/** Waits for two animation frames of the frame's window. */
export function nextFrames(frame: Frame): Promise<void> {
  return new Promise((resolve) => {
    frame.window.requestAnimationFrame(() => {
      frame.window.requestAnimationFrame(() => {
        resolve();
      });
    });
  });
}
