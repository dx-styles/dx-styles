import { rm } from "node:fs/promises";
import { join } from "node:path";

import { chromium, firefox, webkit, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, inject, test } from "vitest";

import { chainKits } from "../kits.ts";
import {
  CHAIN_UNIVERSE,
  chainExpectations,
  chainStatementStartOf,
  firstLayerStatementScript,
  chainWinners,
  freePort,
  pairWinnersScript,
  prepareHost,
  runIn,
  startServer,
  type RunningServer,
} from "./hosts.ts";

const engines = { chromium, firefox, webkit } as const;

describe("SvelteKit with kits built with cascade.after and no statement of the application", () => {
  let browser: Browser;
  let dir: string;

  beforeAll(async () => {
    ({ dir } = await prepareHost("sveltekit", {}, chainKits));
    runIn(dir, "vite", ["build"]);
    browser = await engines[inject("hostEngine")].launch();
  });

  afterAll(async () => {
    await browser?.close();
  });

  for (const mode of ["vite preview", "vite dev"] as const) {
    describe(mode, () => {
      let server: RunningServer;

      beforeAll(async () => {
        const port = await freePort();
        const args = mode === "vite preview" ? ["preview"] : ["dev"];
        server = await startServer(dir, "vite", [...args, "--host", "127.0.0.1", "--port", String(port), "--strictPort"], port);
      });

      afterAll(async () => {
        await server?.stop();
      });

      for (const route of ["base-first", "dependent-first"]) {
        // The production build gives both routes one stylesheet of the kits; the builds with one
        // route each, below, load the kits in each route's order.
        const loaded = mode === "vite preview" ? "from the stylesheet both routes share" : `imported ${route.replace("-", " ")}`;
        test(`each dependent kit ranks above its bases on the ${route} route, the kits ${loaded}`, async () => {
          const page = await browser.newPage();
          try {
            await page.goto(new URL(route, server.url).href);
            await page.waitForSelector("#probe");
            const winners: Record<string, string> = await page.evaluate(pairWinnersScript("#probe", CHAIN_UNIVERSE.length));
            expect(chainWinners(winners)).toEqual(chainExpectations());
          } finally {
            await page.close();
          }
        });
      }
    });
  }
});

// In a production build both routes share one stylesheet of the kits, so each route is built alone
// here: the stylesheet then follows that route's import order.
describe("SvelteKit production builds with one route each", () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await engines[inject("hostEngine")].launch();
  });

  afterAll(async () => {
    await browser?.close();
  });

  for (const [route, other, first] of [
    ["base-first", "dependent-first", "acme"],
    ["dependent-first", "base-first", "contoso"],
  ] as const) {
    describe(`vite preview, only the ${route.replace("-", " ")} route`, () => {
      let routeDir: string;
      let server: RunningServer;

      beforeAll(async () => {
        ({ dir: routeDir } = await prepareHost(`sveltekit-${route}`, {}, chainKits, "sveltekit"));
        await rm(join(routeDir, "src/routes", other), { force: true, recursive: true });
        runIn(routeDir, "vite", ["build"]);
        const port = await freePort();
        server = await startServer(routeDir, "vite", ["preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], port);
      });

      afterAll(async () => {
        await server?.stop();
      });

      test(`loads the ${first} kit's CSS first, and each dependent kit ranks above its bases`, async () => {
        const page = await browser.newPage();
        try {
          await page.goto(new URL(route, server.url).href);
          await page.waitForSelector("#probe");
          expect(await page.evaluate(firstLayerStatementScript)).toMatch(new RegExp(`^${chainStatementStartOf(first).replaceAll(".", "\\.")}[,;]`, "u"));
          const winners: Record<string, string> = await page.evaluate(pairWinnersScript("#probe", CHAIN_UNIVERSE.length));
          expect(chainWinners(winners)).toEqual(chainExpectations());
        } finally {
          await page.close();
        }
      });
    });
  }
});

describe("SvelteKit production build of the dependent-first route with contoso built without cascade.after", () => {
  // The control: contoso's statement then lacks its bases, and its CSS loads first.
  const plainKits = chainKits.map((spec) =>
    spec.name === "contoso" ? { bases: spec.bases, layer: spec.layer, name: spec.name, publish: null, universe: spec.universe } : spec,
  );
  let browser: Browser;
  let server: RunningServer;

  beforeAll(async () => {
    browser = await engines[inject("hostEngine")].launch();
    const { dir } = await prepareHost("sveltekit-control", {}, plainKits, "sveltekit");
    await rm(join(dir, "src/routes/base-first"), { force: true, recursive: true });
    runIn(dir, "vite", ["build"]);
    const port = await freePort();
    server = await startServer(dir, "vite", ["preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], port);
  });

  afterAll(async () => {
    await server?.stop();
    await browser?.close();
  });

  test("ranks contoso below its bases: pinned", async () => {
    const page = await browser.newPage();
    try {
      await page.goto(new URL("dependent-first", server.url).href);
      await page.waitForSelector("#probe");
      expect(await page.evaluate(firstLayerStatementScript)).toMatch(/^@layercontoso\.tokens[,;]/u);
      const winners: Record<string, string> = await page.evaluate(pairWinnersScript("#probe", CHAIN_UNIVERSE.length));
      const pair = (lower: string, upper: string) =>
        [CHAIN_UNIVERSE.indexOf(lower), CHAIN_UNIVERSE.indexOf(upper)].sort((a, b) => a - b).join("-");
      expect(winners[pair("acme.components", "contoso.components")]).toBe(String(CHAIN_UNIVERSE.indexOf("acme.components")));
    } finally {
      await page.close();
    }
  });
});
