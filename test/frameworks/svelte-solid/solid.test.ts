// A component library for Solid that publishes JSX under the `solid` condition, for the compiler of the
// application, and a compiled build beside it. WyW's CLI rewrites its style modules after tsc. The
// application renders on the server with Solid's Vite plugin.
import { readdirSync, readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { chromium, type Browser } from "playwright";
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
  readContracts,
  readLayers,
  readStyles,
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

/** The statement in `solid/src/Document.tsx`, and the one of @acme/solid. */
const APP_LAYERS = ["reset", "acme", "acme-solid", "app", "acme-final"];
const KIT_LAYERS = [
  "acme",
  "acme-solid.tokens",
  "acme-solid.themes",
  "acme-solid.components",
];
/** The layers that the library's statement declares. */
const KIT_DECLARED = ["acme", "acme-solid", ...KIT_LAYERS.slice(1)];

/** The one page of the application. The cards are in a component that it loads lazily. */
const PAGE: Styles = { ...STYLES, ...CARDS };

let browser: Browser;
let fixtures: Fixtures;
let app: string;

beforeAll(async () => {
  browser = await chromium.launch();
  fixtures = await buildKit("kits/acme-solid", "solid");
  app = join(fixtures.dir, "solid");
  fixtures.script("solid");
});

afterAll(async () => {
  await browser?.close();
});

/** The server that the build wrote, or Vite's development server with more arguments. */
async function serve(
  server: "build" | "dev",
  ...args: string[]
): Promise<RunningServer> {
  const port = await freePort();
  return startServer(
    app,
    process.execPath,
    server === "build"
      ? ["dist/server/node.js"]
      : [vite, "--host", "127.0.0.1", "--port", String(port), ...args],
    port,
    outsideVitest,
  );
}

const kit = () => join(app, "node_modules/@acme/solid/dist");

describe("the component library", () => {
  test("publishes JSX whose style modules WyW has rewritten", async () => {
    await expectStyleModules(join(kit(), "source"), KIT_LAYERS);
  });

  test("gives the compiled build the same names, and its stylesheet as a file of its own", () => {
    const classes = (path: string) =>
      readFileSync(join(kit(), path), "utf8").match(/card(?:Title)?_\w+/gu);
    const names = new Set(classes("source/card.styles.css"));
    expect(names.size).toBe(2);
    expect(new Set(classes("index.css"))).toEqual(names);
    expect(new Set(classes("index.js"))).toEqual(names);
    // An application that takes the compiled build imports @acme/solid/index.css itself.
    expect(readFileSync(join(kit(), "index.js"), "utf8")).not.toContain(".css");
  });
});

test("the application's build ranks the layers of every stylesheet as a statement does", () => {
  const sheets = filesUnder(join(app, "dist/client"), ".css").map((css) =>
    declaredLayerOrder(css),
  );
  // The stylesheet of the lazy component, and the entry's, which starts with @acme/styles.
  expect(sheets).toHaveLength(2);
  expect(sheets).toContainEqual(KIT_DECLARED);
  expect(sheets).toContainEqual([
    "acme",
    "acme.tokens",
    "acme.themes",
    "acme.components",
    "acme-final",
    "reset",
    "app",
  ]);
});

test("the application's build loads the card's stylesheet with the lazy component only", () => {
  // Without the library's `sideEffects` its stylesheet would be in a chunk that the entry imports.
  expect(readdirSync(join(app, "dist/client/assets"))).toContainEqual(
    expect.stringMatching(/^Cards-.+\.css$/u),
  );
});

describe.each([
  { kind: "build", title: "the server that the build wrote" },
  { kind: "dev", title: "Vite's development server" },
] as const)("$title", ({ kind }) => {
  let server: RunningServer;

  beforeAll(async () => {
    server = await serve(kind);
  });

  afterAll(async () => {
    await server?.stop();
  });

  test.each([
    { clicked: "rgb(109, 40, 217)", javaScript: false, title: "off" },
    { clicked: "rgb(229, 231, 235)", javaScript: true, title: "on" },
  ])("the page is styled, JavaScript $title", async (row) => {
    await withPage(browser, server.url, row.javaScript, async (page) => {
      // The click gives the button another variant, by the client alone. When the client fails, the
      // server's HTML stays on the page and has the other styles.
      await page.click("#click");
      const expected = { ...PAGE, "#click background-color": row.clicked };
      await expect.poll(() => readStyles(page, expected)).toEqual(expected);
      expect(withoutSublayers(await readLayers(page))).toEqual(APP_LAYERS);
      await expectPublishedNames(page);
      // The server's values, or the client's, which writes them after the click.
      expect(await readContracts(page)).toEqual({
        ...(await publishedContracts(join(kit(), "source"))),
        saved: row.javaScript,
      });
    });
  });

  test("a named theme of the library sets its values and its other declarations, over the application's reset", async () => {
    await withPage(browser, server.url, true, async (page) => {
      await expect.poll(() => readStyles(page, DIM_THEME)).toEqual(DIM_THEME);
      expect(await page.getAttribute("#dim", "class")).toBe("acme-solid-dim");
    });
  });
});

describe("docs: the first paint in development", () => {
  test("lacks the CSS that the library's modules import, without `css.devInline`", async () => {
    const server = await serve("dev", "--mode", "without-dev-inline");
    try {
      for (const [javaScript, padding] of [
        [false, "0px"],
        [true, "16px"],
      ] as const)
        await withPage(browser, server.url, javaScript, async (page) => {
          const expected: Styles = {
            "#button padding": "6px 14px",
            "#card padding": padding,
          };
          await expect.poll(() => readStyles(page, expected)).toEqual(expected);
        });
    } finally {
      await server.stop();
    }
  });

  test("has the CSS of a lazy component above a statement that the application imports, so that its reset wins", async () => {
    const src = join(app, "src");
    const document = await readFile(join(src, "Document.tsx"), "utf8");
    const [style, statement] = /<style>(.+)<\/style>/u.exec(document)!;
    await writeFile(join(src, "Document.tsx"), document.replace(style, ""));
    await writeFile(join(src, "layers.css"), statement);
    const entry = await readFile(join(src, "App.tsx"), "utf8");
    await writeFile(join(src, "App.tsx"), `import "./layers.css";\n${entry}`);

    const server = await serve("dev");
    try {
      await withPage(browser, server.url, false, async (page) => {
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
