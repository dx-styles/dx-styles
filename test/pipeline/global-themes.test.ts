import { cp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import wyw from "@wyw-in-js/vite";
import { build } from "vite";
import { beforeAll, describe, expect, test } from "vitest";

import { checkoutRoot, pipelineRoot, readCssFiles } from "./builds";

// Which global themes of a library reach an application. The library is built as a UI kit ships,
// one module for each source module, and the application with Vite 8 at its default options. A
// bundler drops a module that runs nothing and is not in `sideEffects`, with its CSS.
const root = join(pipelineRoot, "global-themes");

const defaults = `createGlobalTheme(":root", contract, { bg: "white", fg: "black" })`;
const dark = `createGlobalTheme('[data-acme-theme="dark"]', tokens, { bg: "black" }, { sublayer: "themes" })`;
const component = (name: string) =>
  `const root = css({ color: tokens.fg });\nexport const ${name} = () => document.body.classList.add(root);`;
const sources: Readonly<Record<string, string>> = {
  contract: `import { createTokenContract } from "dx-styles";\nexport const contract = createTokenContract({ bg: null, fg: null }, { prefix: "acme" });`,
  tokens: `import { createGlobalTheme } from "dx-styles";\nimport { contract } from "./contract";\nexport const tokens: typeof contract = ${defaults};`,
  dark: `import { createGlobalTheme } from "dx-styles";\nimport { tokens } from "./tokens";\n${dark};`,
  // Reads the tokens in its styles only.
  card: `import { css } from "dx-styles";\nimport { tokens } from "./tokens";\n${component("Card")}`,
  // The same, and imports the themes for their CSS.
  field: `import { css } from "dx-styles";\nimport "./tokens";\nimport "./dark";\nimport { tokens } from "./tokens";\n${component("Field")}`,
  // Reads a token in code that runs.
  chart: `import { tokens } from "./tokens";\nexport const Chart = () => document.body.setAttribute("fill", tokens.bg);`,
  index: `import "./tokens";\nimport "./dark";\nexport { Card } from "./card";`,
};

async function writePackage(dir: string, sideEffects: readonly string[]): Promise<void> {
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({
      exports: { "./*": "./dist/*.js" },
      name: "acme",
      sideEffects,
      type: "module",
    }),
  );
}

async function buildLibrary(name: string, sideEffects: readonly string[]): Promise<string> {
  const dir = join(root, name);
  await mkdir(join(dir, "node_modules"), { recursive: true });
  await mkdir(join(dir, "src"));
  await symlink(checkoutRoot, join(dir, "node_modules", "dx-styles"), "junction");
  await writePackage(dir, sideEffects);
  for (const [file, text] of Object.entries(sources)) {
    await writeFile(join(dir, "src", `${file}.ts`), `${text}\n`);
  }

  await build({
    build: {
      cssCodeSplit: true,
      minify: false,
      rolldownOptions: {
        external: /^dx-styles/u,
        input: Object.fromEntries(
          Object.keys(sources).map((file) => [file, join(dir, "src", `${file}.ts`)]),
        ),
        output: {
          assetFileNames: "[name][extname]",
          entryFileNames: "[name].js",
          format: "es",
          preserveModules: true,
          preserveModulesRoot: join(dir, "src"),
        },
        preserveEntrySignatures: "strict",
      },
    },
    configFile: false,
    logLevel: "silent",
    plugins: [
      wyw({
        configFile: false,
        processors: { dxStyles: { cascade: { layer: "acme" } } },
      }),
    ],
    root: dir,
  });

  return dir;
}

let appIndex = 0;

/** Builds an application that installs the library, and names the global themes in its CSS. */
async function buildApp(
  library: string,
  sideEffects: readonly string[],
  main: string,
): Promise<string[]> {
  appIndex += 1;
  const dir = join(root, `app-${appIndex}`);
  const installed = join(dir, "node_modules", "acme");
  await cp(join(library, "dist"), join(installed, "dist"), { recursive: true });
  await writePackage(installed, sideEffects);
  await writeFile(join(dir, "package.json"), JSON.stringify({ name: "app", type: "module" }));
  await writeFile(join(dir, "index.html"), '<script type="module" src="./main.js"></script>');
  await writeFile(join(dir, "main.js"), main);
  await build({ configFile: false, logLevel: "silent", root: dir });

  const css = (await readCssFiles(join(dir, "dist"))).join("\n");
  return [
    ...(css.includes("@layer acme.tokens{:root{--acme-bg:white") ? ["tokens"] : []),
    ...(css.includes("@layer acme.themes{[data-acme-theme=dark]{--acme-bg:black") ? ["dark"] : []),
  ];
}

const css = "**/*.css";
const modules = ["tokens", "dark"];
const built = modules.map((module) => `./dist/${module}.js`);
const listed = [css, ...modules.map((module) => `./src/${module}.ts`), ...built];

describe("the global themes of a library in an application", () => {
  let library = "";

  beforeAll(async () => {
    await rm(root, { force: true, recursive: true });
    library = await buildLibrary("acme", listed);
  });

  test.each<[string, string, readonly string[], readonly string[]]>([
    ["read in css() alone", 'import { Card } from "acme/card"; Card();', [css], []],
    ["read in css() alone, and listed", 'import { Card } from "acme/card"; Card();', listed, []],
    ["imported bare by a component", 'import { Field } from "acme/field"; Field();', [css], []],
    [
      "imported bare by a component, and listed",
      'import { Field } from "acme/field"; Field();',
      listed,
      modules,
    ],
    ["read in code that runs", 'import { Chart } from "acme/chart"; Chart();', [css], ["tokens"]],
    [
      "imported bare by an entry that is not listed",
      'import { Card } from "acme/index"; Card();',
      listed,
      [],
    ],
    [
      "imported bare by an entry, with the entry listed too",
      'import { Card } from "acme/index"; Card();',
      [...listed, "./dist/index.js"],
      modules,
    ],
    ["an entry of their own", 'import "acme/tokens"; import "acme/dark";', [css], []],
    [
      "an entry of their own, and listed",
      'import "acme/tokens"; import "acme/dark";',
      listed,
      modules,
    ],
  ])("%s", async (_name, main, sideEffects, kept) => {
    expect(await buildApp(library, sideEffects, main)).toEqual(kept);
  });

  test("a library that lists its built modules alone loses the bare import in its own build", async () => {
    const other = await buildLibrary("acme-built-only", [css, ...built]);
    const field = (dir: string) => readFile(join(dir, "dist", "field.js"), "utf8");

    expect(await field(library)).toContain('import "./tokens.js";');
    expect(await field(other)).not.toContain('"./tokens.js"');
    expect(await buildApp(other, listed, 'import { Field } from "acme/field"; Field();')).toEqual(
      [],
    );
  });
});
