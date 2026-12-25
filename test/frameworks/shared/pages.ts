// What the tests read from a page of a framework's application.
import type { Browser, Page } from "playwright";

import { declaredLayersScript, readSheets } from "../../hosts/hosts.ts";

export { declaredLayerOrder, openingStatement } from "../../cascade-css.ts";

/** Computed values by element and property: `{ "#button padding-top": "6px" }`. */
export type Styles = Readonly<Record<string, string>>;

/** The computed values of the elements and properties that `expected` names. */
export async function readStyles(
  page: Page,
  expected: Styles,
): Promise<Styles> {
  return page.evaluate(
    (keys) =>
      Object.fromEntries(
        keys.map((key) => {
          const [selector, property] = key.split(" ");
          const element = document.querySelector(selector);
          return [
            key,
            element === null
              ? "no such element"
              : getComputedStyle(element).getPropertyValue(property),
          ];
        }),
      ),
    Object.keys(expected),
  );
}

/**
 * The names of the layer statement that each `link` and `style` element of the page opens with, in document
 * order; empty when something else is first.
 */
export const readStatements = async (page: Page): Promise<string[][]> =>
  (await readSheets(page)).map(({ statement }) => [...statement]);

/** The layers that the page's stylesheets name, in the order that ranks them. */
export const readLayers = (page: Page): Promise<string[]> =>
  page.evaluate(declaredLayersScript);

/** The top-level layers of a list. A minifier may write the sublayers of one between two others. */
export const withoutSublayers = (names: readonly string[]) => [
  ...new Set(names.map((name) => name.split(".")[0])),
];

/**
 * Opens a page in a context of its own, reads it and closes it. Without JavaScript it is the server's HTML.
 * `printed` gets the messages of its console.
 */
export async function withPage<T>(
  browser: Browser,
  url: string,
  javaScript: boolean,
  read: (page: Page, printed: string[]) => Promise<T>,
): Promise<T> {
  const context = await browser.newContext({ javaScriptEnabled: javaScript });
  try {
    const page = await context.newPage();
    const printed: string[] = [];
    page.on("console", (message) => printed.push(message.text()));
    await page.goto(url, { waitUntil: "networkidle" });
    return await read(page, printed);
  } finally {
    await context.close();
  }
}

/**
 * The functions of dx-styles that warn in this output, of a server or of a page's console: a call of
 * them ran that the build plugin did not process.
 */
export const warnedCalls = (output: string): string[] =>
  [...output.matchAll(/^dx-styles: (\w+)\(\) ran at run time/gmu)].map(
    ([, call]) => call,
  );

/** The token contracts that a page prints into `#contracts`: what they are at run time in the application's build. */
export const readContracts = async (page: Page): Promise<unknown> =>
  JSON.parse((await page.textContent("#contracts")) ?? "");

/** The reference of every leaf of some contracts. */
export const leavesOf = (contracts: Readonly<Record<string, unknown>>) =>
  JSON.stringify(contracts).match(/var\([^"]+/gu) ?? [];

/**
 * What `compactBadge` of @acme/styles sets: one `assignVars()` on a hashed contract. Every test that uses
 * the package builds it anew, and the names are the same in every build and in every framework.
 */
export const COMPACT_BADGE: Readonly<Record<string, string>> = {
  "--acme-badge-internal-2pjpoc": "0px 4px",
  "--acme-badge-internal-iafasa": "3px",
};

/** The custom properties that the text of a `style` attribute sets. */
export const customProperties = (
  style: string | null | undefined,
): Record<string, string> =>
  Object.fromEntries(
    [...(style ?? "").matchAll(/(--[\w-]+): *([^;]+)/gu)].map(
      ([, name, value]) => [name, value],
    ),
  );

/** The texts of the `<style>` elements of an HTML page. */
export const inlineStyles = (html: string): string[] =>
  [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gu)].map(
    (match) => match[1],
  );
