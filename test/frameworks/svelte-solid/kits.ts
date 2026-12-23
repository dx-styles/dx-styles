// What the tests of both component libraries share. Each library is for one framework and is built on
// @acme/styles, the package of styles of the Angular fixtures: one package serves every framework.
import { cpSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";

import type { Page } from "playwright";
import { expect } from "vitest";

import { filesUnder } from "../../hosts/hosts.ts";
import { projectRoot } from "../../wyw-transform.ts";
import { copyFixtures, runModule, type Fixtures } from "../shared/fixtures.ts";
import {
  COMPACT_BADGE,
  customProperties,
  leavesOf,
  openingStatement,
  type Styles,
} from "../shared/pages.ts";

const root = import.meta.dirname;

/** What the elements with the styles of @acme/styles look like. */
export const STYLES: Styles = {
  // The package over the application's reset, whose selector is more specific.
  "#button padding": "6px 14px",
  "#button border-radius": "6px",
  "#button background-color": "rgb(109, 40, 217)",
  "#variants padding": "2px 8px",
  "#variants background-color": "rgb(229, 231, 235)",
  // The application over the package, and the package's trailing layer over the application.
  "#square border-radius": "0px",
  "#hidden display": "none",
  // A hashed custom property: the package's value, and the one that a component sets.
  "#badge color": "rgb(109, 40, 217)",
  "#badge-color background-color": "rgb(220, 38, 38)",
  // The defaults of two contracts, which nothing sets, and the values that a component sets.
  "#badge padding": "1px 8px",
  "#badge border-radius": "10px",
  "#badge-compact padding": "0px 4px",
  "#badge-compact border-radius": "3px",
  "#dark background-color": "rgb(196, 181, 253)",
};

/** What the cards look like, whose styles are in the component library. */
export const CARDS: Styles = {
  "#card display": "grid",
  "#card padding": "16px",
  "#card outline-color": "rgb(109, 40, 217)",
  "#card>h2 text-align": "center",
  "#card row-gap": "8px",
  // The defaults of the library's own contracts.
  "#card border-radius": "12px",
  "#card>h2 border-radius": "12px",
  "#card>h2 padding": "4px",
  "#card-gap row-gap": "20px",
};

/** What the theme of a component library gives: a token of @acme/styles, the corners of a card and `color-scheme`. */
export const DIM_THEME: Styles = {
  "#dim color-scheme": "dark",
  "#dim-card border-radius": "2px",
  "#dim-card outline-color": "rgb(94, 234, 212)",
};

/** Builds @acme/styles and the component library `kit` over it, and installs both into `app`. */
export async function buildKit(kit: string, app: string): Promise<Fixtures> {
  const fixtures = await copyFixtures(root, [kit, app]);
  const { dir, install, script } = fixtures;
  const styles = "kits/acme-styles";
  await rm(join(dir, styles), { force: true, recursive: true });
  cpSync(join(root, "../angular", styles), join(dir, styles), {
    recursive: true,
  });

  await install(projectRoot, ["kits", app]);
  script(styles);
  await install(join(dir, styles), [kit, app]);
  script(kit);
  await install(join(dir, kit), [app]);
  return fixtures;
}

/**
 * The contracts of the cards, as a plain run of the library's module gives them. The module emits no CSS,
 * and WyW's CLI leaves the calls in it.
 */
export const publishedContracts = (published: string) =>
  runModule(join(published, "card-vars.styles.js"));

/** WyW's CLI has rewritten the style module of the card, and every stylesheet opens with the statement. */
export async function expectStyleModules(
  published: string,
  layers: readonly string[],
): Promise<void> {
  const module = readFileSync(join(published, "card.styles.js"), "utf8");
  expect(module).not.toContain("dx-styles");
  expect(module).toContain('import "./card.styles.css";');
  const [variable, card, title] = [
    ...module.matchAll(/^export const \w+ = "(.+)";$/gmu),
  ].map((match) => match[1]);
  const css = readFileSync(join(published, "card.styles.css"), "utf8");
  for (const text of [`gap:${variable};`, `.${card}{`, `.${title}{`])
    expect(css).toContain(text);
  // WyW has given the stylesheet the references that the calls give at run time.
  const leaves = leavesOf(await publishedContracts(published));
  expect(leaves).toHaveLength(3);
  for (const leaf of leaves) expect(css).toContain(`:${leaf};`);

  for (const sheet of filesUnder(published, ".css"))
    expect(openingStatement(sheet)).toEqual(layers);
}

/** Elements have the names of @acme/styles, which are the same in every build of it and so in every framework. */
export async function expectPublishedNames(page: Page): Promise<void> {
  expect(await page.getAttribute("#button", "class")).toBe(
    "button_b1hq6aze__base button_b1hq6aze__tone-primary button_b1hq6aze__size-md",
  );
  expect(await page.getAttribute("#badge-color", "style")).toContain(
    "--tint_t14m11on:",
  );
  expect(
    customProperties(await page.getAttribute("#badge-compact", "style")),
  ).toEqual(COMPACT_BADGE);
}
