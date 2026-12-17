// Renders stylesheets into a fresh iframe and reads computed styles, so every case starts from an
// empty document.

export interface Frame {
  readonly document: Document;
  readonly window: Window & typeof globalThis;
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
  const iframe = document.createElement("iframe");
  document.body.appendChild(iframe);
  try {
    const frameDocument = iframe.contentDocument;
    const frameWindow = iframe.contentWindow as
      | (Window & typeof globalThis)
      | null;
    if (!frameDocument || !frameWindow) {
      throw new Error("The iframe has no document");
    }
    frameDocument.open();
    frameDocument.write(
      `<!doctype html><html><head></head><body>${body}</body></html>`,
    );
    frameDocument.close();
    for (const css of sheets) {
      const style = frameDocument.createElement("style");
      style.textContent = css;
      frameDocument.head.appendChild(style);
    }
    return read({ document: frameDocument, window: frameWindow });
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
