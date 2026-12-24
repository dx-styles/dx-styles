import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { slugify } from "@wyw-in-js/shared";
import { parse } from "postcss";

import { saltInputOf } from "../processors/default-salt.ts";
import { walkFromFile } from "../processors/package-walk.ts";
import {
  branchCopy,
  buildKit,
  cssOf,
  type DxStylesCopy,
  explicitSlug,
  type KitConfig,
  type KitTool,
  prepareKit,
  withoutDeclarations,
} from "./kit-builds.ts";
import { projectRoot, transformStyles } from "./wyw-transform.ts";

/**
 * The default salt of hashed names: with WyW's `classNameSlug` unset, the
 * name of the style module's package and the module's path within it go into
 * every hash that WyW's slug makes. Expected names are computed with WyW's own
 * `slugify` from the rule's input.
 */

const workRoot = join(projectRoot, ".tmp/default-salt");
const repo = join(workRoot, "repo");
let outside = "";

/** The name a build gives the call at `index` with binding `title` under the rule's input. */
const salted = (input: string, title = "box", index = 0) =>
  `${title}_${title.charAt(0).toLowerCase()}${slugify(`${input}:${index}`)}`;
/** WyW's own name: the hash of the path from WyW's root. */
const wywName = (pathFromRoot: string, title = "box", index = 0) => salted(pathFromRoot, title, index);

const MODULE = (binding = "box", color = "rgb(1, 2, 3)") =>
  `import { css } from "dx-styles";\nexport const ${binding} = css({ color: "${color}" });\n`;

async function write(file: string, content: string | Record<string, unknown>): Promise<string> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`);
  return file;
}

/** The class names of a binding in CSS text. */
function classesOf(cssText: string, binding: string): string[] {
  return [...new Set([...cssText.matchAll(new RegExp(`\\.(${binding}_[a-z0-9]+)`, "gu"))].map((match) => match[1]))];
}

async function nameOf(
  filename: string,
  options: { classNameSlug?: ((hash: string, title: string) => string) | string; displayName?: boolean; root?: string; source?: string } = {},
): Promise<string> {
  const { code } = await transformStyles(options.source ?? MODULE(), filename, {
    classNameSlug: options.classNameSlug,
    displayName: options.displayName ?? true,
    root: options.root ?? repo,
    salted: options.classNameSlug === undefined,
  });
  const name = /export const box = "([^"]+)"/u.exec(code)?.[1];

  if (name === undefined) {
    throw new Error(`No class name of box in ${code}`);
  }

  return name;
}

beforeAll(async () => {
  await rm(workRoot, { force: true, recursive: true });
  const dxStyles = await branchCopy(workRoot);

  await write(join(repo, "package.json"), { name: "@acme/repo", private: true, workspaces: ["packages/*"] });
  await write(join(repo, "packages/kit/package.json"), { name: "@acme/kit", version: "1.0.0" });
  await write(join(repo, "packages/kit/src/esm/package.json"), { type: "module" });
  await write(join(repo, "packages/kit/Button/package.json"), { main: "./index.js", module: "../esm/Button/index.js", sideEffects: false });
  await write(join(repo, "packages/kit/dist/package.json"), { name: "@acme/kit", version: "1.0.0" });
  await write(join(repo, "packages/kit/dist-tshy/esm/package.json"), { type: "module" });
  await write(join(repo, "examples/demo/package.json"), { dependencies: { "@acme/kit": "*" }, private: true });
  await write(join(repo, "packages/unnamed/package.json"), { peerDependencies: { "@acme/kit": "*" }, version: "1.0.0" });
  // A package.json that starts with a byte order mark, as some editors write it.
  await write(join(repo, "packages/bom/package.json"), `\uFEFF${JSON.stringify({ name: "@acme/bom" })}\n`);
  await mkdir(join(repo, "node_modules/.cache/dx"), { recursive: true });
  await symlink(dxStyles, join(repo, "node_modules/dx-styles"), "junction");

  // A folder with no package.json up to the root, outside the checkout.
  outside = await mkdtemp(join(tmpdir(), "dx-styles-salt-outside-"));
  await mkdir(join(outside, "node_modules"), { recursive: true });
  await symlink(dxStyles, join(outside, "node_modules/dx-styles"), "junction");
}, 120_000);

afterAll(async () => {
  await rm(workRoot, { force: true, recursive: true });
  if (outside !== "") {
    await rm(outside, { force: true, recursive: true });
  }
});

describe("the default salt in one module", () => {
  const button = () => join(repo, "packages/kit/src/box.ts");

  it("hashes the package's name and the path within it, in WyW's form with displayName", async () => {
    expect(await nameOf(button())).toBe(salted("@acme/kit:src/box.ts"));
  });

  it("keeps WyW's form without displayName: the first letter and the hash", async () => {
    expect(await nameOf(button(), { displayName: false })).toBe(`b${slugify("@acme/kit:src/box.ts:0")}`);
  });

  it("gives one module one name under two WyW roots", async () => {
    expect(await nameOf(button(), { root: join(repo, "packages/kit/src") })).toBe(await nameOf(button()));
  });

  it("hashes the call index, never an evaluated value", async () => {
    const two = `import { css } from "dx-styles";\nexport const first = css({ color: "red" });\nexport const box = css({ color: "blue" });\n`;
    const other = `import { css } from "dx-styles";\nexport const first = css({ color: "green" });\nexport const box = css({ color: "teal" });\n`;

    expect(await nameOf(button(), { source: two })).toBe(salted("@acme/kit:src/box.ts", "box", 1));
    expect(await nameOf(button(), { source: other })).toBe(await nameOf(button(), { source: two }));
  });

  it("lets a set classNameSlug decide alone, as a template and as a function", async () => {
    expect(await nameOf(button(), { classNameSlug: "[title]_[hash]" })).toBe(wywName("packages/kit/src/box.ts"));
    expect(await nameOf(button(), { classNameSlug: "[hash]", displayName: false })).toBe(
      `b${slugify("packages/kit/src/box.ts:0")}`,
    );
    expect(await nameOf(button(), { classNameSlug: (hash, title) => `${title}_${hash}` })).toBe(
      wywName("packages/kit/src/box.ts"),
    );
  });

  it("passes an unnamed marker and an unnamed sub-path stub", async () => {
    expect(await nameOf(join(repo, "packages/kit/src/esm/b.ts"))).toBe(salted("@acme/kit:src/esm/b.ts"));
    expect(await nameOf(join(repo, "packages/kit/Button/c.ts"))).toBe(salted("@acme/kit:Button/c.ts"));
  });

  it("reads a package.json that starts with a byte order mark", async () => {
    expect(await nameOf(join(repo, "packages/bom/src/box.ts"))).toBe(salted("@acme/bom:src/box.ts"));
  });

  it("counts a named package.json inside dist/: the path is relative to dist/", async () => {
    expect(await nameOf(join(repo, "packages/kit/dist/a.ts"))).toBe(salted("@acme/kit:a.ts"));
  });

  it("gives a folder without a package.json of its own the named package above, a repository root included", async () => {
    expect(await nameOf(join(repo, "tools/e.ts"))).toBe(salted("@acme/repo:tools/e.ts"));
  });

  it("keeps WyW's name where the module has no package", async () => {
    for (const [file, fromRoot] of [
      [join(repo, "examples/demo/src/x.ts"), "examples/demo/src/x.ts"],
      [join(repo, "packages/unnamed/src/x.ts"), "packages/unnamed/src/x.ts"],
      [join(repo, "node_modules/.cache/dx/x.ts"), "node_modules/.cache/dx/x.ts"],
    ] as const) {
      expect(await nameOf(file)).toBe(wywName(fromRoot));
    }

    expect(await nameOf(join(outside, "g.ts"), { root: outside })).toBe(wywName("g.ts"));
  });

  it("belongs to no package for a virtual id, with and without \\0", () => {
    for (const id of ["virtual:theme.ts", "\0virtual:theme.ts"]) {
      expect(walkFromFile(id).kind).toBe("not-a-path");
      expect(saltInputOf(id)).toBeNull();
    }
  });

  it("keeps a query in the hash input", () => {
    const file = join(repo, "packages/kit/src/Comp.vue");
    expect(saltInputOf(`${file}?vue&type=script&lang.ts`)).toBe("@acme/kit:src/Comp.vue?vue&type=script&lang.ts");
    expect(saltInputOf(`${file}?vue&type=script&setup=true&lang.ts`)).toBe(
      "@acme/kit:src/Comp.vue?vue&type=script&setup=true&lang.ts",
    );
  });

  it("reads one package.json per folder: a renamed package reaches the build after a restart", async () => {
    const dir = join(workRoot, "read-once");
    await write(join(dir, "package.json"), { name: "@acme/before" });
    await mkdir(join(dir, "node_modules"), { recursive: true });
    await symlink(await branchCopy(workRoot), join(dir, "node_modules/dx-styles"), "junction");
    const first = await nameOf(join(dir, "src/first.ts"), { root: dir });

    await write(join(dir, "package.json"), { name: "@acme/after" });
    const second = await nameOf(join(dir, "src/second.ts"), { root: dir });

    expect(first).toBe(salted("@acme/before:src/first.ts"));
    expect(second).toBe(salted("@acme/before:src/second.ts"));
  });
});

describe("two kits with one file layout", () => {
  for (const tool of ["cli", "vite"] as const) {
    it(`share no hashed name under the default and share them under the explicit slug, ${tool}`, async () => {
      const namesOf = async (kit: string, config: KitConfig) => {
        const dir = join(workRoot, "two-kits", tool, kit);
        await prepareKit(join(projectRoot, "test/fixtures/salt-kits", kit), dir, "branch", workRoot);
        return hashedNames(await buildKit(dir, tool, config, join(dir, "out")));
      };
      const shared = (left: Set<string>, right: Set<string>) => [...left].filter((name) => right.has(name));

      const salt = { displayName: true, dxStyles: {} };
      expect(shared(await namesOf("acme", salt), await namesOf("contoso", salt))).toEqual([]);

      const slug = { classNameSlug: explicitSlug(true), displayName: true, dxStyles: {} };
      expect(shared(await namesOf("acme", slug), await namesOf("contoso", slug)).length).toBeGreaterThan(5);
    }, 120_000);
  }
});

/** Hashed classes, keyframes names and custom properties of a build; contract leaves and atoms left out. */
function hashedNames(files: Readonly<Record<string, string>>): Set<string> {
  const css = cssOf(files);
  const js = Object.entries(files)
    .filter(([file]) => file.endsWith(".js"))
    .map(([, text]) => text)
    .join("\n");

  return new Set([
    ...[...css.matchAll(/\.(-?[_a-zA-Z][\w-]*_[a-z0-9]+)/gu)].map((match) => match[1]).filter((name) => !name.startsWith("dx-")),
    ...[...css.matchAll(/@keyframes\s+([\w-]+)/gu)].map((match) => match[1]),
    ...[...`${css}\n${js}`.matchAll(/--[_a-zA-Z][\w-]*/gu)].map((match) => match[0]).filter((name) => !name.startsWith("--kit-")),
  ]);
}

describe("the walk rule's cases in WyW CLI builds", () => {
  const runCli = (root: string, file: string, slug?: string) => {
    const config = join(dirname(file), "salt.wyw.config.cjs");
    const out = join(workRoot, "cli-out", String(Math.random()).slice(2));
    const result = spawnSync(
      join(projectRoot, "node_modules/.bin/wyw-in-js"),
      ["-c", config, "-r", root, "-o", out, "-i", out, "-t", "-m", "esnext", "--no-prefixer", file],
      {
        encoding: "utf8",
        env: { ...process.env },
        input: "",
      },
    );
    if (result.status !== 0) {
      throw new Error(`${result.stdout}\n${result.stderr}`);
    }
    const css = spawnSync("find", [out, "-name", "*.css"], { encoding: "utf8" })
      .stdout.split("\n")
      .filter(Boolean)
      .map((path) => readFileSync(path, "utf8"))
      .join("\n");
    return { classes: classesOf(css, "box"), slug };
  };

  async function cliName(root: string, file: string, slug?: string): Promise<string> {
    await write(
      join(dirname(file), "salt.wyw.config.cjs"),
      `module.exports = ${JSON.stringify({ displayName: true, ...(slug === undefined ? {} : { classNameSlug: slug }) })};\n`,
    );
    const { classes } = runCli(root, file, slug);
    expect(classes.length).toBe(1);
    return classes[0];
  }

  const cases: readonly (readonly [string, string, string, string | null])[] = [
    ["a module in a package", "packages/kit/src/a.ts", "packages/kit/src", "@acme/kit:src/a.ts"],
    ["under an unnamed marker", "packages/kit/src/esm/b.ts", "packages/kit/src", "@acme/kit:src/esm/b.ts"],
    ["under an unnamed sub-path stub", "packages/kit/Button/c.ts", "packages/kit", "@acme/kit:Button/c.ts"],
    ["under a named package.json inside dist/", "packages/kit/dist/a.js", "packages/kit/dist", "@acme/kit:a.js"],
    ["under an unnamed marker inside dist/", "packages/kit/dist-tshy/esm/a.js", "packages/kit/dist-tshy/esm", "@acme/kit:dist-tshy/esm/a.js"],
    ["under an unnamed package.json with dependencies", "examples/demo/src/d.ts", "examples/demo/src", null],
    ["under a named repository root", "tools/e.ts", "tools", "@acme/repo:tools/e.ts"],
    ["in a node_modules folder outside any package", "node_modules/.cache/dx/f.ts", "node_modules/.cache/dx", null],
  ];

  for (const [name, file, root, input] of cases) {
    it(`${name}: ${input === null ? "keeps WyW's name" : "salts as the rule says"}`, async () => {
      const path = await write(join(repo, file), MODULE());
      const defaultName = await cliName(join(repo, root), path);
      const slugName = await cliName(join(repo, root), path, "[title]_[hash]");

      expect(slugName).toBe(wywName(file.slice(root.length + 1)));
      expect(defaultName).toBe(input === null ? slugName : salted(input));
    }, 60_000);
  }

  it("with no package.json up to the root: keeps WyW's name", async () => {
    const path = await write(join(outside, "g.ts"), MODULE());
    expect(await cliName(outside, path)).toBe(wywName("g.ts"));
  }, 60_000);

  it("pins a kit built from its sources and from its tsc output as giving different names", async () => {
    const kit = join(repo, "packages/kit-tsc");
    await write(join(kit, "package.json"), { name: "@acme/kit-tsc", type: "module", version: "1.0.0" });
    await write(join(kit, "tsconfig.json"), {
      compilerOptions: { module: "ESNext", moduleResolution: "bundler", noCheck: true, outDir: "dist", rootDir: "src", skipLibCheck: true, target: "ES2022" },
      include: ["src"],
    });
    await write(join(kit, "src/x.ts"), `import { css } from "dx-styles";\nconst gap: string = "4px";\nexport const box = css({ color: "rgb(1, 2, 3)", rowGap: gap });\n`);
    spawnSync("node", [join(projectRoot, "node_modules/typescript/bin/tsc"), "-p", join(kit, "tsconfig.json")], { encoding: "utf8" });
    expect(existsSync(join(kit, "dist/x.js"))).toBe(true);

    const fromSources = await cliName(join(kit, "src"), join(kit, "src/x.ts"));
    const fromOutput = await cliName(join(kit, "dist"), join(kit, "dist/x.js"));

    expect(fromSources).toBe(salted("@acme/kit-tsc:src/x.ts"));
    expect(fromOutput).toBe(salted("@acme/kit-tsc:dist/x.js"));
    expect(fromOutput).not.toBe(fromSources);
  }, 60_000);
});

describe("a workspace package compiled by a Vite application", () => {
  it("salts the application's module and the package's source by their own packages, and leaves virtual modules to WyW", async () => {
    const { build } = await import("vite");
    const { default: wyw } = await import("@wyw-in-js/vite");
    const app = join(repo, "apps/web");
    await write(join(repo, "packages/ui/package.json"), { name: "@acme/ui", type: "module", version: "1.0.0" });
    await write(join(repo, "packages/ui/src/index.ts"), MODULE("uiBox", "rgb(7, 8, 9)"));
    await write(join(app, "package.json"), { name: "@acme/web", private: true, type: "module", version: "1.0.0" });
    await write(join(app, "src/own.ts"), MODULE("ownBox", "rgb(1, 1, 1)"));
    await write(join(app, "src/q.ts"), MODULE("qBox", "rgb(2, 2, 2)"));
    await write(
      join(app, "src/main.ts"),
      `import { ownBox } from "./own";\nimport { uiBox } from "../../../packages/ui/src/index.ts";\nimport { vBox } from "virtual:dx-theme.ts";\nimport { nBox } from "virtual:nul-theme.ts";\nimport { qBox as qa } from "./q.ts?dx=a&lang.ts";\nimport { qBox as qb } from "./q.ts?dx=b&lang.ts";\nexport const all = [ownBox, uiBox, vBox, nBox, qa, qb];\n`,
    );

    const buildApp = async (slug?: string) => {
      const output = await build({
        build: {
          cssMinify: false,
          emptyOutDir: true,
          lib: { entry: join(app, "src/main.ts"), formats: ["es"] },
          minify: false,
          outDir: join(app, "dist"),
          rollupOptions: { external: [/^dx-styles/] },
          write: false,
        },
        configFile: false,
        logLevel: "silent",
        plugins: [
          {
            enforce: "pre",
            load(id: string) {
              if (id === "virtual:dx-theme.ts") return MODULE("vBox", "rgb(4, 5, 6)");
              if (id === "\0virtual:nul-theme.ts") return MODULE("nBox", "rgb(4, 4, 4)");
              return null;
            },
            name: "virtual-styles",
            resolveId(id: string) {
              if (id === "virtual:dx-theme.ts") return id;
              if (id === "virtual:nul-theme.ts") return "\0virtual:nul-theme.ts";
              return null;
            },
          },
          wyw({
            displayName: true,
            include: [/\.[cm]?[jt]sx?(\?.*)?$/u, /virtual:dx-theme\.ts$/u],
            ...(slug === undefined ? {} : { classNameSlug: slug }),
          }),
        ],
        root: app,
      });
      const chunks = (Array.isArray(output) ? output : [output]).flatMap((entry) =>
        "output" in entry ? entry.output : [],
      );
      return {
        css: chunks.filter((chunk) => chunk.fileName.endsWith(".css")).map((chunk) => ("source" in chunk ? String(chunk.source) : "")).join("\n"),
        js: chunks.filter((chunk) => chunk.fileName.endsWith(".js")).map((chunk) => ("code" in chunk ? chunk.code : "")).join("\n"),
      };
    };

    const salt = await buildApp();
    const slug = await buildApp("[title]_[hash]");

    expect(classesOf(salt.css, "ownBox")).toEqual([salted("@acme/web:src/own.ts", "ownBox")]);
    expect(classesOf(salt.css, "uiBox")).toEqual([salted("@acme/ui:src/index.ts", "uiBox")]);
    // One file under two queries: Vite gives WyW the file without the query, so both share one name.
    expect(classesOf(salt.css, "qBox")).toEqual([salted("@acme/web:src/q.ts", "qBox")]);
    // A virtual module belongs to no package: WyW's own name, as under the explicit slug.
    expect(classesOf(salt.css, "vBox")).toEqual(classesOf(slug.css, "vBox"));
    expect(classesOf(salt.css, "vBox").length).toBe(1);
    // WyW does not compile a \0 module: its call runs at run time.
    expect(classesOf(salt.css, "nBox")).toEqual([]);
    expect(salt.js).toContain('css({ color: "rgb(4, 4, 4)" })');

    // The package's own CLI and Vite library builds give it the same name.
    const ui = join(repo, "packages/ui");
    const uiCli = join(ui, "cli-out");
    await write(join(ui, "wyw.config.cjs"), "module.exports = { displayName: true };\n");
    const cli = spawnSync(
      join(projectRoot, "node_modules/.bin/wyw-in-js"),
      ["-c", "wyw.config.cjs", "-r", "src", "-o", uiCli, "-i", uiCli, "-t", "-m", "esnext", "--no-prefixer", "src/**/*.ts"],
      { cwd: ui, encoding: "utf8" },
    );
    expect(cli.status).toBe(0);
    expect(classesOf(readFileSync(join(uiCli, "index.css"), "utf8"), "uiBox")).toEqual([
      salted("@acme/ui:src/index.ts", "uiBox"),
    ]);
    const library = await prepareAndBuildLibrary(ui);
    expect(classesOf(library, "uiBox")).toEqual([salted("@acme/ui:src/index.ts", "uiBox")]);
  }, 180_000);
});

async function prepareAndBuildLibrary(dir: string): Promise<string> {
  const { build } = await import("vite");
  const { default: wyw } = await import("@wyw-in-js/vite");
  const output = await build({
    build: {
      cssMinify: false,
      emptyOutDir: true,
      lib: { entry: join(dir, "src/index.ts"), formats: ["es"] },
      minify: false,
      outDir: join(dir, "dist-lib"),
      rollupOptions: { external: [/^dx-styles/] },
      write: false,
    },
    configFile: false,
    logLevel: "silent",
    plugins: [wyw({ displayName: true })],
    root: dir,
  });
  return (Array.isArray(output) ? output : [output])
    .flatMap((entry) => ("output" in entry ? entry.output : []))
    .filter((chunk) => chunk.fileName.endsWith(".css"))
    .map((chunk) => ("source" in chunk ? String(chunk.source) : ""))
    .join("\n");
}

describe("a Rollup build over two script blocks of one file", () => {
  it("gives each block its own name, the query in the hash input", async () => {
    const { rollup } = await import("rollup");
    const { default: wyw } = await import("@wyw-in-js/rollup");
    const kit = join(repo, "packages/kit");
    await write(join(kit, "src/Comp.vue"), "<template><div /></template>\n");
    await write(
      join(kit, "src/rollup-entry.js"),
      `import { sBox } from "./Comp.vue?vue&type=script&lang.ts";\nimport { tBox } from "./Comp.vue?vue&type=script&setup=true&lang.ts";\nexport const all = [sBox, tBox];\n`,
    );
    const css: string[] = [];
    const bundle = await rollup({
      external: [/^dx-styles/],
      input: join(kit, "src/rollup-entry.js"),
      plugins: [
        {
          load(id: string) {
            if (id.endsWith("Comp.vue?vue&type=script&lang.ts")) return MODULE("sBox", "rgb(10, 0, 0)");
            if (id.endsWith("Comp.vue?vue&type=script&setup=true&lang.ts")) return MODULE("tBox", "rgb(20, 0, 0)");
            return null;
          },
          name: "script-blocks",
          resolveId(id: string, importer?: string) {
            return id.startsWith("./Comp.vue?") && importer !== undefined ? resolve(dirname(importer), id) : null;
          },
        },
        // WyW decides by the file's extension without the query: a .vue file needs ".vue" in extensions.
        wyw({ displayName: true, extensions: [".cjs", ".cts", ".js", ".jsx", ".mjs", ".mts", ".ts", ".tsx", ".vue"] }),
        {
          name: "collect-css",
          transform(code: string, id: string) {
            if (!id.endsWith(".css")) return null;
            css.push(code);
            return { code: "export default undefined;\n", map: null };
          },
        },
      ],
    });
    await bundle.generate({ format: "es" });
    await bundle.close();
    const text = css.join("\n");

    expect(classesOf(text, "sBox")).toEqual([salted("@acme/kit:src/Comp.vue?vue&type=script&lang.ts", "sBox")]);
    expect(classesOf(text, "tBox")).toEqual([
      salted("@acme/kit:src/Comp.vue?vue&type=script&setup=true&lang.ts", "tBox"),
    ]);
  }, 120_000);
});

// The kits of the names matrix, built by the CLI (`-r src`) and a Vite
// library build (root: the kit's folder), against this checkout with the
// default salt and against the published 1.7.1 with WyW's own names.
const KITS = ["acme", "contoso"] as const;
const MODULES = ["tokens/tokens.styles.ts", "card/card.styles.ts", "button/button.styles.ts", "field/field.styles.ts"];
const CONFIGS: Readonly<Record<string, KitConfig>> = {
  atomic: { displayName: true, dxStyles: { output: "atomic" } },
  semantic: { displayName: true, dxStyles: {} },
  "semantic, minified": { displayName: false, dxStyles: { minifyClassNames: true } },
};
// An atom, or a name that hashes a resolved style without the plugin.
const DERIVED = /dx-(?:[0-9a-y][0-9a-z]|z[0-9a-z]{7})(?:[0-9a-z]{7})?_[0-9a-z]{8}|dx[stk]_[0-9a-z]+/gu;

const kitBuilds = new Map<string, Promise<Record<string, string>>>();

function kitBuild(kit: string, tool: KitTool, configName: string, copy: DxStylesCopy, slug = false) {
  const key = [kit, tool, configName, copy, slug].join("|");
  let found = kitBuilds.get(key);

  if (found === undefined) {
    found = (async () => {
      const config = CONFIGS[configName];
      const atomic = config.dxStyles.output === "atomic";
      const dir = join(workRoot, "kits", key.replaceAll(/\W+/gu, "-"), kit);
      // The atomic output refuses a nested @layer key in a style, so its kit leaves resetBox out.
      await prepareKit(join(projectRoot, "test/fixtures/salt-kits", kit), dir, copy, workRoot, (file, text) =>
        atomic && file === "card/card.styles.ts"
          ? text.replace(/\n\/\/ A free nested layer[^\n]*\nexport const resetBox[^\n]*\n/u, "")
          : text,
      );
      return buildKit(dir, tool, slug ? { ...config, classNameSlug: explicitSlug(config.displayName) } : config, join(dir, "..", "out"));
    })();
    kitBuilds.set(key, found);
  }

  return found;
}

/** WyW's hashes of the kit's calls, from the WyW root, each with the salted hash of the rule. */
function hashMap(tool: KitTool, kit: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const module of MODULES) {
    const fromRoot = tool === "cli" ? module : `src/${module}`;
    for (let index = 0; index < 24; index += 1) {
      map.set(slugify(`${fromRoot}:${index}`), slugify(`${kit}:src/${module}:${index}`));
    }
  }

  return map;
}

function substitute(text: string, map: ReadonlyMap<string, string>): string {
  const keys = [...map.keys()].sort((left, right) => right.length - left.length);
  return text.replace(new RegExp(`(?<=[a-z_])(${keys.join("|")})(?![a-z0-9])`, "gu"), (hash) => map.get(hash) ?? hash);
}

describe("1.7.1's output with each WyW hash replaced by the salted hash", () => {
  for (const kit of KITS) {
    for (const tool of ["cli", "vite"] as const) {
      for (const configName of Object.keys(CONFIGS)) {
        it(`equals the default build, ${kit}, ${tool}, ${configName}`, async () => {
          const map = hashMap(tool, kit);
          const published = await kitBuild(kit, tool, configName, "1.7.1");
          const branch = await kitBuild(kit, tool, configName, "branch");
          const expected = Object.fromEntries(Object.entries(published).map(([file, text]) => [file, substitute(text, map)]));

          expect(Object.keys(branch)).toEqual(Object.keys(expected));
          for (const file of Object.keys(expected)) {
            const built = withoutDeclarations(file, branch[file]).replace(DERIVED, "#");
            expect(`${file}\n${built}`).toBe(`${file}\n${expected[file].replace(DERIVED, "#")}`);
          }

          if (CONFIGS[configName].dxStyles.output === "atomic") {
            // An atom changes only when its declaration or selector holds a hashed name.
            // Each atom with its whole rule, the atom's own name written "#".
            const atoms = (css: string) => {
              const found = new Map<string, string>();
              parse(css).walkRules((rule) => {
                for (const [atom] of rule.selector.matchAll(/dx-[0-9a-z]+_[0-9a-z]{8}/gu)) {
                  found.set(atom, rule.toString().replaceAll(atom, "#"));
                }
              });
              return found;
            };
            const before = atoms(cssOf(published));
            const after = atoms(cssOf(branch));
            let unchanged = 0;
            let renamed = 0;
            for (const [atom, rule] of before) {
              const holdsHash = [...map.keys()].some((hash) => new RegExp(`(?<=[a-z_])${hash}(?![a-z0-9])`, "u").test(rule));
              if (holdsHash) {
                renamed += 1;
                expect(after.has(atom)).toBe(false);
              } else {
                unchanged += 1;
                expect(after.get(atom)).toBe(rule);
              }
            }
            expect(unchanged).toBeGreaterThan(0);
            expect(renamed).toBeGreaterThan(0);
          }
        }, 120_000);
      }
    }
  }
});

describe("names that do not depend on the WyW root", () => {
  for (const configName of Object.keys(CONFIGS)) {
    it(`are the same in the CLI with -r src and a Vite library build, ${configName}`, async () => {
      const cli = hashedNames(await kitBuild("acme", "cli", configName, "branch"));
      const vite = hashedNames(await kitBuild("acme", "vite", configName, "branch"));

      expect([...vite].sort()).toEqual([...cli].sort());
      expect(cli.size).toBeGreaterThan(0);
    }, 120_000);
  }
});

describe("contract leaf names", () => {
  it("are the same under the default salt and the explicit slug, in the CLI and Vite, and equal to 1.7.1's", async () => {
    const leaves = (files: Readonly<Record<string, string>>) =>
      [...new Set([...cssOf(files).matchAll(/--kit-[\w-]+/gu)].map((match) => match[0]))].sort();
    const published = leaves(await kitBuild("acme", "cli", "semantic", "1.7.1"));

    expect(published.length).toBeGreaterThan(0);
    for (const tool of ["cli", "vite"] as const) {
      expect(leaves(await kitBuild("acme", tool, "semantic", "branch"))).toEqual(published);
      expect(leaves(await kitBuild("acme", tool, "semantic", "branch", true))).toEqual(published);
    }
  }, 120_000);
});
