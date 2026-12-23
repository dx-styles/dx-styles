// What the tests read from a page of a framework's application.
import type { Browser, Page } from "playwright";

import {
  declaredLayersScript,
  sheetsScript,
  type PageSheet,
} from "../../hosts/hosts.ts";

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

/** The page's `link` and `style` elements in document order, each with the names of its first layer statement. */
export const readSheets = (page: Page): Promise<PageSheet[]> =>
  page.evaluate(sheetsScript);

/** The layers that the page's stylesheets name, in the order that ranks them. */
export const readLayers = (page: Page): Promise<string[]> =>
  page.evaluate(declaredLayersScript);

/** Opens a page in a context of its own, reads it and closes it. Without JavaScript it is the server's HTML. */
export async function withPage(
  browser: Browser,
  url: string,
  javaScript: boolean,
  read: (page: Page) => Promise<void>,
): Promise<void> {
  const context = await browser.newContext({ javaScriptEnabled: javaScript });
  try {
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "networkidle" });
    await read(page);
  } finally {
    await context.close();
  }
}

/** The names of the layer statement that a stylesheet's text opens with; empty when something else is first. */
export function openingStatement(css: string): string[] {
  const text = css.replace(/^(?:\s|\/\*[\s\S]*?\*\/)*/u, "");
  const names = /^@layer ([^{;]+);/u.exec(text)?.[1];
  return names === undefined ? [] : names.split(",").map((name) => name.trim());
}

/**
 * The same for the text of one stylesheet. A minifier may move the rules of a layer to its name in the
 * statement, so that the statement is not one rule any more.
 */
export const declaredLayers = (css: string): string[] => [
  ...new Set(
    [...css.matchAll(/@layer ([^{;]+)[{;]/gu)].flatMap((match) =>
      match[1].split(",").map((name) => name.trim()),
    ),
  ),
];

/** The texts of the `<style>` elements of an HTML page. */
export const inlineStyles = (html: string): string[] =>
  [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gu)].map(
    (match) => match[1],
  );
