// The rows of a host that serves the chain and the diamond of kits without a statement of the
// application: SvelteKit and Nuxt. Each host gives its commands and where its routes lie.
import { rm } from "node:fs/promises";
import { join } from "node:path";

import { chromium, firefox, webkit, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, inject, test } from "vitest";

import { chainKits, type KitSpec } from "../kits.ts";
import {
  CHAIN_UNIVERSE,
  chainExpectations,
  chainStatementStartOf,
  chainWinners,
  firstStatement,
  freePort,
  prepareHost,
  readHostPage,
  type PageRead,
  type RunningServer,
} from "./hosts.ts";

const engines = { chromium, firefox, webkit } as const;

export type ChainHostMode = "dev" | "production";

export interface ChainHost {
  /** The host's name in the titles: `Nuxt`. */
  readonly title: string;
  /** The folder of its sources under test/hosts/apps/. */
  readonly app: string;
  /** How the titles name the server of each mode: `the built server`, `nuxi dev`. */
  readonly modes: Readonly<Record<ChainHostMode, string>>;
  /** The path of a route's source in the copy: `app/pages/base-first.vue`. */
  route(route: string): string;
  /** Builds the copy for production. */
  build(dir: string): void;
  /** Serves the copy in a mode on a port. */
  start(dir: string, mode: ChainHostMode, port: number): Promise<RunningServer>;
}

const ROUTES = ["base-first", "dependent-first"] as const;
type Route = (typeof ROUTES)[number];
const otherRoute = (route: Route): Route =>
  route === "base-first" ? "dependent-first" : "base-first";

/** Reads a route of a running server in a new page of the browser. */
async function readRoute(
  browser: Browser,
  server: RunningServer,
  route: Route,
  label: string,
): Promise<PageRead> {
  const page = await browser.newPage();
  try {
    await page.goto(new URL(route, server.url).href);
    return await readHostPage(page, CHAIN_UNIVERSE.length, label);
  } finally {
    await page.close();
  }
}

/** A production build of the copy with only `route` left, served for the tests of `body`. */
function describeOneRouteBuild(
  host: ChainHost,
  title: string,
  folder: string,
  route: Route,
  kits: readonly KitSpec[],
  body: (read: () => Promise<PageRead>) => void,
): void {
  describe(title, () => {
    let browser: Browser;
    let server: RunningServer;

    beforeAll(async () => {
      browser = await engines[inject("hostEngine")].launch();
      const { dir } = await prepareHost(folder, {}, kits, host.app);
      await rm(join(dir, host.route(otherRoute(route))), {
        force: true,
        recursive: true,
      });
      host.build(dir);
      server = await host.start(dir, "production", await freePort());
    });

    afterAll(async () => {
      await server?.stop();
      await browser?.close();
    });

    body(() => readRoute(browser, server, route, `${title}, ${route}`));
  });
}

export function describeChainHost(host: ChainHost): void {
  describe(`${host.title} with kits built with cascade.after and no statement of the application`, () => {
    let browser: Browser;
    let dir: string;

    beforeAll(async () => {
      ({ dir } = await prepareHost(host.app, {}, chainKits));
      host.build(dir);
      browser = await engines[inject("hostEngine")].launch();
    });

    afterAll(async () => {
      await browser?.close();
    });

    for (const mode of ["production", "dev"] as const) {
      describe(host.modes[mode], () => {
        let server: RunningServer;

        beforeAll(async () => {
          server = await host.start(dir, mode, await freePort());
        });

        afterAll(async () => {
          await server?.stop();
        });

        for (const route of ROUTES) {
          // The production build gives both routes one stylesheet of the kits; the builds with one
          // route each, below, load the kits in each route's order.
          const loaded =
            mode === "production"
              ? "from the stylesheet both routes share"
              : `imported ${route.replace("-", " ")}`;
          test(`each dependent kit ranks above its bases on the ${route} route, the kits ${loaded}`, async () => {
            const read = await readRoute(
              browser,
              server,
              route,
              `${host.title}, ${host.modes[mode]}, ${route}`,
            );
            expect(chainWinners(read.winners)).toEqual(chainExpectations());
          });
        }
      });
    }
  });

  // In a production build both routes share one stylesheet of the kits, so each route is built alone
  // here: the stylesheet then follows that route's import order.
  describe(`${host.title} production builds with one route each`, () => {
    for (const [route, first] of [
      ["base-first", "acme"],
      ["dependent-first", "contoso"],
    ] as const) {
      describeOneRouteBuild(
        host,
        `${host.modes.production}, only the ${route.replace("-", " ")} route`,
        `${host.app}-${route}`,
        route,
        chainKits,
        (read) => {
          test(`loads the ${first} kit's CSS first, and each dependent kit ranks above its bases`, async () => {
            const page = await read();
            const start = chainStatementStartOf(first);
            expect(firstStatement(page).slice(0, start.length)).toEqual(start);
            expect(chainWinners(page.winners)).toEqual(chainExpectations());
          });
        },
      );
    }
  });

  // The control: contoso's statement then lacks its bases, and its CSS loads first.
  const plainKits = chainKits.map((spec) =>
    spec.name === "contoso"
      ? {
          bases: spec.bases,
          layer: spec.layer,
          name: spec.name,
          publish: null,
          universe: spec.universe,
        }
      : spec,
  );
  describeOneRouteBuild(
    host,
    `${host.title} production build of the dependent-first route with contoso built without cascade.after`,
    `${host.app}-control`,
    "dependent-first",
    plainKits,
    (read) => {
      test("ranks contoso below its bases: pinned", async () => {
        const page = await read();
        expect(firstStatement(page)[0]).toBe("contoso.tokens");
        const pair = (lower: string, upper: string) =>
          [CHAIN_UNIVERSE.indexOf(lower), CHAIN_UNIVERSE.indexOf(upper)]
            .sort((a, b) => a - b)
            .join("-");
        expect(
          page.winners[pair("acme.components", "contoso.components")],
        ).toBe(String(CHAIN_UNIVERSE.indexOf("acme.components")));
      });
    },
  );
}
