import { describe, expect, test } from "vitest";

import { renderCase, type Frame } from "../render";
import { loadFixture, requireFeatures, type RecordedRead } from "./cases";

interface TextCase {
  readonly name: string;
  readonly kind: "selectorText" | "content" | "part";
  readonly checks?: readonly string[];
  /** The selector that `insertRule` gets, for a selector text row. */
  readonly selector?: string;
  /** A row whose read is recorded and compared with nothing. */
  readonly record?: boolean;
  /** The rules the page inserts before a computed read, in order. */
  readonly rules?: readonly string[];
  readonly expect?: unknown;
}

interface InheritCase {
  readonly name: string;
  readonly checks: readonly string[];
  readonly id: string;
  readonly pseudo: string;
  readonly prop: "backgroundColor" | "color";
  /** The dialog that is open, as a modal, during the read. */
  readonly open?: string;
  readonly expect: string;
}

type Group =
  | { readonly title: string; readonly page: "text"; readonly cases: readonly TextCase[] }
  | {
      readonly title: string;
      readonly page: "inherit";
      readonly sheet: string;
      readonly body: string;
      readonly cases: readonly InheritCase[];
    };

// How an engine reads pseudo-elements: the text it keeps for a selector with a pseudo-element
// (`insertRule`, then `selectorText`, or the name of the error it throws), the box that a one-colon
// `:before` rule styles, the case of `::part()` names, and whether custom properties set above a
// part reach its `::backdrop`, `::picker(select)`, `::picker-icon` and `::checkmark`. Each row
// stands behind the engine's own check of its selector or property and expects what Chrome 158
// gave, except `select::picker-icon:hover`, whose read is recorded in `meta.recorded`.
const fixture = await loadFixture<{ readonly groups: readonly Group[] }>(
  "pseudo-elements.json",
);

const textBody = '<div class="x" id="x">x</div><x-el id="host"></x-el>';

function textPage<T>(read: (frame: Frame) => T, setup?: (frame: Frame) => void): Promise<T> {
  return renderCase({ order: "whole-document", sheets: [""], body: textBody }, read, setup);
}

function sheetOf(frame: Frame): CSSStyleSheet {
  const sheet = frame.document.querySelector("style")?.sheet;
  if (!sheet) {
    throw new Error("The page has no stylesheet");
  }
  return sheet;
}

/** Inserts the rules of a row, as the page does before its computed read. */
function insertRules(frame: Frame, rules: readonly string[]) {
  const sheet = sheetOf(frame);
  for (const rule of rules) {
    sheet.insertRule(rule, sheet.cssRules.length);
  }
}

/** Defines `x-el` with an open shadow root that holds a part named `Label`, as the page does. */
function defineElement(frame: Frame) {
  frame.window.customElements.define(
    "x-el",
    class extends frame.window.HTMLElement {
      constructor() {
        super();
        this.attachShadow({ mode: "open" }).innerHTML = '<span part="Label" id="p">p</span>';
      }
    },
  );
}

/** The page's read of a selector: what `CSS.supports`, `insertRule` and `selectorText` give. */
function readSelector(frame: Frame, selector: string): RecordedRead {
  const sheet = sheetOf(frame);
  let serialized: string | null = null;
  let error: string | null = null;
  try {
    const index = sheet.insertRule(`${selector} { --probe: 1 }`, sheet.cssRules.length);
    serialized = (sheet.cssRules[index] as CSSStyleRule).selectorText;
  } catch (thrown) {
    error = String((thrown as Error).name);
  }
  return {
    supports: frame.window.CSS.supports(`selector(${selector})`),
    serialized,
    error,
  };
}

function readComputed(frame: Frame, entry: TextCase): string {
  if (entry.kind === "content") {
    const element = frame.document.getElementById("x");
    if (!element) throw new Error("No #x on the page");
    return frame.window.getComputedStyle(element, "::before").content;
  }
  const span = frame.document.getElementById("host")?.shadowRoot?.getElementById("p");
  if (!span) throw new Error("No part in the shadow root of #host");
  return frame.window.getComputedStyle(span).color;
}

/** The page's read of a pseudo-element of the inheritance page, with its dialog open. */
function readInherit(frame: Frame, entry: InheritCase): string {
  const dialog = entry.open
    ? (frame.document.getElementById(entry.open) as HTMLDialogElement | null)
    : null;
  dialog?.showModal();
  try {
    const element = frame.document.getElementById(entry.id);
    if (!element) throw new Error(`No #${entry.id} on the page`);
    return frame.window.getComputedStyle(element, entry.pseudo)[entry.prop];
  } catch (thrown) {
    return `error ${(thrown as Error).name}`;
  } finally {
    dialog?.close();
  }
}

for (const group of fixture.groups) {
  describe(group.title, () => {
    if (group.page === "text") {
      for (const entry of group.cases) {
        test(entry.name, async (context) => {
          await requireFeatures(context, entry.checks ?? []);
          if (entry.kind === "selectorText") {
            const read = await textPage((frame) => readSelector(frame, entry.selector ?? ""));
            if (entry.record) {
              context.task.meta.recorded = read;
              return;
            }
            expect({ serialized: read.serialized, error: read.error }).toEqual(entry.expect);
            return;
          }
          const value = await textPage(
            (frame) => readComputed(frame, entry),
            (frame) => {
              if (entry.kind === "part") defineElement(frame);
              insertRules(frame, entry.rules ?? []);
            },
          );
          expect(value).toBe(entry.expect);
        });
      }
    } else {
      for (const entry of group.cases) {
        test(entry.name, async (context) => {
          await requireFeatures(context, entry.checks);
          const value = await renderCase(
            { order: "whole-document", sheets: [group.sheet], body: group.body },
            (frame) => readInherit(frame, entry),
          );
          expect(value).toBe(entry.expect);
        });
      }
    }
  });
}
