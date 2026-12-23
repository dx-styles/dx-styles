// Where an application puts its layer statement, host by host, and the places that put a kit's CSS
// first with no error. The pages are read in Chromium: the server's with JavaScript off, each route
// after hydration and after a client navigation, and in development after a change of the stylesheet.
import { appendFileSync, cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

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

/** A change of a file of the application. */
type Edit = readonly [file: string, edit: (text: string) => string];

interface Variant {
  readonly stylesheet?: keyof typeof stylesheets;
  readonly edits?: readonly Edit[];
  /** The module of acme that `kit.js`, which the root imports, uses. */
  readonly kit?: string;
  readonly env?: NodeJS.ProcessEnv;
}

/** The root's import of the module that uses a kit. */
const KIT_IMPORT = /^ *import "\.\.?\/kit\.js";\n/mu;

const withoutKit = (host: Host): Edit => [
  host.root,
  (text) => text.replace(KIT_IMPORT, ""),
];

/** Moves the root's import of the kit above everything else. */
const kitAbove = (host: Host): Edit => [
  host.root,
  (text) =>
    text
      .replace(KIT_IMPORT, "")
      .replace(/^ *import /mu, `${KIT_IMPORT.exec(text)![0]}$&`),
];

/** The variant whose statement is in the `global.css` that the root imports, also where its place is the head. */
const importStatement = ({ head }: Host, ...edits: Edit[]): Variant => ({
  edits:
    head === undefined
      ? edits
      : [
          ...edits,
          [head, (text) => text.replace(/^ *<style[^<]*<\/style>\n/mu, "")],
        ],
  stylesheet: "plain",
});

/** Writes a variant over the application, builds it for `build` and starts its server. */
async function start(
  host: Host,
  mode: Mode,
  { edits = [], env, kit = "acme", stylesheet }: Variant = {},
): Promise<RunningServer & { readonly dir: string }> {
  const { dir } = await copyOf(host);
  // Undoes the edits of the variant before.
  cpSync(source(host), dir, { recursive: true });
  const css = join(dir, host.css);
  const own = host.head === undefined ? "plain" : "without the statement";
  writeFileSync(join(css, "classes.js"), CLASSES);
  writeFileSync(join(css, "global.css"), stylesheets[stylesheet ?? own]);
  writeFileSync(
    join(css, "kit.js"),
    `import * as kit from "${kit}";\n\nglobalThis.kit = kit;\n`,
  );
  for (const [file, edit] of edits) {
    const text = readFileSync(join(dir, file), "utf8");
    expect(edit(text)).not.toBe(text);
    writeFileSync(join(dir, file), edit(text));
  }

  if (mode === "build") host.build(dir, env);
  const server = await host.serve(dir, mode, env);
  onTestFinished(() => server.stop());
  return { ...server, dir };
}

const withoutSublayers = (names: readonly string[]) => [
  ...new Set(names.map((name) => name.split(".")[0])),
];

/** Reads a page once `#probe` is there; a page without it, such as an error page, fails the test. */
async function read(page: Page, label: string): Promise<Order> {
  const { declared, winners } = await readHostPage(
    page,
    UNIVERSE.length,
    label,
  );
  const pairs = Object.entries(winners);
  const wins = (index: number) =>
    pairs.filter(([, winner]) => winner === String(index)).length;
  return {
    declared: withoutSublayers(declared),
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
const readRoute = (
  url: string,
  label: string,
  then: (page: Page) => Promise<unknown> = async () => {},
): Promise<Order> =>
  withPage(browser, url, true, async (page) => {
    await page.waitForSelector("body[data-hydrated]");
    const loaded = await page.evaluate(() => performance.timeOrigin);
    await then(page);
    const order = await read(page, label);
    // Neither a client navigation nor a hot update loads a document.
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(loaded);
    return order;
  });

const readServerPage = (url: string, label: string): Promise<Order> =>
  withPage(browser, url, false, (page) => read(page, label));

/** The layers of the server's page, with their sublayers, whether it shows the kits or not. */
const readServerLayers = (url: string): Promise<string[]> =>
  withPage(browser, url, false, readLayers);

const click = (route: string) => (page: Page) => page.click(`#to-${route}`);

/**
 * Checks on the built page of the lazy route that it is lazy. Development serves the same files, and there
 * Nuxt links the kits' CSS on every page.
 */
async function expectLazy({ lazyMark }: Host, url: string): Promise<void> {
  if (lazyMark === undefined) {
    const layers = await readServerLayers(url);
    // Only the routes use northwind.
    expect(layers.filter((name) => name.startsWith("northwind."))).toEqual([]);
  } else expect(await (await fetch(url)).text()).toContain(lazyMark);
}

/** Reads every route in each way to get to it; returns the server's URL. */
async function expectEverywhere(
  host: Host,
  mode: Mode,
  expected: Order,
  variant: Variant = {},
): Promise<string> {
  const { dir, url } = await start(host, mode, variant);
  const label = (what: string) => `${host.title}, ${mode}, ${what}`;
  const server: Record<string, Order> = {};
  const client: Record<string, Order> = {};
  const reads = [
    ...host.onServer.map((route) => async () => {
      const what = label(`${route} from the server`);
      server[route] = await readServerPage(url + route, what);
    }),
    ...host.routes.map((route) => async () => {
      client[route] = await readRoute(url + route, label(route));
    }),
    ...(host.linked ?? host.routes).map((route) => async () => {
      const what = `start to ${route}`;
      client[what] = await readRoute(`${url}start`, label(what), click(route));
    }),
  ];
  // A built server answers a page the same way whatever it has answered before. A development server
  // compiles what the first request for a page needs, and Nuxt's then links more CSS on every page.
  if (mode === "build") await Promise.all(reads.map((run) => run()));
  else for (const run of reads) await run();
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
  if (mode === "build") await expectLazy(host, `${url}lazy`);
  return url;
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

/** The variant whose config does not name the kits, and whose root uses none. */
const withUnnamedKits = (host: Host): Variant => ({
  edits: [
    withoutKit(host),
    [host.config!, (text) => text.replace('["acme", "northwind"]', "[]")],
  ],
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

    for (const [mode, pages] of Object.entries(host.importAbove ?? {}))
      test(`docs: ${mode}: an import that uses a kit above that of the statement ${outcome(pages)}`, async () => {
        const variant = importStatement(host, kitAbove(host));
        expect(await readEager(host, mode as Mode, variant)).toEqual(pages);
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

test("docs: SvelteKit: a statement that the layout imports above a kit ranks the layers in development, and comes after that kit in a build", async () => {
  const variant = importStatement(hosts.sveltekit);
  await expectEverywhere(hosts.sveltekit, "dev", STATEMENT, variant);
  // The layout shares the kit with the routes, so that the kit has a stylesheet of its own.
  await expectEverywhere(hosts.sveltekit, "build", KIT_FIRST, variant);
});

test("docs: Astro: a statement that the layout imports ranks the layers in development, and after the kits in a build", async () => {
  const variant = importStatement(hosts.astro, withoutKit(hosts.astro));
  await expectEverywhere(hosts.astro, "dev", STATEMENT, variant);
  await expectEverywhere(hosts.astro, "build", KITS_FIRST, variant);
});

describe("docs: a plain Vite application whose build gives the kits a chunk of their own", () => {
  const chunk: Edit = [
    "vite.config.js",
    (text) =>
      text.replace(
        "rolldownOptions: {",
        `$& output: { codeSplitting: { groups: [{ name: "kits", test: "node_modules" }] } },`,
      ),
  ];

  test("a statement that the entry imports comes after the kits", async () => {
    const pages = await readEager(hosts.vite, "build", { edits: [chunk] });
    expect(pages.client).toEqual(
      order(["acme", "acme-final", "northwind", "reset", "utilities", "app"]),
    );
  });

  test("a statement in the head of the page stays first", async () => {
    const style = `<style>@layer ${STATEMENT.declared.join(", ")};</style>`;
    const pages = await readEager(hosts.vite, "build", {
      edits: [
        chunk,
        ["eager.html", (text) => text.replace("<body>", `${style}$&`)],
      ],
      stylesheet: "without the statement",
    });
    expect(pages.client).toEqual(STATEMENT);
  });
});

test("docs: SolidStart: in a build a kit that only the root imports, above the statement, is first", async () => {
  const host = hosts.solidStart;
  const pages = await readEager(host, "build", {
    edits: [
      kitAbove(host),
      [
        join(host.css, "classes.js"),
        () => `export const classes = "reset utilities app acme-final";\n`,
      ],
    ],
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
  const { url } = await start(hosts.nuxt, "dev", {
    edits: [withoutKit(hosts.nuxt)],
  });
  // From the first page with the kits on, the server links their CSS on every page.
  await readRoute(`${url}eager`, "Nuxt, dev, eager");
  const server = withoutSublayers(await readServerLayers(`${url}start`));
  expect(server).toEqual(STATEMENT.declared);
  const declared = await withPage(
    browser,
    `${url}start`,
    true,
    async (page) => {
      await page.waitForSelector("body[data-hydrated]");
      return withoutSublayers(await readLayers(page));
    },
  );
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
      const variant = { edits: [kitAbove(host)], kit: "acme/probe.js" };
      expect(await readEager(host, "dev", variant)).toEqual({
        client: expected,
        server: expected,
      });
    },
  );

  test.each([hosts.nextWebpack, hosts.nextTurbopack])(
    "$title, build: with `experimental.inlineCss` the first stylesheet is a `style` element, and the statement stays first",
    async (host) => {
      const url = await expectEverywhere(host, "build", STATEMENT, {
        env: { EXPERIMENTAL: `{ "inlineCss": true }` },
      });
      const first = await withPage(browser, `${url}eager`, false, (page) =>
        page
          .locator('link[rel~="stylesheet"], style')
          .first()
          .evaluate((element) => element.localName),
      );
      expect(first).toBe("style");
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
