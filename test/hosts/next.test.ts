import { chromium, firefox, webkit, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, inject, test } from "vitest";

import {
  HOST_UNIVERSE,
  appStylesModule,
  declaredLayersScript,
  expectedWinners,
  freePort,
  hostKits,
  pairWinnersScript,
  prepareHost,
  runIn,
  startServer,
  type RunningServer,
} from "./hosts.ts";

const engines = { chromium, firefox, webkit } as const;
const quiet = { NEXT_TELEMETRY_DISABLED: "1" };

for (const bundler of ["turbopack", "webpack"] as const) {
  describe(`Next.js App Router with ${bundler}, next build and next start`, () => {
    let browser: Browser;
    let server: RunningServer;

    beforeAll(async () => {
      const { dir } = await prepareHost(`next-${bundler}`, { "app/styles.ts": appStylesModule() }, hostKits, "next");
      runIn(dir, "next", ["build", `--${bundler}`], quiet);
      const port = await freePort();
      server = await startServer(dir, "next", ["start", "-H", "127.0.0.1", "-p", String(port)], port, quiet);
      browser = await engines[inject("hostEngine")].launch();
    });

    afterAll(async () => {
      await browser?.close();
      await server?.stop();
    });

    for (const route of ["server-only", "client-only"]) {
      for (const javaScriptEnabled of [false, true]) {
        test(`the kits' CSS through ${route === "server-only" ? "server components only" : "a client component"}, JavaScript ${javaScriptEnabled ? "on, after hydration" : "off"}: the statement is declared first and the winners follow it, the app with cascade.after: ["northwind"]`, async () => {
          const context = await browser.newContext({ javaScriptEnabled });
          try {
            const page = await context.newPage();
            const errors: string[] = [];
            page.on("console", (message) => {
              if (message.type() === "error") errors.push(message.text());
            });
            await page.goto(new URL(route, server.url).href);
            if (javaScriptEnabled) await page.waitForSelector('body[data-hydrated="yes"]');
            const declared: string[] = await page.evaluate(declaredLayersScript);
            expect(declared.slice(0, 3)).toEqual(["acme", "northwind", "app"]);
            expect(await page.evaluate(pairWinnersScript("#probe", HOST_UNIVERSE.length))).toEqual(expectedWinners(HOST_UNIVERSE.length));
            expect(errors.filter((text) => /hydrat/iu.test(text))).toEqual([]);
          } finally {
            await context.close();
          }
        });
      }
    }
  });
}
