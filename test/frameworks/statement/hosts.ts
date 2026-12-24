// The applications that the statement's place is read in: one entry per host, with what differs
// between them. An application is copied from its folder here into test/hosts/.tmp/, so that its host
// resolves from the lockfile of test/hosts, with the kits installed as packed tarballs.
import { join } from "node:path";

import {
  freePort,
  runIn,
  startServer,
  type RunningServer,
} from "../../hosts/hosts.ts";
import { pairValues, type KitSpec } from "../../kits.ts";
import { outsideVitest } from "../shared/fixtures.ts";

export const modes = ["dev", "build"] as const;
export type Mode = (typeof modes)[number];

/** How a page ranks the layers. */
export interface Order {
  /** The layers that the page's stylesheets name, without their sublayers, in the order that ranks them. */
  readonly declared: readonly string[];
  /** The layers of `UNIVERSE` with a rule on the element, from the one that loses to all to the one that wins. */
  readonly winners: readonly string[];
}

/** The order of the server's page and that of the page after hydration. */
export interface Pages {
  readonly server: Order;
  readonly client: Order;
}

export interface Host {
  readonly title: string;
  /** The folder of the application's sources, beside this file. */
  readonly app: string;
  /** The folder of `global.css` and of the modules that import the kits. */
  readonly css: string;
  /**
   * The module of the root layout or route, which uses acme, as the routes do. It imports `global.css` above that,
   * except in Nuxt, whose config names the file.
   */
  readonly root: string;
  /** The file with the statement in a `style` element of its head; without it the statement opens `global.css`. */
  readonly head?: string;
  /** The routes that show the kits. */
  readonly routes: readonly string[];
  /** Those that the start route, which uses no kit itself, links to; all of them by default. */
  readonly linked?: readonly string[];
  /** Those whose elements are in the server's HTML. */
  readonly onServer: readonly string[];
  /** What a lazy import puts into the built page of the lazy route; by default it leaves the kits' CSS out of the page. */
  readonly lazyMark?: string;
  /** Files that this host needs beside the application's sources. */
  readonly files?: Readonly<Record<string, string>>;
  /** Whether the config runs Tailwind CSS. */
  readonly tailwind?: boolean;
  /** The kits of the application; `kits` by default. */
  readonly kits?: readonly KitSpec[];
  /** The server's page in development, where it is not as the statement ranks the layers. */
  readonly devServerPage?: Order;
  /** The pages when the root imports the kit above the statement. */
  readonly importAbove?: Partial<Record<Mode, Pages>>;
  /** The config that names the kits, so that the server's code has them bundled and Node imports no CSS. */
  readonly config?: string;
  /**
   * The statuses of a route without the kits and of one with them when the config does not name them;
   * null when the build fails.
   */
  readonly unnamedKits?: Partial<
    Record<Mode, readonly [number, number] | null>
  >;
  readonly build: (dir: string, env?: NodeJS.ProcessEnv) => string;
  readonly serve: (
    dir: string,
    mode: Mode,
    env?: NodeJS.ProcessEnv,
  ) => Promise<RunningServer>;
}

/** The layers that the pages rank. The kits' own layers come from their builds. */
export const UNIVERSE = [
  "reset",
  "acme.themes",
  "acme.components",
  "northwind.themes",
  "northwind.components",
  "utilities",
  "app",
  "acme-final",
];

export const kits: readonly KitSpec[] = [
  {
    clientComponent: true,
    final: "acme-final",
    layer: "acme",
    name: "acme",
    universe: UNIVERSE,
  },
  {
    after: ["acme"],
    bases: ["acme"],
    layer: "northwind",
    name: "northwind",
    universe: UNIVERSE,
  },
];

/** The same kits, each on its own: only the statement of an application puts them in order. */
export const independentKits: readonly KitSpec[] = kits.map((kit) => ({
  ...kit,
  after: undefined,
  bases: undefined,
}));

const pairs = (layer: string) =>
  Object.entries(pairValues(UNIVERSE, layer)).map(
    ([pair, value]) => [`--pr-${pair}`, value] as const,
  );
const rules = (...layers: string[]) =>
  layers
    .map(
      (layer) =>
        `@layer ${layer} {\n  .${layer} { ${pairs(layer)
          .map(([name, value]) => `${name}: ${value};`)
          .join(" ")} }\n}\n`,
    )
    .join("");

const NAMES = ["reset", "acme", "northwind", "utilities", "app", "acme-final"];
const TAILWIND_NAMES = [
  "properties",
  "theme",
  "base",
  "reset",
  "acme",
  "northwind",
  "app",
  "components",
  "utilities",
  "acme-final",
];

/** The order that names give, when each layer except those of `missing` has a rule on the element. */
export const order = (
  declared: readonly string[],
  missing: readonly string[] = [],
): Order => ({
  declared,
  winners: declared
    .filter((name) => !missing.includes(name))
    .flatMap((name) =>
      UNIVERSE.filter((layer) => layer.split(".")[0] === name),
    ),
});

/** The order of the statement in a plain stylesheet, and in a Tailwind CSS entry above the import. */
export const STATEMENT = order(NAMES);
export const TAILWIND = order(TAILWIND_NAMES);
/** Tailwind's own statement first: every other layer beats its utilities. */
export const TAILWIND_FIRST = order([
  "properties",
  "theme",
  "base",
  "components",
  "utilities",
  "reset",
  "acme",
  "northwind",
  "app",
  "acme-final",
]);
/** The CSS of the kit that the root uses is first, and the application's reset beats that kit. */
export const KIT_FIRST = order([
  "acme",
  "acme-final",
  "reset",
  "northwind",
  "utilities",
  "app",
]);
/** The CSS of both kits is first, and the application's reset beats all of it. */
export const KITS_FIRST = order([
  "acme",
  "northwind",
  "acme-final",
  "reset",
  "utilities",
  "app",
]);

const plain = rules("reset", "utilities", "app");
const statement = `@layer ${TAILWIND_NAMES.join(", ")};\n`;
// Git ignores the folder of the copies, and Tailwind reads no ignored file that `@source` does not name.
const tailwind = `@import "tailwindcss";\n@source "./";\n`;

export const stylesheets = {
  plain: `@layer ${NAMES.join(", ")};\n${plain}`,
  "without the statement": plain,
  tailwind: `${statement}${tailwind}${rules("reset", "app")}`,
  "tailwind, the statement below the import": `${tailwind}${statement}${rules("reset", "app")}`,
};

/** The module with the classes of the element that a page shows. */
export const CLASSES = `import { box as northwindBox, theme as northwindTheme } from "northwind";
import { box as acmeBox, theme as acmeTheme } from "acme";

// The arbitrary properties are rules of Tailwind's \`utilities\`; with \`shadow-sm\` it writes its layer \`properties\`.
export const classes = [
  "reset utilities app acme-final shadow-sm",
  "${pairs("utilities")
    .map(([name, value]) => `[${name}:${value}]`)
    .join(" ")}",
  acmeTheme,
  acmeBox,
  northwindTheme,
  northwindBox,
].join(" ");
`;

const quiet: NodeJS.ProcessEnv = {
  ...outsideVitest,
  ASTRO_TELEMETRY_DISABLED: "1",
  NEXT_TELEMETRY_DISABLED: "1",
  NUXT_TELEMETRY_DISABLED: "1",
};

/** The port goes to the host's own command as a flag, and to another command that `start` names in `PORT`. */
function commands(
  bin: string,
  dev: readonly string[],
  build: readonly string[],
  start: readonly [command: string, ...args: string[]],
  portFlag = "--port",
): Pick<Host, "build" | "serve"> {
  return {
    build: (dir, env) => runIn(dir, bin, build, { ...quiet, ...env }),
    serve: async (dir, mode, env) => {
      const port = await freePort();
      const [command, ...args] = mode === "dev" ? [bin, ...dev] : start;
      if (command === bin) args.push(portFlag, String(port));
      return startServer(dir, command, args, port, { ...quiet, ...env });
    },
  };
}

const local = ["--host", "127.0.0.1"];
const vite = commands(
  "vite",
  ["dev", ...local],
  ["build"],
  ["vite", "preview", ...local],
);
const next = (bundler: string) =>
  commands(
    "next",
    ["dev", `--${bundler}`, "-H", "127.0.0.1"],
    ["build", `--${bundler}`],
    ["next", "start", "-H", "127.0.0.1"],
    "-p",
  );
const routes = ["eager", "lazy"];
const KITS = ["acme", "northwind", "acme-final"];
const both = (pages: Order): Pages => ({ client: pages, server: pages });

const appRouter = {
  app: "next",
  css: "app",
  importAbove: { dev: both(KIT_FIRST) },
  lazyMark: `data-precedence="dynamic"`,
  onServer: [...routes, "lazy-await"],
  root: "app/layout.jsx",
  routes: [...routes, "lazy-await"],
  tailwind: true,
};
const pagesRouter = {
  app: "next-pages",
  css: "",
  config: "next.config.mjs",
  unnamedKits: { build: null, dev: [200, 500] },
  importAbove: { build: both(KIT_FIRST), dev: both(KIT_FIRST) },
  lazyMark: `"dynamicIds":[`,
  onServer: routes,
  root: "pages/_app.jsx",
  routes,
} as const;

export const hosts = {
  nextTurbopack: {
    ...appRouter,
    ...next("turbopack"),
    title: "Next.js App Router with Turbopack",
  },
  nextWebpack: {
    ...appRouter,
    ...next("webpack"),
    // Turbopack runs Tailwind's own loader, which next.config.mjs names.
    files: {
      "postcss.config.mjs": `export default { plugins: { "@tailwindcss/postcss": {} } };\n`,
    },
    title: "Next.js App Router with webpack",
  },
  pagesTurbopack: {
    ...pagesRouter,
    ...next("turbopack"),
    title: "Next.js pages router with Turbopack",
  },
  pagesWebpack: {
    ...pagesRouter,
    ...next("webpack"),
    // JavaScript adds every stylesheet.
    devServerPage: order([]),
    importAbove: {
      build: both(KIT_FIRST),
      dev: { client: KIT_FIRST, server: order([]) },
    },
    title: "Next.js pages router with webpack",
  },
  reactRouter: {
    ...commands(
      "react-router",
      ["dev", ...local],
      ["build"],
      ["react-router-serve", "build/server/index.js"],
    ),
    app: "react-router",
    css: "app",
    config: "vite.config.js",
    unnamedKits: { dev: [500, 500] },
    importAbove: {
      // The routes import the kit too, so that its CSS is not in the root's stylesheet.
      build: both(STATEMENT),
      dev: { client: KIT_FIRST, server: STATEMENT },
    },
    onServer: ["eager"],
    root: "app/root.jsx",
    routes,
    title: "React Router",
  },
  sveltekit: {
    ...vite,
    app: "sveltekit",
    css: "src",
    config: "vite.config.js",
    unnamedKits: { build: [200, 500], dev: [200, 500] },
    // A build links the CSS of a kit that the layout shares with a page before the layout's own.
    head: "src/app.html",
    importAbove: { dev: { client: KIT_FIRST, server: STATEMENT } },
    onServer: ["eager"],
    root: "src/routes/+layout.svelte",
    routes,
    title: "SvelteKit",
  },
  nuxt: {
    ...commands(
      "nuxi",
      ["dev", ...local],
      ["build"],
      [process.execPath, ".output/server/index.mjs"],
    ),
    app: "nuxt",
    css: "app",
    config: "nuxt.config.ts",
    unnamedKits: { build: [200, 500], dev: [200, 500] },
    onServer: ["eager"],
    root: "app/app.vue",
    routes,
    title: "Nuxt",
  },
  vite: {
    ...vite,
    app: "vite",
    css: "src",
    importAbove: { build: both(KIT_FIRST), dev: both(KIT_FIRST) },
    // The eager route is a document of its own, and the application is client only.
    linked: ["lazy"],
    onServer: [],
    root: "src/main.js",
    routes,
    tailwind: true,
    title: "a plain Vite application",
  },
  astro: {
    // Without the flag Astro may leave its server in the background and return.
    ...commands(
      "astro",
      ["dev", "--ignore-lock", ...local],
      ["build"],
      ["astro", "preview", "--ignore-lock", ...local],
    ),
    app: "astro",
    css: "src",
    config: "astro.config.mjs",
    unnamedKits: { build: null, dev: [200, 500] },
    head: "src/Layout.astro",
    // Astro puts the CSS of a lazy import into the page, as it does that of a static one.
    lazyMark: "@layer northwind.components",
    onServer: ["eager"],
    root: "src/Layout.astro",
    routes,
    title: "Astro",
  },
  solidStart: {
    ...commands(
      "vite",
      ["dev", ...local],
      ["build"],
      [process.execPath, ".output/server/index.mjs"],
    ),
    app: "solid-start",
    css: "src",
    // The development server collects no CSS of node_modules: the kits' comes with hydration.
    devServerPage: order(NAMES, KITS),
    config: "vite.config.js",
    importAbove: {
      // As in React Router.
      build: both(STATEMENT),
      // The statement is in the server's page, and hydration adds the kits' CSS after it.
      dev: { client: STATEMENT, server: order(NAMES, KITS) },
    },
    onServer: ["eager"],
    root: "src/app.jsx",
    routes,
    title: "SolidStart",
  },
} satisfies Record<string, Host>;

export const rows: readonly Host[] = Object.values(hosts);

/** The folder of a host's application, beside this file. */
export const source = (host: Host) => join(import.meta.dirname, host.app);
