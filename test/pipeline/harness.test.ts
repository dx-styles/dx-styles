// The consumer harness: applications over the fixture library that the matrix builds with
// `preserveModules`, and the directive prologue of the modules that build emits.
import { cp, mkdir, readFile, rm, symlink } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import ts from "typescript";
import { build } from "vite";
import { beforeAll, describe, expect, test } from "vitest";

import { copyFixtures } from "../frameworks/shared/fixtures";
import { COMPACT_BADGE, customProperties } from "../frameworks/shared/pages";
import { checkoutRoot, fixturesRoot, pipelineRoot } from "./builds";
import { hasClass, readRules } from "./css-rows";
import { readManifest } from "./matrix";
import {
  nextBuild,
  nextDefaultBrowserslist,
  prepareNextApp,
} from "./next-build";

/** The library directory that the manifest's `preserveModules` build sits in. */
const libraryRoot = () => join(readManifest().libraryModules, "..");

async function linkPackages(appDir: string): Promise<void> {
  await mkdir(join(appDir, "node_modules"), { recursive: true });
  await symlink(
    libraryRoot(),
    join(appDir, "node_modules", "acme"),
    "junction",
  );
}

const classesIn = (html: string) =>
  [...html.matchAll(/class="([^"]+)"/g)].flatMap((match) =>
    match[1].split(/\s+/),
  );
const stylesheetLinks = (html: string) =>
  [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/g)].map(
    (match) => /href="([^"]+)"/.exec(match[0])?.[1] ?? "",
  );

/**
 * Builds @acme/styles, the package of styles of the framework fixtures, from a copy of its source, with its
 * own `build` script and this checkout's tools, and installs it into `.tmp/<app>`.
 */
async function installAcmeStyles(app: string): Promise<void> {
  const styles = "test/frameworks/angular/kits/acme-styles";
  const { dir, install, script } = await copyFixtures(checkoutRoot, [styles]);
  await install(checkoutRoot, [styles, app]);
  script(styles);
  await install(join(dir, styles), [app]);
}

/** The `'use client'`-style directives of a module's prologue, parsed with TypeScript. */
function directivePrologue(fileName: string, code: string): string[] {
  const source = ts.createSourceFile(
    fileName,
    code,
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.JS,
  );
  const directives: string[] = [];
  for (const statement of source.statements) {
    if (
      !ts.isExpressionStatement(statement) ||
      !ts.isStringLiteral(statement.expression)
    )
      break;
    directives.push(statement.expression.text);
  }
  return directives;
}

describe("a Vite SSR application over the fixture library", () => {
  const appDir = join(pipelineRoot, "vite-ssr");
  let page = "";
  let pageCss: string[] = [];

  beforeAll(async () => {
    await rm(appDir, { force: true, recursive: true });
    await cp(join(fixturesRoot, "vite-ssr"), appDir, { recursive: true });
    await linkPackages(appDir);
    await installAcmeStyles("pipeline/vite-ssr");
    const shared = {
      root: appDir,
      configFile: false as const,
      logLevel: "silent" as const,
      ssr: { noExternal: ["acme"] },
    };
    await build({
      ...shared,
      build: { outDir: "dist/client", emptyOutDir: true },
    });
    await build({
      ...shared,
      build: {
        outDir: "dist/server",
        emptyOutDir: true,
        ssr: "src/entry-server.ts",
      },
    });

    const { render } = (await import(
      pathToFileURL(join(appDir, "dist/server/entry-server.js")).href
    )) as {
      render: () => string;
    };
    const template = await readFile(
      join(appDir, "dist/client/index.html"),
      "utf8",
    );
    page = template.replace(
      '<div id="app"></div>',
      `<div id="app">${render()}</div>`,
    );
    const linked = await Promise.all(
      stylesheetLinks(page).map((href) =>
        readFile(join(appDir, "dist/client", href), "utf8"),
      ),
    );
    const inline = [...page.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(
      (match) => match[1],
    );
    pageCss = [...linked, ...inline];
  });

  test("the server-rendered page carries a rule for the class the component rendered", () => {
    const badgeClass = classesIn(page).find((name) =>
      name.startsWith("badge_"),
    );
    expect(badgeClass).toBeDefined();
    const rules = readRules(pageCss);
    expect(
      rules.some(
        (rule) =>
          rule.selectors.includes(`.${badgeClass}`) &&
          rule.declarations.has("color"),
      ),
    ).toBe(true);
  });

  test("the server-rendered page sets the properties of a hashed contract that the framework fixtures set", () => {
    const style = /<span[^>]* id="badge-compact"[^>]* style="([^"]+)"/u.exec(
      page,
    )?.[1];
    expect(customProperties(style)).toEqual(COMPACT_BADGE);
    // The rules of the stylesheet that the page links read them.
    for (const name of Object.keys(COMPACT_BADGE))
      expect(pageCss.join("\n")).toContain(`var(${name},`);
  });
});

describe("a Next App Router application over the fixture library", () => {
  const appDir = join(pipelineRoot, "next-app");
  let html = "";
  let css: string[] = [];

  beforeAll(async () => {
    await prepareNextApp(appDir, { browserslist: nextDefaultBrowserslist() });
    await cp(join(fixturesRoot, "next-app"), appDir, { recursive: true });
    await symlink(
      libraryRoot(),
      join(appDir, "node_modules", "acme"),
      "junction",
    );
    css = (await nextBuild(appDir)).css;
    html = await readFile(
      join(appDir, ".next", "server", "app", "index.html"),
      "utf8",
    );
  });

  test("emits CSS that holds the class of the application's own styles", () => {
    expect(css.length).toBeGreaterThan(0);
    expect(
      readRules(css).some((rule) =>
        rule.selectors.some((selector) => hasClass(selector, "harnessTitle_")),
      ),
    ).toBe(true);
  });

  test("the CSS of a library component reaches the built page", async () => {
    const badgeClass = classesIn(html).find((name) =>
      name.startsWith("badge_"),
    );
    expect(badgeClass).toBeDefined();
    const linked = await Promise.all(
      stylesheetLinks(html).map((href) =>
        readFile(
          join(appDir, ".next", href.replace(/^\/_next\//, "").split("?")[0]),
          "utf8",
        ),
      ),
    );
    const rules = readRules(linked);
    expect(
      rules.some((rule) => rule.selectors.includes(`.${badgeClass}`)),
    ).toBe(true);
  });
});

describe("the directive prologue of the library's 'use client' modules", () => {
  const prologue = async (module: string) => {
    const file = join(readManifest().libraryModules, module);
    return directivePrologue(file, await readFile(file, "utf8"));
  };

  // WyW 2.7.2 prepends a chunk's CSS import at offset 0 in ESM chunks, before the directive.
  test("a module that calls css() and recipe() itself loses 'use client'", async () => {
    expect(await prologue("ClientButton.js")).toEqual([]);
  });

  test("a module that imports a directive-free styles module keeps 'use client'", async () => {
    expect(await prologue("ClientSplit.js")).toEqual(["use client"]);
  });
});
