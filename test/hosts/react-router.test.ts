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

declare module "vitest" {
  export interface ProvidedContext {
    hostEngine: "chromium" | "firefox" | "webkit";
  }
}

const engines = { chromium, firefox, webkit } as const;

describe("React Router 8 in framework mode, built and served by react-router-serve", () => {
  let browser: Browser;
  let server: RunningServer;

  beforeAll(async () => {
    const { dir } = await prepareHost("react-router", { "app/styles.ts": appStylesModule() });
    runIn(dir, "react-router", ["build"]);
    server = await startServer(dir, "react-router-serve", ["./build/server/index.js"], await freePort());
    browser = await engines[inject("hostEngine")].launch();
  });

  afterAll(async () => {
    await browser?.close();
    await server?.stop();
  });

  for (const javaScriptEnabled of [false, true]) {
    test(`with JavaScript ${javaScriptEnabled ? "on, after hydration" : "off, the server's page"}, the statement is declared first and the winners follow it, the app with cascade.after: ["northwind"]`, async () => {
      const context = await browser.newContext({ javaScriptEnabled });
      try {
        const page = await context.newPage();
        const errors: string[] = [];
        page.on("console", (message) => {
          if (message.type() === "error") errors.push(message.text());
        });
        await page.goto(server.url);
        if (javaScriptEnabled) await page.waitForSelector('#probe[data-hydrated="yes"]');
        const declared: string[] = await page.evaluate(declaredLayersScript);
        expect(declared.slice(0, 3)).toEqual(["acme", "northwind", "app"]);
        expect(await page.evaluate(pairWinnersScript("#probe", HOST_UNIVERSE.length))).toEqual(expectedWinners(HOST_UNIVERSE.length));
        expect(errors.filter((text) => /hydrat/iu.test(text))).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
});

describe("React Router 8 without the kits in ssr.noExternal", () => {
  test("records the error: react-router-serve cannot load the kit's CSS import", async () => {
    const { dir } = await prepareHost("react-router-external", {
      "app/styles.ts": appStylesModule(),
      "vite.config.js": `import { reactRouter } from "@react-router/dev/vite";
import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [wyw({ displayName: true, include: [/app\\/.*\\.ts$/], processors: { dxStyles: { cascade: { layer: "app", after: ["northwind"] } } } }), reactRouter()],
});
`,
    }, hostKits, "react-router");
    runIn(dir, "react-router", ["build"]);
    // The records of 06-verification saw React Router 8.5.4 answer 500 on each route with hand-written kits; with
    // these built kits the server stops before it listens, on the CSS import of the kit's entry.
    const error = await startServer(dir, "react-router-serve", ["./build/server/index.js"], await freePort()).then(
      async (server) => {
        await server.stop();
        return "";
      },
      (reason: unknown) => String(reason),
    );
    console.log(`React Router without ssr.noExternal: ${error.split("\n").find((line) => line.includes("TypeError")) ?? "no error"}`);
    expect(error).toMatch(/Unknown file extension "\.css"/u);
  });
});
