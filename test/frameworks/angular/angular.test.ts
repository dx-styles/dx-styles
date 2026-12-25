// Kits for the Angular CLI, whose compiler runs no WyW: @acme/styles is a package of styles built by
// WyW's Vite integration, @acme/angular binds its classes in components built by ng-packagr, and the
// application in app/ lists the stylesheets in its angular.json, right after its layer statement.
import {
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
} from "node:fs";
import { rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import {
  filesUnder,
  freePort,
  startServer,
  type RunningServer,
} from "../../hosts/hosts.ts";
import { rootWywVersions, run } from "../../kit-layouts.ts";
import { projectRoot } from "../../wyw-transform.ts";
import {
  copyFixtures,
  outsideVitest,
  runModule,
  type Fixtures,
} from "../shared/fixtures.ts";
import {
  COMPACT_BADGE,
  customProperties,
  inlineStyles,
  openingStatement,
  readContracts,
  readStatements,
  readStyles,
  warnedCalls,
  withPage,
  type Styles,
} from "../shared/pages.ts";

const root = import.meta.dirname;
const ng = join(root, "node_modules/@angular/cli/bin/ng.js");

/** `app/src/layers.css`, and the statement that every stylesheet of @acme/styles opens with. */
const APP_LAYERS = [
  "reset",
  "acme",
  "northwind",
  "app-theme",
  "app",
  "acme-final",
];
const ACME_LAYERS = ["acme.tokens", "acme.themes", "acme.components"];

/** What `app-kits`, which both routes show, looks like. */
const KITS: Styles = {
  // The kit over the application's reset, whose selector is more specific.
  "#button padding": "6px 14px",
  "#button border-radius": "6px",
  "#button background-color": "rgb(109, 40, 217)",
  "#variants padding": "2px 8px",
  "#variants background-color": "rgb(229, 231, 235)",
  // The kit built on it over the kit, the application over both, the kit's trailing layer over all.
  "#pill border-radius": "999px",
  "#square border-radius": "0px",
  "#hidden display": "none",
  // A hashed custom property: the kit's value, and the one that a directive sets.
  "#badge color": "rgb(109, 40, 217)",
  "#badge-color background-color": "rgb(220, 38, 38)",
  // The defaults of two contracts, which nothing sets, and the values that a directive sets.
  "#badge padding": "1px 8px",
  "#badge border-radius": "10px",
  "#badge-compact padding": "0px 4px",
  "#badge-compact border-radius": "3px",
  // Themes of the kit, of the kit built on it and of the application on one element.
  "#dark background-color": "rgb(196, 181, 253)",
  "#northwind background-color": "rgb(3, 105, 161)",
  "#app-theme background-color": "rgb(4, 120, 87)",
  // A token that a template sets.
  "#bound background-color": "rgb(190, 24, 93)",
  "#bound-global background-color": "rgb(190, 24, 93)",
};

/** A theme of one token, inside a theme that gives the token it leaves out, over the application's reset. */
const DIM_THEME: Styles = {
  "#dim color-scheme": "dark",
  "#dim-button background-color": "rgb(94, 234, 212)",
  "#dim-button color": "rgb(17, 24, 39)",
};

// `#borrowed-tag` is in the shell, on every route, and has the class of the component of /lazy that
// carries its own CSS through `styleUrl`.
const HOME: Styles = { ...KITS, "#borrowed-tag padding": "0px" };
const LAZY: Styles = {
  ...KITS,
  "#borrowed-tag padding": "3px 10px",
  "#tag padding": "3px 10px",
  "#tag outline-color": "rgb(109, 40, 217)",
};

let browser: Browser;
let fixtures: Fixtures;
let app: string;
let tarballs: { readonly dxStyles: string; readonly styles: string };
/** The contracts of a style module that emits no CSS, as @acme/styles publishes them. */
let contracts: Record<string, unknown>;

beforeAll(async () => {
  browser = await chromium.launch();
  fixtures = await copyFixtures(root, ["kits", "app"]);
  const { dir, install, script } = fixtures;
  app = join(dir, "app");
  const dxStyles = await install(projectRoot, ["kits", "app"]);
  script("kits/acme-styles");
  const styles = await install(join(dir, "kits/acme-styles"), [
    "kits/acme-angular",
    "kits/northwind-styles",
    "app",
  ]);
  tarballs = { dxStyles, styles };
  contracts = await runModule(
    join(app, "node_modules/@acme/styles/dist/modules/badge-vars.styles.js"),
  );
  script("kits/northwind-styles");
  await install(join(dir, "kits/northwind-styles"), ["app"]);
  script("kits/acme-angular");
  await install(join(dir, "kits/acme-angular/dist"), ["app"]);
  // The package of the application's workspace, linked as package managers link one.
  await symlink("../theme", join(app, "node_modules/app-theme"), "junction");
  script("app/theme");
  script("app");
});

afterAll(async () => {
  await browser?.close();
});

/** Serves a production build of the application with the server that the build wrote. */
async function serveBuild(outputPath: string): Promise<RunningServer> {
  return startServer(
    app,
    process.execPath,
    [`dist/${outputPath}/server/server.mjs`],
    await freePort(),
    outsideVitest,
  );
}

/** The application's statement is first on the page, and every other stylesheet opens with one too. */
async function expectStatements(page: Page): Promise<void> {
  const statements = await readStatements(page);
  expect(statements[0]).toEqual(APP_LAYERS);
  for (const statement of statements)
    expect([APP_LAYERS, ACME_LAYERS]).toContainEqual(statement);
}

/** The application has the contracts of the package, and the kit's directive sets the properties of one. */
async function expectContracts(page: Page): Promise<void> {
  expect(await readContracts(page)).toEqual(contracts);
  expect(
    customProperties(await page.getAttribute("#badge-compact", "style")),
  ).toEqual(COMPACT_BADGE);
}

describe("the package of styles", () => {
  const dist = () => join(fixtures.dir, "kits/acme-styles/dist");

  test("gives a class the same name in the one stylesheet and in the stylesheets of the modules", () => {
    const classes = (css: string) =>
      [...new Set(css.match(/\.\w+_[\w-]+(?=\{)/gu))].sort();
    const all = classes(readFileSync(join(dist(), "acme.css"), "utf8"));
    const modules = ["badge", "button", "tokens"].map((name) =>
      readFileSync(
        join(dist(), `modules/${name}.styles.wyw-in-js.css`),
        "utf8",
      ),
    );
    expect(all).toHaveLength(8);
    expect(classes(modules.join("\n"))).toEqual(all);
  });

  test("publishes the names that every build of it gives", () => {
    const entry = readFileSync(join(dist(), "index.js"), "utf8");
    expect(entry).toContain('"button_b1hq6aze__base"');
    expect(entry).toContain('"var(--tint_t14m11on)"');
  });

  test("publishes the contracts of a module that emits no CSS as literals, the same in both builds and in a plain run", async () => {
    const module = readFileSync(
      join(dist(), "modules/badge-vars.styles.js"),
      "utf8",
    );
    expect(module).not.toMatch(/import|createTokenContract/u);
    expect(await runModule(join(dist(), "index.js"))).toMatchObject(contracts);
    // No page shows a build that loses the default of a default.
    expect(contracts).toEqual(
      await runModule(join(dist(), "../src/badge-vars.styles.ts")),
    );
  });

  test("opens every stylesheet with the layer statement", () => {
    const sheets = filesUnder(dist(), ".css");
    expect(sheets).toHaveLength(6);
    for (const css of sheets)
      expect(openingStatement(css)).toEqual(ACME_LAYERS);
  });

  test("has WyW's metadata of each style module of the entry, which the published package leaves out", () => {
    expect(readdirSync(join(dist(), "src")).sort()).toEqual(
      ["badge-vars", "badge", "button", "tokens"].map(
        (name) => `${name}.styles.wyw-in-js.json`,
      ),
    );
    expect(existsSync(join(app, "node_modules/@acme/styles/dist/src"))).toBe(
      false,
    );
  });

  test("has one JavaScript entry that imports no CSS, and modules that import their own", () => {
    const cssImports = (file: string) =>
      readFileSync(join(dist(), file), "utf8").match(/^import .*\.css";$/gmu);
    expect(cssImports("index.js")).toBeNull();
    expect(cssImports("modules/tag.styles.js")).toEqual([
      'import "./tag.styles.wyw-in-js.css";',
    ]);
  });
});

test.each([
  {
    file: "@northwind/styles/dist/northwind.css",
    layers: [
      "acme",
      "northwind.tokens",
      "northwind.themes",
      "northwind.components",
    ],
  },
  {
    file: "app-theme/dist/theme.css",
    layers: ["app-theme.tokens", "app-theme.themes", "app-theme.components"],
  },
])(
  "$file opens with the layer statement of its package",
  ({ file, layers }) => {
    const css = readFileSync(join(app, "node_modules", file), "utf8");
    expect(openingStatement(css)).toEqual(layers);
  },
);

describe("a production build of the application", () => {
  test("opens every stylesheet and every inlined style with a layer statement", () => {
    const browserDir = join(app, "dist/app/browser");
    expect(
      openingStatement(readFileSync(join(browserDir, "styles.css"), "utf8")),
    ).toEqual(APP_LAYERS);
    // The critical CSS that Angular inlines into the pages it prerenders.
    for (const page of ["index.html", "mistakes/index.html"]) {
      expect(
        openingStatement(
          inlineStyles(readFileSync(join(browserDir, page), "utf8"))[0] ?? "",
        ),
      ).toEqual(APP_LAYERS);
    }
    for (const css of filesUnder(browserDir, ".css")) {
      expect([APP_LAYERS, ACME_LAYERS]).toContainEqual(openingStatement(css));
    }
  });
});

describe.each([
  { name: "the built server", start: () => serveBuild("app") },
  {
    name: "ng serve",
    start: async () => {
      const port = await freePort();
      return startServer(
        app,
        process.execPath,
        [ng, "serve", "--host", "127.0.0.1", "--port", String(port)],
        port,
        outsideVitest,
      );
    },
  },
])("$name", ({ name, start }) => {
  let server: RunningServer;

  beforeAll(async () => {
    server = await start();
  });

  afterAll(async () => {
    await server?.stop();
  });

  // Without JavaScript the page is the server's HTML: the first paint. The build prerenders `/` and
  // renders `/lazy` on request.
  for (const javaScript of [false, true]) {
    test.each([
      { expected: HOME, route: "" },
      { expected: LAZY, route: "lazy" },
    ])(
      `/$route is styled, JavaScript ${javaScript ? "on" : "off"}`,
      async ({ expected, route }) => {
        await withPage(
          browser,
          server.url + route,
          javaScript,
          async (page) => {
            expect(await readStyles(page, expected)).toEqual(expected);
            await expectStatements(page);
            await expectContracts(page);
          },
        );
      },
    );
  }

  test("a named theme of the kit sets its values and its other declarations, over the application's reset", async () => {
    await withPage(browser, server.url, false, async (page) => {
      expect(await page.getAttribute("#dim", "class")).toBe("acme-dim");
      expect(await readStyles(page, DIM_THEME)).toEqual(DIM_THEME);
    });
  });

  // docs: Angular removes the CSS of a `styleUrl` with the last instance of its component. An element
  // elsewhere that uses the class loses its style then; what the global stylesheet holds stays.
  test("client navigation adds the CSS of the lazy component, removes it with the component and adds it again", async () => {
    await withPage(browser, server.url, true, async (page) => {
      const documentStart = () => page.evaluate(() => performance.timeOrigin);
      const start = await documentStart();
      for (const [link, expected] of [
        ["#to-lazy", LAZY],
        ["#to-home", HOME],
        ["#to-lazy", LAZY],
      ] as const) {
        await page.click(link);
        await expect.poll(() => readStyles(page, expected)).toEqual(expected);
        await expectStatements(page);
        await expectContracts(page);
      }
      // Without the application's client each click would load another document.
      expect(await documentStart()).toBe(start);
    });
  });

  test("docs: a css() call of the application, whose build runs no WyW: no styles, and a warning in development", async () => {
    const url = server.url + "mistakes";
    await withPage(browser, url, true, async (page, printed) => {
      const expected: Styles = { '#own[class^="dxs_"] padding': "0px" };
      expect(await readStyles(page, expected)).toEqual(expected);
      expect(warnedCalls(printed.join("\n"))).toEqual(
        name === "ng serve" ? ["css"] : [],
      );
    });
  });
});

test("a production build of the application does not hold the text of this warning", () => {
  const browserJs = filesUnder(join(app, "dist/app/browser"), ".js");
  expect(browserJs.join("\n")).not.toContain("ran at run time");
});

describe("docs: what leaves an element without the kit's styles, with no error", () => {
  /** Reads a route of a build of the application. */
  async function expectRoute(
    build: string,
    route: string,
    javaScript: boolean,
    expected: Styles,
  ): Promise<void> {
    const server = await serveBuild(build);
    try {
      await withPage(browser, server.url + route, javaScript, async (page) => {
        expect(await readStyles(page, expected)).toEqual(expected);
      });
    } finally {
      await server.stop();
    }
  }

  test("a stylesheet that only the package's JavaScript imports: the build writes it, no page links it", async () => {
    const sheets = filesUnder(join(app, "dist/app/browser"), ".css");
    expect(sheets.some((css) => css.includes(".note_"))).toBe(true);
    await expectRoute("app", "mistakes", true, {
      '#note[class*="note_"] padding': "0px",
    });
  });

  test("a class on the host of a component with the default encapsulation, whose template the CSS reaches", async () => {
    await expectRoute("app", "mistakes", true, {
      '#tag-scoped[class*="tag_"] padding': "0px",
      "#tag-scoped>span padding": "3px 10px",
    });
  });

  test("a binding that sets a custom property with a capital letter in its name: missing until the page hydrates", async () => {
    await expectRoute("app", "mistakes", false, {
      "#capital color": "rgb(255, 255, 255)",
    });
    await expectRoute("app", "mistakes", true, {
      "#capital color": "rgb(253, 224, 71)",
    });
  });

  test("the kit's stylesheet before the application's statement: the application's reset wins", async () => {
    fixtures.script("app", "build", ["--configuration", "kit-css-first"]);
    await expectRoute("kit-css-first", "", false, {
      "#button background-color": "rgb(109, 40, 217)",
      "#button padding": "0px",
      "#button border-radius": "30px",
    });
  });

  test("provideCssVarNamespacing(): component CSS and [style.--name] bindings miss the global custom properties", async () => {
    fixtures.script("app", "build", ["--configuration", "css-var-namespacing"]);
    await expectRoute("css-var-namespacing", "lazy", true, {
      // The template's binding is renamed; the object that the kit's directive binds and a name that
      // starts with `--global--` are not.
      "#bound background-color": "rgb(109, 40, 217)",
      "#bound-global background-color": "rgb(190, 24, 93)",
      "#badge-color background-color": "rgb(220, 38, 38)",
      // The component's CSS reads a renamed token, which nothing sets: the outline has the text colour.
      "#tag padding": "3px 10px",
      "#tag outline-color": "rgb(0, 0, 0)",
    });
  });
});

describe("the package of components", () => {
  // Its specs run over the sources of the package of styles, with `dx-styles` mapped to
  // `dx-styles/test-support` in tsconfig.spec.json.
  test.each([
    { args: [], environment: "happy-dom", project: "acme-angular" },
    {
      args: ["--configuration", "browser"],
      environment: "Chromium",
      project: "acme-angular (chromium)",
    },
  ])("passes its own specs in $environment", ({ args, project }) => {
    const output = fixtures.script("kits/acme-angular", "test", [
      "--reporters",
      "verbose",
      ...args,
    ]);
    expect(output).toContain(`✓ |${project}| src/button.spec.ts`);
  });

  // `styleUrl` is a path into the package's own node_modules, which every package manager fills for a
  // package that stands alone and pnpm also for a package of a workspace.
  test("builds to the same code in a pnpm install that hoists nothing", async () => {
    const kit = join(fixtures.dir, "pnpm");
    await rm(kit, { force: true, recursive: true });
    cpSync(join(root, "kits/acme-angular"), kit, { recursive: true });
    const manifest = JSON.parse(
      readFileSync(join(kit, "package.json"), "utf8"),
    ) as Record<string, unknown>;
    const overrides = {
      ...rootWywVersions(),
      "@acme/styles": `file:${tarballs.styles}`,
      "dx-styles": `file:${tarballs.dxStyles}`,
    };
    await writeFile(
      join(kit, "package.json"),
      JSON.stringify({ ...manifest, pnpm: { overrides } }),
    );
    // Angular itself comes from test/frameworks/angular/node_modules.
    await writeFile(
      join(kit, ".npmrc"),
      `hoist=false\nauto-install-peers=false\nstore-dir=${join(fixtures.dir, "pnpm-store")}\n`,
    );
    run(
      join(projectRoot, "node_modules/.bin/pnpm"),
      ["install", "--ignore-scripts"],
      kit,
    );
    expect(realpathSync(join(kit, "node_modules/@acme/styles"))).toContain(
      "node_modules/.pnpm/",
    );

    fixtures.script("pnpm");
    const fesm = (dir: string) =>
      readFileSync(
        join(fixtures.dir, dir, "dist/fesm2022/acme-angular.mjs"),
        "utf8",
      );
    expect(fesm("pnpm")).toBe(fesm("kits/acme-angular"));
  });
});
