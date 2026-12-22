import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { chromium, firefox, webkit, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, inject, test } from "vitest";

import {
  APP_RENDERED_CALLS,
  HOST_UNIVERSE,
  appStylesModule,
  expectedWinners,
  firstStatement,
  freePort,
  hostKits,
  plainHostKits,
  prepareHost,
  readHostPage,
  renderedValues,
  renderedValuesScript,
  runIn,
  saltedAppName,
  startServer,
  type AppCall,
  type RunningServer,
} from "./hosts.ts";

declare module "vitest" {
  export interface ProvidedContext {
    hostEngine: "chromium" | "firefox" | "webkit";
  }
}

const engines = { chromium, firefox, webkit } as const;

function filesUnder(dir: string, extension: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"));
}

describe("React Router 8 in framework mode, built and served by react-router-serve", () => {
  let browser: Browser;
  let server: RunningServer;
  let dir: string;

  beforeAll(async () => {
    ({ dir } = await prepareHost("react-router", { "app/styles.ts": appStylesModule() }));
    runIn(dir, "react-router", ["build"]);
    server = await startServer(dir, "react-router-serve", ["./build/server/index.js"], await freePort());
    browser = await engines[inject("hostEngine")].launch();
  });

  afterAll(async () => {
    await browser?.close();
    await server?.stop();
  });

  const name = (title: AppCall) => saltedAppName("host-react-router", "app/styles.ts", title);

  test("each kind of hashed name of the app module without classNameSlug gets the default salt's name in the server's HTML, the server build, the client JS and the CSS", async () => {
    const html = await (await fetch(server.url)).text();
    const sources = {
      css: filesUnder(join(dir, "build/client"), ".css").join("\n"),
      "client JS": filesUnder(join(dir, "build/client"), ".js").join("\n"),
      html,
      "server build": filesUnder(join(dir, "build/server"), ".js").join("\n"),
    };
    for (const [where, text] of Object.entries(sources)) {
      for (const title of APP_RENDERED_CALLS) expect(text.includes(name(title)), `${name(title)} in the ${where}`).toBe(true);
    }
    const expected = renderedValues(name);
    expect(html).toContain(`data-var="${expected.var}"`);
    expect(html).toContain(`data-keyframes="${expected.keyframes}"`);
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
        const read = await readHostPage(page, HOST_UNIVERSE.length, `React Router, JavaScript ${javaScriptEnabled ? "on" : "off"}`);
        expect(firstStatement(read).slice(0, 3)).toEqual(["acme", "northwind", "app"]);
        expect(read.declared.slice(0, 3)).toEqual(["acme", "northwind", "app"]);
        expect(read.winners).toEqual(expectedWinners(HOST_UNIVERSE.length));
        expect(await page.evaluate(renderedValuesScript)).toEqual(renderedValues(name));
        expect(errors.filter((text) => /hydrat/iu.test(text))).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
});

describe("React Router 8 with northwind built without cascade.after", () => {
  test("the application's statement still ranks northwind above acme, on the server's page", async () => {
    const { dir } = await prepareHost("react-router-plain", { "app/styles.ts": appStylesModule() }, plainHostKits, "react-router");
    runIn(dir, "react-router", ["build"]);
    const server = await startServer(dir, "react-router-serve", ["./build/server/index.js"], await freePort());
    const browser = await engines[inject("hostEngine")].launch();
    try {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(server.url);
      const read = await readHostPage(page, HOST_UNIVERSE.length, "React Router, northwind without cascade.after");
      expect(firstStatement(read).slice(0, 3)).toEqual(["acme", "northwind", "app"]);
      expect(read.declared.slice(0, 3)).toEqual(["acme", "northwind", "app"]);
      expect(read.winners).toEqual(expectedWinners(HOST_UNIVERSE.length));
    } finally {
      await browser.close();
      await server.stop();
    }
  });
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
    // With these built kits the server stops before it listens, on the CSS import of the kit's entry.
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

// Only the root imports the kit, above the application's global CSS; the route imports no kit.
const ROOT_ABOVE = `import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";
import { theme as northwindTheme } from "northwind";

import "./app.css";

export function Layout({ children }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <Meta />
        <Links />
      </head>
      <body className={northwindTheme}>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}
`;

const HOME_WITHOUT_KITS = `export default function Home() {
  return <main id="probe">probe</main>;
}
`;

test("docs: React Router, a kit that only the root imports, above the statement, puts the kit's CSS first", async () => {
  const { dir } = await prepareHost("react-router-root-above", { "app/root.jsx": ROOT_ABOVE, "app/routes/home.jsx": HOME_WITHOUT_KITS, "app/styles.ts": appStylesModule() }, hostKits, "react-router");
  runIn(dir, "react-router", ["build"]);
  const server = await startServer(dir, "react-router-serve", ["./build/server/index.js"], await freePort());
  const browser = await engines[inject("hostEngine")].launch();
  try {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(server.url);
    const first = firstStatement(await readHostPage(page, HOST_UNIVERSE.length, "React Router, kit imported only by the root above the statement"));
    expect(first).not.toEqual(["acme", "northwind", "app"]);
    // A name that only the kit's own statement has: its sublayers.
    expect(first.some((name) => name.startsWith("northwind."))).toBe(true);
  } finally {
    await browser.close();
    await server.stop();
  }
});
