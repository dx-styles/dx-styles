// Where an application puts its layer statement, host by host, and the places that put a kit's CSS
// first with no error. The pages are read in Chromium: the server's with JavaScript off, each route
// after hydration and after a client navigation, and in development after a change of the stylesheet.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";

import { chromium, type Browser, type Page } from "playwright";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  onTestFinished,
  test,
} from "vitest";

import {
  prepareHost,
  readHostPage,
  type RunningServer,
} from "../../hosts/hosts.ts";
import { readLayers, withPage } from "../shared/pages.ts";
import {
  CLASSES,
  hosts,
  KIT_FIRST,
  KITS_FIRST,
  kits,
  order,
  source,
  STATEMENT,
  stylesheets,
  TAILWIND,
  TAILWIND_FIRST,
  UNIVERSE,
  type Host,
  type Mode,
  type Order,
  type Pages,
} from "./hosts.ts";

const rows: readonly Host[] = Object.values(hosts);
const modes = ["dev", "build"] as const;

/** Node's error for the CSS import of a kit; some servers print it in JSON. */
const NO_CSS_IN_NODE = /Unknown file extension \\?"\.css/u;

const outcome = ({ client, server }: Pages) =>
  client !== KIT_FIRST
    ? "leaves the statement first"
    : server === STATEMENT
      ? "puts the kit's CSS first, but only after hydration"
      : "puts the kit's CSS first";

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser.close();
});

/** The copies of the applications, made once each. */
const copies = new Map<Host, Promise<{ readonly dir: string }>>();

function copyOf(host: Host): Promise<{ readonly dir: string }> {
  const copy =
    copies.get(host) ??
    prepareHost(
      `statement-${host.title.replaceAll(/\W+/gu, "-")}`,
      {
        ...host.files,
        // React Router installs isbot into an application that does not name it.
        "package.json": `{ "type": "module", "dependencies": { "isbot": "5.2.5" } }\n`,
      },
      kits,
      source(host),
    );
  copies.set(host, copy);
  return copy;
}

interface Variant {
  readonly stylesheet?: keyof typeof stylesheets;
  /** Changes of the application's own files. */
  readonly edits?: Readonly<Record<string, (text: string) => string>>;
  /** The module of a kit that the application's `kit.js` imports. */
  readonly kit?: string;
  readonly env?: NodeJS.ProcessEnv;
}

/** The variant whose root imports a module that uses a kit above everything else. */
const importAbove = (host: Host, variant: Variant = {}): Variant => ({
  ...variant,
  edits: {
    [host.root]: (text) =>
      text.replace(
        /^ *import /mu,
        `import "./${posix.join(posix.relative(posix.dirname(host.root), host.css), "kit.js")}";\n$&`,
      ),
  },
});

/** Writes a variant over the application, builds it for `build` and starts its server. */
async function start(
  host: Host,
  mode: Mode,
  { edits = {}, env, kit = "acme", stylesheet }: Variant = {},
): Promise<RunningServer & { readonly dir: string }> {
  const { dir } = await copyOf(host);
  const files: Record<string, string> = {
    [join(host.css, "classes.js")]: CLASSES,
    [join(host.css, "global.css")]:
      stylesheets[stylesheet ?? host.stylesheet ?? "plain"],
    [join(host.css, "kit.js")]:
      `import * as kit from "${kit}";\n\nglobalThis.kit = kit;\n`,
  };
  for (const file of [host.root, host.config ?? host.root])
    files[file] = readFileSync(join(source(host), file), "utf8");
  for (const [file, edit] of Object.entries(edits)) {
    const text = edit(files[file]);
    expect(text).not.toBe(files[file]);
    files[file] = text;
  }
  for (const [file, text] of Object.entries(files))
    writeFileSync(join(dir, file), text);

  if (mode === "build") host.build(dir, env);
  const server = await host.serve(dir, mode, env);
  onTestFinished(() => server.stop());
  return { ...server, dir };
}

async function read(page: Page, label: string): Promise<Order> {
  const names = await readLayers(page);
  const declared = [...new Set(names.map((name) => name.split(".")[0]))];
  if ((await page.$("#probe")) === null) return { declared, winners: [] };
  const pairs = Object.entries(
    (await readHostPage(page, UNIVERSE.length, label)).winners,
  );
  const wins = (index: number) =>
    pairs.filter(([, winner]) => winner === String(index)).length;
  return {
    declared,
    winners: UNIVERSE.map((name, index) => ({ index, name }))
      // A pair of layers without a rule on the element has no winner.
      .filter(({ index }) =>
        pairs.every(
          ([pair, winner]) =>
            winner !== "" || !pair.split("-").includes(String(index)),
        ),
      )
      .sort((a, b) => wins(a.index) - wins(b.index))
      .map(({ name }) => name),
  };
}

/** Opens a route, waits until the application runs and reads the page after `then`. */
async function readRoute(
  url: string,
  label: string,
  then: (page: Page) => Promise<unknown> = async () => {},
): Promise<Order> {
  let result: Order | undefined;
  await withPage(browser, url, true, async (page) => {
    await page.waitForSelector("body[data-hydrated]");
    const loaded = await page.evaluate(() => performance.timeOrigin);
    await then(page);
    await page.waitForLoadState("networkidle");
    // Neither a client navigation nor a hot update loads a document.
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(loaded);
    result = await read(page, label);
  });
  return result!;
}

async function readServerPage(url: string, label: string): Promise<Order> {
  let result: Order | undefined;
  await withPage(browser, url, false, async (page) => {
    result = await read(page, label);
  });
  return result!;
}

const click = (route: string) => async (page: Page) => {
  await page.click(`#to-${route}`);
  await page.waitForSelector("#probe");
};

/** Reads every route in each way to get to it. */
async function expectEverywhere(
  host: Host,
  mode: Mode,
  expected: Order,
  variant: Variant = {},
): Promise<void> {
  const { dir, url } = await start(host, mode, variant);
  const label = (what: string) => `${host.title}, ${mode}, ${what}`;
  const server: Record<string, Order> = {};
  const client: Record<string, Order> = {};
  for (const route of host.onServer)
    server[route] = await readServerPage(
      url + route,
      label(`${route} from the server`),
    );
  for (const route of host.routes)
    client[route] = await readRoute(url + route, label(route), (page) =>
      page.waitForSelector("#probe"),
    );
  for (const route of host.linked ?? host.routes) {
    const what = `start to ${route}`;
    client[what] = await readRoute(`${url}start`, label(what), click(route));
  }
  if (mode === "dev")
    client["hot update"] = await readRoute(
      `${url}eager`,
      label("hot update"),
      async (page) => {
        appendFileSync(
          join(dir, host.css, "global.css"),
          "\n@layer app { .app { --updated: yes; } }\n",
        );
        await page.waitForFunction(
          () =>
            getComputedStyle(
              document.querySelector("#probe")!,
            ).getPropertyValue("--updated") !== "",
        );
      },
    );
  const onServer = mode === "dev" ? (host.devServerPage ?? expected) : expected;
  const all = (reads: Record<string, Order>, value: Order) =>
    Object.fromEntries(Object.keys(reads).map((name) => [name, value]));
  expect({ client, server }).toEqual({
    client: all(client, expected),
    server: all(server, onServer),
  });
}

/** Reads the server's page of the eager route, and the page after hydration. */
async function readEager(host: Host, mode: Mode, variant: Variant) {
  const { url } = await start(host, mode, variant);
  const label = `${host.title}, ${mode}, a wrong place`;
  const client = await readRoute(`${url}eager`, label);
  // The server of a client-only application sends no CSS that a page could rank.
  const server =
    host.onServer.length === 0
      ? client
      : await readServerPage(`${url}eager`, label);
  return { client, server };
}

/** The variant whose config does not name the kits. */
const withUnnamedKits = (host: Host): Variant => ({
  edits: {
    [host.config!]: (text) => text.replace('["acme", "northwind"]', "[]"),
  },
});

for (const host of rows)
  describe(host.title, () => {
    for (const mode of modes)
      test(`${mode}: the statement in its place ranks the layers on every page`, async () => {
        await expectEverywhere(host, mode, STATEMENT);
      });

    if (host.tailwind)
      for (const mode of modes)
        test(`${mode}: the statement above \`@import "tailwindcss"\` ranks Tailwind's utilities above the kits`, async () => {
          await expectEverywhere(host, mode, TAILWIND, {
            stylesheet: "tailwind",
          });
        });

    if (host.tailwind)
      test('docs: dev: below `@import "tailwindcss"`, the statement leaves Tailwind\'s utilities below every layer of the kits', async () => {
        const pages = await readEager(host, "dev", {
          stylesheet: "tailwind, the statement below the import",
        });
        expect(pages).toEqual({
          client: TAILWIND_FIRST,
          server: TAILWIND_FIRST,
        });
      });

    for (const [mode, pages] of Object.entries(host.importAbove))
      test(`docs: ${mode}: an import that uses a kit above the statement ${outcome(pages)}`, async () => {
        expect(await readEager(host, mode as Mode, importAbove(host))).toEqual(
          pages,
        );
      });

    for (const [mode, statuses] of Object.entries(host.unnamedKits ?? {}))
      if (statuses === null)
        test(`docs: ${mode}: fails when the config does not name the kits`, async () => {
          await expect(
            start(host, mode as Mode, withUnnamedKits(host)),
          ).rejects.toThrow(NO_CSS_IN_NODE);
        });
      else
        test(`docs: ${mode}: when the config does not name the kits, a route without them answers ${statuses[0]} and one with them ${statuses[1]}`, async () => {
          const variant = withUnnamedKits(host);
          const { output, url } = await start(host, mode as Mode, variant);
          const without = await fetch(`${url}start`);
          const withKits = await fetch(`${url}eager`);
          expect([without.status, withKits.status]).toEqual(statuses);
          // Nuxt's development server writes the error into the page only.
          expect(output() + (await withKits.text())).toMatch(NO_CSS_IN_NODE);
        });
  });

test("docs: Astro: a statement that the layout imports ranks the layers in development, and after the kits in a build", async () => {
  const variant: Variant = {
    edits: {
      [hosts.astro.root]: (text) =>
        text.replace(/^ *<style is:inline>.*\n/mu, ""),
    },
    stylesheet: "plain",
  };
  await expectEverywhere(hosts.astro, "dev", STATEMENT, variant);
  await expectEverywhere(hosts.astro, "build", KITS_FIRST, variant);
});

test("docs: SolidStart: in a build a kit that only the root imports, above the statement, is first", async () => {
  const host = hosts.solidStart;
  const { edits } = importAbove(host);
  const pages = await readEager(host, "build", {
    edits: {
      ...edits,
      [join(host.css, "classes.js")]: () =>
        `export const classes = "reset utilities app acme-final";\n`,
    },
  });
  const expected = order(KIT_FIRST.declared, ["acme", "northwind"]);
  expect(pages).toEqual({ client: expected, server: expected });
});

test("docs: SolidStart: in development the page of a route with the kits has no end, and no error is printed, when the config does not name them", async () => {
  const host = hosts.solidStart;
  const { output, url } = await start(host, "dev", withUnnamedKits(host));
  const page = async () => {
    const signal = AbortSignal.timeout(5_000);
    return (await fetch(`${url}eager`, { signal })).text();
  };
  await expect(page()).rejects.toThrow("timeout");
  expect(output()).not.toMatch(NO_CSS_IN_NODE);
});

test("docs: Nuxt: in development a route without the kits has their CSS before the statement after hydration, until a client navigation loads them", async () => {
  const { url } = await start(hosts.nuxt, "dev");
  // From the first page with the kits on, the server links their CSS on every page.
  await readRoute(`${url}eager`, "Nuxt, dev, eager");
  const server = await readServerPage(`${url}start`, "");
  expect(server.declared).toEqual(STATEMENT.declared);
  const { declared } = await readRoute(`${url}start`, "");
  expect(declared.slice(0, 3).sort()).toEqual([
    "acme",
    "acme-final",
    "northwind",
  ]);
  expect(declared.slice(3)).toEqual(["reset", "utilities", "app"]);
  const label = "Nuxt, dev, start to eager";
  expect(await readRoute(`${url}start`, label, click("eager"))).toEqual(
    STATEMENT,
  );
});

describe("Next.js App Router", () => {
  test.each([
    { expected: KIT_FIRST, host: hosts.nextTurbopack },
    { expected: STATEMENT, host: hosts.nextWebpack },
  ])(
    'docs: $host.title, dev: the kit\'s "use client" module above the statement',
    async ({ expected, host }) => {
      const variant = importAbove(host, { kit: "acme/probe.js" });
      expect(await readEager(host, "dev", variant)).toEqual({
        client: expected,
        server: expected,
      });
    },
  );

  test.each([
    { experimental: { cssChunking: "strict" }, host: hosts.nextWebpack },
    { experimental: { cssChunking: "graph" }, host: hosts.nextTurbopack },
    { experimental: { inlineCss: true }, host: hosts.nextWebpack },
    { experimental: { inlineCss: true }, host: hosts.nextTurbopack },
  ])(
    "$host.title, build: `experimental` $experimental keeps the statement first",
    async ({ experimental, host }) => {
      await expectEverywhere(host, "build", STATEMENT, {
        env: { EXPERIMENTAL: JSON.stringify(experimental) },
      });
    },
  );

  test.each(modes)(
    'docs: %s: Turbopack refuses `experimental.cssChunking: "strict"`',
    async (mode) => {
      const env = { EXPERIMENTAL: `{ "cssChunking": "strict" }` };
      await expect(start(hosts.nextTurbopack, mode, { env })).rejects.toThrow(
        "is only supported with webpack",
      );
    },
  );
});
