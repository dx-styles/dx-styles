import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { chromium, firefox, webkit, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, inject, test } from "vitest";

import {
  APP_CLASS_CALLS,
  HOST_UNIVERSE,
  appStylesModule,
  declaredLayersScript,
  expectedWinners,
  freePort,
  hostKits,
  pairWinnersScript,
  plainHostKits,
  prepareHost,
  runIn,
  saltedAppName,
  startServer,
  type AppCall,
  type RunningServer,
} from "./hosts.ts";

const engines = { chromium, firefox, webkit } as const;
const quiet = { NEXT_TELEMETRY_DISABLED: "1" };

function filesUnder(dir: string, extension: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"));
}

for (const bundler of ["turbopack", "webpack"] as const) {
  describe(`Next.js App Router with ${bundler}, next build and next start`, () => {
    let browser: Browser;
    let server: RunningServer;
    let dir: string;

    beforeAll(async () => {
      ({ dir } = await prepareHost(`next-${bundler}`, { "app/styles.ts": appStylesModule() }, hostKits, "next"));
      runIn(dir, "next", ["build", `--${bundler}`], quiet);
      const port = await freePort();
      server = await startServer(dir, "next", ["start", "-H", "127.0.0.1", "-p", String(port)], port, quiet);
      browser = await engines[inject("hostEngine")].launch();
    });

    afterAll(async () => {
      await browser?.close();
      await server?.stop();
    });

    test("each kind of hashed name of the app module without classNameSlug gets the default salt's name in the server's HTML, the server bundle, the client JS and the CSS", async () => {
      const name = (title: AppCall) => saltedAppName("host-next", "app/styles.ts", title);
      const html = (await Promise.all(["server-only", "client-only"].map(async (route) => (await fetch(new URL(route, server.url))).text()))).join("\n");
      const css = filesUnder(join(dir, ".next/static"), ".css").join("\n");
      const sources = {
        css,
        "client JS": filesUnder(join(dir, ".next/static"), ".js").join("\n"),
        html,
        "server bundle": filesUnder(join(dir, ".next/server"), ".js").join("\n"),
      };
      // The classes, rendered by a server component and by a "use client" component.
      for (const [where, text] of Object.entries(sources)) {
        for (const title of APP_CLASS_CALLS) expect(text.includes(name(title)), `${name(title)} in the ${where}`).toBe(true);
      }
      // The custom property of createVar() and the name of keyframes() are used in the CSS.
      for (const title of ["appVar", "appFade"] as const) expect(css.includes(name(title)), `${name(title)} in the CSS`).toBe(true);
    });

    const through = { "client-only": "a client component", "kit-client": "the kit's \"use client\" component module", "server-only": "server components only" };
    for (const route of ["server-only", "kit-client", "client-only"] as const) {
      for (const javaScriptEnabled of [false, true]) {
        test(`the kits' CSS through ${through[route]}, JavaScript ${javaScriptEnabled ? "on, after hydration" : "off"}: the statement is declared first and the winners follow it, the app with cascade.after: ["northwind"]`, async () => {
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

// The layout, a server component, imports a kit above the application's global CSS. That puts the kit's CSS first
// in `next build`, with Turbopack and with webpack when the kit's CSS comes only through server components.
const LAYOUT_ABOVE = `import { theme as northwindTheme } from "northwind";
import "./globals.css";

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={northwindTheme}>{children}</body>
    </html>
  );
}
`;

/** The names of the first layer statement of the page, in its first stylesheet that has one. */
const firstStatementScript = `(() => {
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) if (rule instanceof CSSLayerStatementRule) return [...rule.nameList];
  }
  return [];
})()`;

for (const bundler of ["turbopack", "webpack"] as const) {
  test(`docs: with ${bundler}, an import that uses the kit above the statement puts the kit's CSS first`, async () => {
    const { dir } = await prepareHost(`next-${bundler}-above`, { "app/layout.jsx": LAYOUT_ABOVE, "app/styles.ts": appStylesModule() }, hostKits, "next");
    runIn(dir, "next", ["build", `--${bundler}`], quiet);
    const port = await freePort();
    const server = await startServer(dir, "next", ["start", "-H", "127.0.0.1", "-p", String(port)], port, quiet);
    const browser = await engines[inject("hostEngine")].launch();
    try {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(new URL("server-only", server.url).href);
      const first: string[] = await page.evaluate(firstStatementScript);
      console.log(`${bundler}, kit import above the statement: first statement ${first.join(", ")}`);
      expect(first).not.toEqual(["acme", "northwind", "app"]);
      // A name that only the kit's own statement has: its sublayers.
      expect(first.some((name) => name.startsWith("northwind."))).toBe(true);
    } finally {
      await browser.close();
      await server.stop();
    }
  });
}

// The layout imports the kit's "use client" component module above the application's global CSS.
const LAYOUT_CLIENT_ABOVE = `import { Probe as NorthwindProbe } from "northwind/probe.js";
import "./globals.css";

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <NorthwindProbe id="kit-above">kit</NorthwindProbe>
        {children}
      </body>
    </html>
  );
}
`;

for (const bundler of ["turbopack", "webpack"] as const) {
  const outcome = bundler === "turbopack" ? "puts the kit's CSS first" : "keeps the application's statement first";
  test(`docs: with ${bundler}, the kit's "use client" module imported above the statement ${outcome}`, async () => {
    const { dir } = await prepareHost(`next-${bundler}-client-above`, { "app/layout.jsx": LAYOUT_CLIENT_ABOVE, "app/styles.ts": appStylesModule() }, hostKits, "next");
    runIn(dir, "next", ["build", `--${bundler}`], quiet);
    const port = await freePort();
    const server = await startServer(dir, "next", ["start", "-H", "127.0.0.1", "-p", String(port)], port, quiet);
    const browser = await engines[inject("hostEngine")].launch();
    try {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(new URL("server-only", server.url).href);
      const first: string[] = await page.evaluate(firstStatementScript);
      console.log(`${bundler}, the kit's "use client" module above the statement: first statement ${first.join(", ")}`);
      if (bundler === "webpack") {
        expect(first).toEqual(["acme", "northwind", "app"]);
      } else {
        expect(first).not.toEqual(["acme", "northwind", "app"]);
        expect(first.some((name) => name.startsWith("northwind."))).toBe(true);
      }
    } finally {
      await browser.close();
      await server.stop();
    }
  });
}

for (const bundler of ["turbopack", "webpack"] as const) {
  test(`with ${bundler} and northwind built without cascade.after, the application's statement still ranks northwind above acme`, async () => {
    const { dir } = await prepareHost(`next-${bundler}-plain`, { "app/styles.ts": appStylesModule() }, plainHostKits, "next");
    runIn(dir, "next", ["build", `--${bundler}`], quiet);
    const port = await freePort();
    const server = await startServer(dir, "next", ["start", "-H", "127.0.0.1", "-p", String(port)], port, quiet);
    const browser = await engines[inject("hostEngine")].launch();
    try {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(new URL("server-only", server.url).href);
      const declared: string[] = await page.evaluate(declaredLayersScript);
      expect(declared.slice(0, 3)).toEqual(["acme", "northwind", "app"]);
      expect(await page.evaluate(pairWinnersScript("#probe", HOST_UNIVERSE.length))).toEqual(expectedWinners(HOST_UNIVERSE.length));
    } finally {
      await browser.close();
      await server.stop();
    }
  });
}
