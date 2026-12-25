// The applications of hosts.ts as the tests use them: a copy of each, the variant that a test writes over
// it, its server, and the order of the layers on its pages. The pages are read in Chromium: the server's
// with JavaScript off, each route after hydration and after a client navigation, and in development after
// a change of the stylesheet.
import { appendFileSync, cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, expect, onTestFinished } from "vitest";

import {
  prepareHost,
  readHostPage,
  type RunningServer,
} from "../../hosts/hosts.ts";
import { readLayers, withoutSublayers, withPage } from "../shared/pages.ts";
import {
  CLASSES,
  kits,
  source,
  stylesheets,
  UNIVERSE,
  type Host,
  type Mode,
  type Order,
} from "./hosts.ts";

let browser: Browser;
let copiesName: string;

/**
 * Starts the browser of a test file. The folders of its copies begin with `name`, one for each file, so
 * that the files can run side by side.
 */
export function setUp(name: string): void {
  beforeAll(async () => {
    copiesName = name;
    browser = await chromium.launch();
  });
  afterAll(async () => {
    await browser.close();
  });
}

/** The copies of the applications by their folders, made once each. */
const copies = new Map<string, Promise<{ readonly dir: string }>>();

function copyOf(host: Host): Promise<{ readonly dir: string }> {
  const folder = `${copiesName}-${host.title.replaceAll(/\W+/gu, "-")}`;
  const copy =
    copies.get(folder) ??
    prepareHost(
      folder,
      {
        ...host.files,
        // React Router installs isbot into an application that does not name it.
        "package.json": `{ "type": "module", "dependencies": { "isbot": "5.2.5" } }\n`,
      },
      host.kits ?? kits,
      source(host),
    );
  copies.set(folder, copy);
  return copy;
}

/** A change of a file of the application. */
export type Edit = readonly [file: string, edit: (text: string) => string];

export interface Variant {
  readonly stylesheet?: keyof typeof stylesheets;
  readonly edits?: readonly Edit[];
  /** The module of a kit that `kit.js`, which the root imports, uses. */
  readonly kit?: string;
  readonly env?: NodeJS.ProcessEnv;
}

/** Writes a variant over the application, builds it for `build` and starts its server. */
export async function start(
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

/** Opens a page in the browser of the test file and reads it. */
export const openPage = <T>(
  url: string,
  javaScript: boolean,
  read: (page: Page, printed: string[]) => Promise<T>,
): Promise<T> => withPage(browser, url, javaScript, read);

/** Opens a route, waits until the application runs and reads the page after `then`. */
export const readRoute = (
  url: string,
  label: string,
  then: (page: Page) => Promise<unknown> = async () => {},
): Promise<Order> =>
  openPage(url, true, async (page, printed) => {
    await page.waitForSelector("body[data-hydrated]");
    const loaded = await page.evaluate(() => performance.timeOrigin);
    await then(page);
    const order = await read(page, label);
    // Neither a client navigation nor a hot update loads a document.
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(loaded);
    // The kits are built, and nothing else here calls dx-styles.
    expect(printed.join("\n")).not.toContain("ran at run time");
    return order;
  });

export const readServerPage = (url: string, label: string): Promise<Order> =>
  openPage(url, false, (page) => read(page, label));

/** The layers of the server's page, with their sublayers, whether it shows the kits or not. */
export const readServerLayers = (url: string): Promise<string[]> =>
  openPage(url, false, readLayers);

export const click = (route: string) => (page: Page) =>
  page.click(`#to-${route}`);

/**
 * Checks on the built page of the lazy route that it is lazy. Development serves the same files, and there
 * Nuxt links the kits' CSS on every page.
 */
async function expectLazy(
  { lazyMark }: Host,
  url: string,
  { kit = "acme" }: Variant,
): Promise<void> {
  if (lazyMark === undefined) {
    const layers = await readServerLayers(url);
    // Only the routes use the kit that the root does not use.
    const lazy = kit === "acme" ? "northwind." : "acme.";
    expect(layers.filter((name) => name.startsWith(lazy))).toEqual([]);
  } else expect(await (await fetch(url)).text()).toContain(lazyMark);
}

/** Reads every route in each way to get to it; returns the server's URL. */
export async function expectEverywhere(
  host: Host,
  mode: Mode,
  expected: Order,
  variant: Variant = {},
): Promise<string> {
  const { dir, output, url } = await start(host, mode, variant);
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
  expect(output()).not.toContain("ran at run time");
  if (mode === "build") await expectLazy(host, `${url}lazy`, variant);
  return url;
}
