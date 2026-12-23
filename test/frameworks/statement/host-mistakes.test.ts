// What the hosts do when an application puts its layer statement in a wrong place or leaves out a setting.
// This changes with the versions of the hosts, hardly ever with dx-styles, so `bun run test:frameworks`
// leaves this file out and `bun run test:host-mistakes` runs it.
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { readLayers } from "../shared/pages.ts";
import {
  click,
  expectEverywhere,
  openPage,
  readRoute,
  readServerLayers,
  readServerPage,
  setUp,
  start,
  withoutSublayers,
  type Edit,
  type Variant,
} from "./applications.ts";
import {
  hosts,
  KIT_FIRST,
  KITS_FIRST,
  modes,
  order,
  rows,
  STATEMENT,
  TAILWIND_FIRST,
  type Host,
  type Mode,
  type Pages,
} from "./hosts.ts";

setUp("host-mistakes");

/** Node's error for the CSS import of a kit; some servers print it in JSON. */
const NO_CSS_IN_NODE = /Unknown file extension \\?"\.css/u;

const outcome = ({ client, server }: Pages) =>
  client !== KIT_FIRST
    ? "leaves the statement first"
    : server === STATEMENT
      ? "puts the kit's CSS first, but only after hydration"
      : "puts the kit's CSS first";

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
    if (host.tailwind)
      test('dev: below `@import "tailwindcss"`, the statement leaves Tailwind\'s utilities below every layer of the kits', async () => {
        const pages = await readEager(host, "dev", {
          stylesheet: "tailwind, the statement below the import",
        });
        expect(pages).toEqual({
          client: TAILWIND_FIRST,
          server: TAILWIND_FIRST,
        });
      });

    for (const [mode, pages] of Object.entries(host.importAbove ?? {}))
      test(`${mode}: an import that uses a kit above that of the statement ${outcome(pages)}`, async () => {
        const variant = importStatement(host, kitAbove(host));
        expect(await readEager(host, mode as Mode, variant)).toEqual(pages);
      });

    for (const [mode, statuses] of Object.entries(host.unnamedKits ?? {}))
      if (statuses === null)
        test(`${mode}: fails when the config does not name the kits`, async () => {
          await expect(
            start(host, mode as Mode, withUnnamedKits(host)),
          ).rejects.toThrow(NO_CSS_IN_NODE);
        });
      else
        test(`${mode}: when the config does not name the kits, a route without them answers ${statuses[0]} and one with them ${statuses[1]}`, async () => {
          const variant = withUnnamedKits(host);
          const { output, url } = await start(host, mode as Mode, variant);
          const without = await fetch(`${url}start`);
          const withKits = await fetch(`${url}eager`);
          expect([without.status, withKits.status]).toEqual(statuses);
          // Nuxt's development server writes the error into the page only.
          expect(output() + (await withKits.text())).toMatch(NO_CSS_IN_NODE);
        });
  });

test("SvelteKit: a statement that the layout imports above a kit ranks the layers in development, and comes after that kit in a build", async () => {
  const variant = importStatement(hosts.sveltekit);
  await expectEverywhere(hosts.sveltekit, "dev", STATEMENT, variant);
  // The layout shares the kit with the routes, so that the kit has a stylesheet of its own.
  await expectEverywhere(hosts.sveltekit, "build", KIT_FIRST, variant);
});

test("Astro: a statement that the layout imports ranks the layers in development, and after the kits in a build", async () => {
  const variant = importStatement(hosts.astro, withoutKit(hosts.astro));
  await expectEverywhere(hosts.astro, "dev", STATEMENT, variant);
  await expectEverywhere(hosts.astro, "build", KITS_FIRST, variant);
});

describe("a plain Vite application whose build gives the kits a chunk of their own", () => {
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

test("SolidStart: in a build a kit that only the root imports, above the statement, is first", async () => {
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

test("SolidStart: in development the page of a route with the kits has no end, and no error is printed, when the config does not name them", async () => {
  const host = hosts.solidStart;
  const { output, url } = await start(host, "dev", withUnnamedKits(host));
  const page = async () => {
    const signal = AbortSignal.timeout(5_000);
    return (await fetch(`${url}eager`, { signal })).text();
  };
  await expect(page()).rejects.toThrow("timeout");
  expect(output()).not.toMatch(NO_CSS_IN_NODE);
});

test("Nuxt: in development a route without the kits has their CSS before the statement after hydration, until a client navigation loads them", async () => {
  const { url } = await start(hosts.nuxt, "dev", {
    edits: [withoutKit(hosts.nuxt)],
  });
  // From the first page with the kits on, the server links their CSS on every page.
  await readRoute(`${url}eager`, "Nuxt, dev, eager");
  const server = withoutSublayers(await readServerLayers(`${url}start`));
  expect(server).toEqual(STATEMENT.declared);
  const declared = await openPage(`${url}start`, true, async (page) => {
    await page.waitForSelector("body[data-hydrated]");
    return withoutSublayers(await readLayers(page));
  });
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
    '$host.title, dev: the kit\'s "use client" module above the statement',
    async ({ expected, host }) => {
      const variant = { edits: [kitAbove(host)], kit: "acme/probe.js" };
      expect(await readEager(host, "dev", variant)).toEqual({
        client: expected,
        server: expected,
      });
    },
  );

  test.each(modes)(
    '%s: Turbopack refuses `experimental.cssChunking: "strict"`',
    async (mode) => {
      const env = { EXPERIMENTAL: `{ "cssChunking": "strict" }` };
      await expect(start(hosts.nextTurbopack, mode, { env })).rejects.toThrow(
        "is only supported with webpack",
      );
    },
  );
});
