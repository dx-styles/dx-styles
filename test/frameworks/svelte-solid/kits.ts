// What the tests of both component libraries share. Each library is for one framework and is built on
// @acme/styles, the package of styles of the Angular fixtures: one package serves every framework.
import { cpSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import type { Page } from "playwright";
import { expect } from "vitest";

import { filesUnder } from "../../hosts/hosts.ts";
import { projectRoot } from "../../wyw-transform.ts";
import { copyFixtures, type Fixtures } from "../shared/fixtures.ts";
import { openingStatement, type Styles } from "../shared/pages.ts";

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
  "#dark background-color": "rgb(196, 181, 253)",
};

/** What the cards look like, whose styles are in the component library. */
export const CARDS: Styles = {
  "#card display": "grid",
  "#card padding": "16px",
  "#card outline-color": "rgb(109, 40, 217)",
  "#card>h2 text-align": "center",
  "#card row-gap": "8px",
  "#card-gap row-gap": "20px",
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

/** WyW's CLI has rewritten the style module of the card, and every stylesheet opens with the statement. */
export function expectStyleModules(
  published: string,
  layers: readonly string[],
): void {
  const module = readFileSync(join(published, "card.styles.js"), "utf8");
  expect(module).not.toContain("dx-styles");
  expect(module).toContain('import "./card.styles.css";');
  const [variable, card, title] = [
    ...module.matchAll(/^export const \w+ = "(.+)";$/gmu),
  ].map((match) => match[1]);
  const css = readFileSync(join(published, "card.styles.css"), "utf8");
  for (const text of [`gap:${variable};`, `.${card}{`, `.${title}{`])
    expect(css).toContain(text);

  for (const sheet of filesUnder(published, ".css"))
    expect(openingStatement(sheet)).toEqual(layers);
}

/** Elements have the names that @acme/styles publishes, so every framework's library gives the same ones. */
export async function expectPublishedNames(
  page: Page,
  app: string,
): Promise<void> {
  const { button, tint } = (await import(
    pathToFileURL(join(app, "node_modules/@acme/styles/dist/index.js")).href
  )) as { readonly button: () => string; readonly tint: string };
  expect(await page.getAttribute("#button", "class")).toBe(button());
  expect(await page.getAttribute("#badge-color", "style")).toContain(
    tint.slice("var(".length, -1),
  );
}
