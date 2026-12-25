// A component library for Svelte, published as `.svelte` files by svelte-package, whose style modules
// WyW's CLI rewrites after it, and a SvelteKit application that uses it and authors styles of its own.
import { join } from "node:path";

import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import {
  filesUnder,
  freePort,
  startServer,
  type RunningServer,
} from "../../hosts/hosts.ts";
import { outsideVitest, type Fixtures } from "../shared/fixtures.ts";
import {
  declaredLayerOrder,
  inlineStyles,
  readContracts,
  readLayers,
  readStyles,
  warnedCalls,
  withoutSublayers,
  withPage,
  type Styles,
} from "../shared/pages.ts";
import {
  buildKit,
  CARDS,
  DIM_THEME,
  expectPublishedNames,
  expectStyleModules,
  publishedContracts,
  STYLES,
} from "./kits.ts";

const vite = join(import.meta.dirname, "node_modules/vite/bin/vite.js");

/** `sveltekit/src/layers.css`, and the statement that every stylesheet of @acme/svelte opens with. */
const APP_LAYERS = ["reset", "acme", "acme-svelte", "app", "acme-final"];
const KIT_LAYERS = [
  "acme",
  "acme-svelte.tokens",
  "acme-svelte.themes",
  "acme-svelte.components",
];
/** The layers that the library's statement declares. */
const KIT_DECLARED = ["acme", "acme-svelte", ...KIT_LAYERS.slice(1)];

const HOME: Styles = {
  ...STYLES,
  // A theme of the application, from its own style module, inside a theme of the kit.
  "#app-theme background-color": "rgb(4, 120, 87)",
};

let browser: Browser;
let fixtures: Fixtures;
let app: string;

beforeAll(async () => {
  browser = await chromium.launch();
  fixtures = await buildKit("kits/acme-svelte", "sveltekit");
  app = join(fixtures.dir, "sveltekit");
  fixtures.script("sveltekit");
});

afterAll(async () => {
  await browser?.close();
});

async function serve(command: "dev" | "preview"): Promise<RunningServer> {
  const port = await freePort();
  return startServer(
    app,
    process.execPath,
    [vite, command, "--host", "127.0.0.1", "--port", String(port)],
    port,
    outsideVitest,
  );
}

const library = () => join(app, "node_modules/@acme/svelte/dist");

/** The application has the contracts of the library's cards. */
async function expectContracts(page: Page): Promise<void> {
  expect(await readContracts(page)).toEqual(
    await publishedContracts(library()),
  );
}

describe("the component library", () => {
  test("publishes components whose style modules WyW has rewritten", async () => {
    await expectStyleModules(library(), KIT_LAYERS);
  });

  test("passes its own specs in jsdom and in Chromium", () => {
    const output = fixtures.script("kits/acme-svelte", "test", [
      "--reporter",
      "verbose",
    ]);
    for (const project of ["jsdom", "browser (chromium)"])
      expect(output).toContain(`✓ |${project}| test/card.spec.ts`);
  });
});

test("the application's build ranks the layers of every stylesheet as a statement does", () => {
  const sheets = filesUnder(join(app, ".svelte-kit/output/client"), ".css").map(
    (css) => declaredLayerOrder(css),
  );
  // The layout with the statement, the page with the application's styles and the two pages with
  // components of the library. Without its `sideEffects` its stylesheets would be one, on every page.
  // Lightning CSS writes the sublayers of @acme/styles where the application's statement names `acme`.
  expect(sheets.map(String).sort()).toEqual([
    String(KIT_DECLARED),
    String(KIT_DECLARED),
    "app,app.tokens,app.themes,app.components",
    "reset,acme,acme.tokens,acme.themes,acme.components,acme-svelte,app,acme-final",
  ]);
});

describe.each(["preview", "dev"] as const)("vite %s", (command) => {
  let server: RunningServer;

  beforeAll(async () => {
    server = await serve(command);
  });

  afterAll(async () => {
    await server?.stop();
  });

  for (const javaScript of [false, true]) {
    test.each([
      { expected: HOME, expectNames: expectPublishedNames, route: "" },
      { expected: CARDS, expectNames: expectContracts, route: "card" },
    ])(
      `/$route is styled, JavaScript ${javaScript ? "on" : "off"}`,
      async ({ expected, expectNames, route }) => {
        await withPage(
          browser,
          server.url + route,
          javaScript,
          async (page) => {
            await expect
              .poll(() => readStyles(page, expected))
              .toEqual(expected);
            expect(withoutSublayers(await readLayers(page))).toEqual(
              APP_LAYERS,
            );
            await expectNames(page);
          },
        );
      },
    );
  }

  test("a named theme of the library sets its values and its other declarations, over the application's reset", async () => {
    await withPage(browser, server.url + "card", true, async (page) => {
      await expect.poll(() => readStyles(page, DIM_THEME)).toEqual(DIM_THEME);
      expect(await page.getAttribute("#dim", "class")).toBe("acme-svelte-dim");
    });
  });

  test("client navigation loads the styles of the next route", async () => {
    await withPage(browser, server.url, true, async (page) => {
      const documentStart = () => page.evaluate(() => performance.timeOrigin);
      const start = await documentStart();
      await page.click("#to-card");
      await expect.poll(() => readStyles(page, CARDS)).toEqual(CARDS);
      await expectContracts(page);
      await page.click("#to-home");
      await expect.poll(() => readStyles(page, HOME)).toEqual(HOME);
      await expectPublishedNames(page);
      expect(withoutSublayers(await readLayers(page))).toEqual(APP_LAYERS);
      // Without the application's client each click would load another document.
      expect(await documentStart()).toBe(start);
    });
  });

  // Two mistakes that leave an element without its styles, with no error in a build. Only a development
  // server says so, in the browser and in its own output. The application's own calls are replaced.
  test("docs: a css() call in a `.svelte` file, and a createVar() in a module that emits no CSS", async () => {
    const url = server.url + "mistakes";
    await withPage(browser, url, true, async (page, printed) => {
      const expected: Styles = {
        // A class of css() at run time starts with `dxs_`, and no stylesheet has such a class.
        '#note[class^="dxs_"] padding': "0px",
        "#stack display": "flex",
        "#stack column-gap": "normal",
      };
      expect(await readStyles(page, expected)).toEqual(expected);
      const warned = command === "dev" ? ["createVar", "css"] : [];
      for (const output of [printed.join("\n"), server.output()])
        expect([...new Set(warnedCalls(output))].sort()).toEqual(warned);
    });
  });
});

test("a production build does not hold the text of the warning about these mistakes", () => {
  const client = filesUnder(join(app, ".svelte-kit/output/client"), ".js");
  expect(client.join("\n")).not.toContain("ran at run time");
});

describe("a production build with `inlineStyleThreshold`", () => {
  test("opens the inlined style with the statement when every stylesheet is inlined", async () => {
    fixtures.script("sveltekit", "build", ["--mode", "inline-all"]);
    const server = await serve("preview");
    try {
      const html = await (await fetch(server.url + "card")).text();
      const styles = inlineStyles(html);
      expect(styles).toHaveLength(1);
      expect(withoutSublayers(declaredLayerOrder(styles[0]))).toEqual(
        APP_LAYERS,
      );
      await withPage(browser, server.url + "card", false, async (page) => {
        expect(await readStyles(page, CARDS)).toEqual(CARDS);
      });
    } finally {
      await server.stop();
    }
  });

  test("docs: puts the small stylesheets of a page before the linked statement, so that the application's reset wins", async () => {
    fixtures.script("sveltekit", "build", ["--mode", "inline-small"]);
    const server = await serve("preview");
    try {
      await withPage(browser, server.url + "card", true, async (page) => {
        expect((await readLayers(page)).slice(0, 6)).toEqual([
          ...KIT_DECLARED,
          "reset",
        ]);
        expect(await readStyles(page, { "#card padding": "" })).toEqual({
          "#card padding": "0px",
        });
      });
    } finally {
      await server.stop();
    }
  });
});
