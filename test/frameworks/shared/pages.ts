// What the tests read from a page of a framework's application.
import type { Browser, Page } from "playwright";

import { declaredLayersScript } from "../../hosts/hosts.ts";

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
export const readStatements = (page: Page): Promise<string[][]> =>
  page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>(
        'link[rel~="stylesheet"], style',
      ),
    ].map(({ sheet }) => {
      const first = sheet?.cssRules[0];
      return first instanceof CSSLayerStatementRule ? [...first.nameList] : [];
    }),
  );

/** The layers that the page's stylesheets name, in the order that ranks them. */
export const readLayers = (page: Page): Promise<string[]> =>
  page.evaluate(declaredLayersScript);

/** Opens a page in a context of its own, reads it and closes it. Without JavaScript it is the server's HTML. */
export async function withPage<T>(
  browser: Browser,
  url: string,
  javaScript: boolean,
  read: (page: Page) => Promise<T>,
): Promise<T> {
  const context = await browser.newContext({ javaScriptEnabled: javaScript });
  try {
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "networkidle" });
    return await read(page);
  } finally {
    await context.close();
  }
}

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

/** The names of the layer statement that a stylesheet's text opens with; empty when something else is first. */
export function openingStatement(css: string): string[] {
  const text = css.replace(/^(?:\s|\/\*[\s\S]*?\*\/)*/u, "");
  const names = /^@layer ([^{;]+);/u.exec(text)?.[1];
  return names === undefined ? [] : names.split(",").map((name) => name.trim());
}

/**
 * The layers that a stylesheet's text names, in the order it first names them. A minifier may move the
 * rules of a layer to its name in the statement, so that the statement is not one rule any more.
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
