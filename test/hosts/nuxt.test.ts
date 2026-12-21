import { join } from "node:path";

import { chromium, firefox, webkit, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, inject, test } from "vitest";

import { chainKits } from "../kits.ts";
import {
  CHAIN_UNIVERSE,
  chainExpectations,
  chainWinners,
  freePort,
  pairWinnersScript,
  prepareHost,
  runIn,
  startServer,
  type RunningServer,
} from "./hosts.ts";

const engines = { chromium, firefox, webkit } as const;
const quiet = { NUXT_TELEMETRY_DISABLED: "1" };

describe("Nuxt with kits built with cascade.after and no statement of the application", () => {
  let browser: Browser;
  let dir: string;

  beforeAll(async () => {
    ({ dir } = await prepareHost("nuxt", {}, chainKits));
    runIn(dir, "nuxi", ["build"], quiet);
    browser = await engines[inject("hostEngine")].launch();
  });

  afterAll(async () => {
    await browser?.close();
  });

  for (const mode of ["the built server", "nuxi dev"] as const) {
    describe(mode, () => {
      let server: RunningServer;

      beforeAll(async () => {
        const port = await freePort();
        server =
          mode === "the built server"
            ? await startServer(dir, process.execPath, [join(dir, ".output/server/index.mjs")], port, quiet)
            : await startServer(dir, "nuxi", ["dev", "--host", "127.0.0.1", "--port", String(port)], port, quiet);
      });

      afterAll(async () => {
        await server?.stop();
      });

      for (const route of ["base-first", "dependent-first"]) {
        test(`each dependent kit ranks above its bases, the kits imported ${route.replace("-", " ")}`, async () => {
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
