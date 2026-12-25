// An application whose own components author their styles: Analog compiles Angular inside Vite, so
// WyW's Vite plugin runs in the application's build, which the Angular CLI has no place for.
import { join } from "node:path";

import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import {
  filesUnder,
  freePort,
  startServer,
  type RunningServer,
} from "../../hosts/hosts.ts";
import { projectRoot } from "../../wyw-transform.ts";
import {
  copyFixtures,
  outsideVitest,
  runModule,
  type Fixtures,
} from "../shared/fixtures.ts";
import {
  declaredLayerOrder,
  leavesOf,
  openingStatement,
  readContracts,
  readStyles,
  withPage,
  type Styles,
} from "../shared/pages.ts";

const root = import.meta.dirname;
const vite = join(root, "node_modules/vite/bin/vite.js");

/** The statement that WyW gives the CSS of every style module. */
const MODULE_LAYERS = ["app.tokens", "app.themes", "app.components"];

/** `/`, a route in the application's entry. */
const HOME: Styles = {
  // A component with its styles in its own module, over the application's reset. Its padding and its
  // corners are the defaults of the application's contracts, which nothing sets.
  "#card>section display": "grid",
  "#card>section padding": "16px",
  "#card>section border-radius": "12px",
  "#card>section outline-color": "rgb(185, 28, 28)",
  // A directive that is copied into the application with its recipe.
  "#button padding": "8px 16px",
  "#button border-radius": "6px",
  "#button background-color": "rgb(24, 24, 27)",
  "#variants padding": "4px 12px",
  "#variants background-color": "rgb(255, 255, 255)",
  // A class of the application's last layer, over the recipe.
  "#square border-radius": "0px",
};

/** `/lazy`, a file route, which Analog loads lazily. */
const LAZY: Styles = { "#panel padding": "24px" };

/** A theme with a name on a card: its value for the card's contract, and its font size over the reset. */
const ROOMY_CARD: Styles = {
  "#roomy-card>section padding": "24px",
  "#roomy-card font-size": "20px",
};

/** The same elements with the application's reset alone. */
const HOME_WITHOUT_STYLES: Styles = {
  "#card>section padding": "0px",
  "#card>section border-radius": "30px",
  "#button padding": "0px",
};
const LAZY_WITHOUT_STYLES: Styles = {
  '#panel[class*="panel_"] padding': "0px",
};

let browser: Browser;
let fixtures: Fixtures;
let app: string;
/** What a plain run gives for the application's contracts, whose module the application builds itself. */
let contracts: Record<string, unknown>;

beforeAll(async () => {
  browser = await chromium.launch();
  fixtures = await copyFixtures(root, ["analog"]);
  app = join(fixtures.dir, "analog");
  await fixtures.install(projectRoot, ["analog"]);
  contracts = await runModule(join(app, "src/app/card-vars.ts"));
  fixtures.script("analog");
});

afterAll(async () => {
  await browser?.close();
});

test("the place of WyW's plugin in `plugins` does not change the build", () => {
  const files = () =>
    ["client", "ssr"].flatMap((folder) =>
      [".css", ".html", ".js"].flatMap((extension) =>
        filesUnder(join(app, "dist", folder), extension),
      ),
    );
  const last = files();
  fixtures.script("analog", "build", ["--config", "vite.wyw-first.config.ts"]);
  expect(files()).toEqual(last);
});

test("every stylesheet of the build names its layers in the order of the statements", () => {
  const sheets = filesUnder(join(app, "dist/client"), ".css").map((css) =>
    declaredLayerOrder(css),
  );
  // The entry's, which starts with the application's statement, and the lazy route's.
  expect(sheets).toHaveLength(2);
  expect(sheets).toContainEqual([
    "reset",
    "app",
    ...MODULE_LAYERS,
    "utilities",
  ]);
  expect(sheets).toContainEqual(["app", ...MODULE_LAYERS]);
});

test("the stylesheets and the JavaScript of the build have the references that a plain run of the contracts gives", () => {
  const client = (extension: string) =>
    filesUnder(join(app, "dist/client"), extension).join("\n");
  const leaves = leavesOf(contracts);
  expect(leaves).toHaveLength(3);
  const css = client(".css");
  for (const leaf of leaves) expect(css).toContain(leaf.replaceAll(", ", ","));
  // The pages cannot show that WyW has replaced the calls: in the browser they would give the same values.
  const js = client(".js");
  expect(leaves.filter((leaf) => js.includes(leaf))).toEqual(leaves);
});

describe.each([
  {
    name: "the built server",
    args: () => ["dist/analog/server/index.mjs"],
    // docs: Analog links the entry's stylesheet in the server's HTML, and the browser loads the
    // stylesheet of a lazy route with its JavaScript.
    firstPaint: { home: HOME, lazy: LAZY_WITHOUT_STYLES },
  },
  {
    name: "the dev server",
    args: (port: number) => [
      vite,
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    // docs: Vite's dev server puts the CSS of every style module on the page with JavaScript.
    firstPaint: { home: HOME_WITHOUT_STYLES, lazy: LAZY_WITHOUT_STYLES },
  },
])("$name", ({ args, firstPaint }) => {
  let server: RunningServer;

  beforeAll(async () => {
    const port = await freePort();
    server = await startServer(
      app,
      process.execPath,
      args(port),
      port,
      outsideVitest,
    );
  });

  afterAll(async () => {
    await server?.stop();
  });

  test.each([
    { expected: firstPaint.home, javaScript: false, route: "" },
    { expected: HOME, javaScript: true, route: "" },
    { expected: firstPaint.lazy, javaScript: false, route: "lazy" },
    { expected: LAZY, javaScript: true, route: "lazy" },
  ])(
    "/$route, JavaScript $javaScript",
    async ({ expected, javaScript, route }) => {
      const url = server.url + route;
      await withPage(browser, url, javaScript, async (page, printed) => {
        // The dev server reloads the first page after it has optimized its dependencies.
        await expect.poll(() => readStyles(page, expected)).toEqual(expected);
        if (route === "")
          await expect.poll(() => readContracts(page)).toEqual(contracts);
        // WyW has replaced every call, for the page and for what it evaluates in development.
        for (const output of [printed.join("\n"), server.output()])
          expect(output).not.toContain("ran at run time");
      });
    },
  );

  test("a named theme of the application sets its values and its other declarations, over the reset", async () => {
    await withPage(browser, server.url, true, async (page) => {
      await expect.poll(() => readStyles(page, ROOMY_CARD)).toEqual(ROOMY_CARD);
      expect(await page.getAttribute("#roomy-card", "class")).toBe(
        "app-roomy-cards",
      );
    });
  });

  test("client navigation loads the styles of the lazy route", async () => {
    await withPage(browser, server.url, true, async (page) => {
      await page.click("#to-lazy");
      await expect.poll(() => readStyles(page, LAZY)).toEqual(LAZY);
      await page.click("#to-home");
      await expect.poll(() => readStyles(page, HOME)).toEqual(HOME);
      expect(await readContracts(page)).toEqual(contracts);
      // The dev server puts the CSS of each style module into a `style` element of its own.
      for (const css of await page.locator("style").allTextContents())
        expect(openingStatement(css)).toEqual(MODULE_LAYERS);
    });
  });
});
