// Helpers of the cascade cases: an iframe that lives until an asynchronous read finishes, and
// the fixtures that the global setup built.
import { expect, inject } from "vitest";

import type { Frame } from "./render";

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

/** Like `inFrame`, for a read that waits: the iframe stays until `read` settles. */
export async function inFrameAsync<T>(
  sheets: readonly string[],
  body: string,
  read: (frame: Frame) => Promise<T> | T,
  options: { readonly html?: string; readonly width?: number; readonly height?: number } = {},
): Promise<T> {
  const iframe = document.createElement("iframe");
  iframe.style.width = `${options.width ?? 400}px`;
  iframe.style.height = `${options.height ?? 300}px`;
  document.body.appendChild(iframe);
  try {
    const frameDocument = iframe.contentDocument;
    const frameWindow = iframe.contentWindow as (Window & typeof globalThis) | null;
    if (!frameDocument || !frameWindow) {
      throw new Error("The iframe has no document");
    }
    frameDocument.open();
    frameDocument.write(`<!doctype html><html${options.html ?? ""}><head></head><body style="margin:0">${body}</body></html>`);
    frameDocument.close();
    for (const css of sheets) {
      const style = frameDocument.createElement("style");
      style.textContent = css;
      frameDocument.head.appendChild(style);
    }
    // WebKit gives a new frame a 0x0 viewport until its parent is laid out, and a read of a custom
    // property inside it does not lay the parent out. This stands after the sheets: in WebKit an
    // earlier layout would give the body a style without them, and no @starting-style rule applies then.
    iframe.getBoundingClientRect();
    return await read({ document: frameDocument, window: frameWindow });
  } finally {
    iframe.remove();
  }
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
