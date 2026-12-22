// Renders stylesheets into a fresh iframe and reads computed styles, so every case starts from an
// empty document.

export interface Frame {
  readonly document: Document;
  readonly window: Window & typeof globalThis;
}

/**
 * How a document and its stylesheets are written into the iframe.
 *
 * - `whole-document`: one `document.write` of the whole document, the sheets as `<style>`
 *   elements in its `<head>`.
 * - `body-then-sheets`: the document with its body, then each sheet appended to the head.
 * - `sheets-recalc-body`: an empty body, the sheets appended to the head, a style recalc, then
 *   the body set through `innerHTML`.
 * - `sheets-body-recalc`: an empty body, the sheets appended to the head, the body set through
 *   `innerHTML`, then a style recalc.
 */
export type WriteOrder =
  | "whole-document"
  | "body-then-sheets"
  | "sheets-recalc-body"
  | "sheets-body-recalc";

export interface CaseDocument {
  readonly order: WriteOrder;
  readonly sheets: readonly string[];
  readonly body: string;
  /** The attributes of `<html>`, as written into its start tag. */
  readonly htmlAttrs?: string;
  /** The attributes of `<body>`, as written into its start tag. */
  readonly bodyAttrs?: string;
  /** The `style` of the iframe; without it the iframe has its default size. */
  readonly frameStyle?: string;
}

function attrs(text: string | undefined): string {
  return text ? ` ${text}` : "";
}

function styleElements(sheets: readonly string[]): string {
  return sheets.map((css) => `<style>${css}</style>`).join("");
}

/** Writes `page` into `iframe` in its write order and returns the iframe's document and window. */
function writeDocument(iframe: HTMLIFrameElement, page: CaseDocument): Frame {
  const frameDocument = iframe.contentDocument;
  const frameWindow = iframe.contentWindow as
    | (Window & typeof globalThis)
    | null;
  if (!frameDocument || !frameWindow) {
    throw new Error("The iframe has no document");
  }
  const whole = page.order === "whole-document";
  const bodyFirst = whole || page.order === "body-then-sheets";
  frameDocument.open();
  frameDocument.write(
    `<!doctype html><html${attrs(page.htmlAttrs)}><head>${
      whole ? styleElements(page.sheets) : ""
    }</head><body${attrs(page.bodyAttrs)}>${
      bodyFirst ? page.body : ""
    }</body></html>`,
  );
  frameDocument.close();
  if (!whole) {
    for (const css of page.sheets) {
      const style = frameDocument.createElement("style");
      style.textContent = css;
      frameDocument.head.appendChild(style);
    }
  }
  // Lays the parent page out, so the frame has its size before a style is computed in it: WebKit
  // gives a new frame a 0x0 viewport until then, and a read of a custom property inside the frame
  // does not lay the parent out, so `@media (min-width: 1px)` would not match. This stands after
  // the sheets, because with a laid out frame WebKit styles the body as soon as the document is
  // closed, and an element that has a style already takes no `@starting-style`.
  iframe.getBoundingClientRect();
  if (page.order === "sheets-recalc-body") {
    void frameWindow.getComputedStyle(frameDocument.body).color;
    frameDocument.body.innerHTML = page.body;
  } else if (page.order === "sheets-body-recalc") {
    frameDocument.body.innerHTML = page.body;
    void frameWindow.getComputedStyle(frameDocument.body).color;
  }
  return { document: frameDocument, window: frameWindow };
}

function appendFrame(frameStyle?: string): HTMLIFrameElement {
  const iframe = document.createElement("iframe");
  if (frameStyle) {
    iframe.style.cssText = frameStyle;
  }
  document.body.appendChild(iframe);
  return iframe;
}

/**
 * Writes `body` into a fresh iframe, appends each stylesheet to its head in order, calls `read`
 * and removes the iframe.
 */
export function inFrame<T>(
  sheets: readonly string[],
  body: string,
  read: (frame: Frame) => T,
): T {
  const iframe = appendFrame();
  try {
    return read(
      writeDocument(iframe, { order: "body-then-sheets", sheets, body }),
    );
  } finally {
    iframe.remove();
  }
}

/**
 * Writes `page` into a fresh iframe in its write order, runs `setup` on it (what a page does after
 * writing its document), awaits `read` and removes the iframe.
 */
export async function renderCase<T>(
  page: CaseDocument,
  read: (frame: Frame) => T | Promise<T>,
  setup?: (frame: Frame) => void,
): Promise<T> {
  const iframe = appendFrame(page.frameStyle);
  try {
    const frame = writeDocument(iframe, page);
    setup?.(frame);
    return await read(frame);
  } finally {
    iframe.remove();
  }
}

/** The computed value of `property` on the first element that matches `selector`. */
export function computed(
  frame: Frame,
  selector: string,
  property: string,
): string {
  const element = frame.document.querySelector(selector);
  if (!element) {
    throw new Error(`No element matches ${selector}`);
  }
  return frame.window.getComputedStyle(element).getPropertyValue(property);
}

/** The computed color of `selector` after rendering `css` with `body`. */
export function colorOf(css: string, body: string, selector: string): string {
  return inFrame([css], body, (frame) => computed(frame, selector, "color"));
}

/** Margin-top and padding-top of `<div class="c m4 p2">` after rendering the sheets in order. */
export function boxOf(sheets: readonly string[]): {
  marginTop: string;
  paddingTop: string;
} {
  return inFrame(sheets, '<div class="c m4 p2">x</div>', (frame) => ({
    marginTop: computed(frame, ".c", "margin-top"),
    paddingTop: computed(frame, ".c", "padding-top"),
  }));
}
