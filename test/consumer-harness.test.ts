import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { installTarball, listPackedFiles, packPackage } from "./packed-package";
import { readGuide } from "./read-guide";
import { errorOf, transformStyles } from "./wyw-transform";
import { isWywAtLeast } from "./wyw-version";

/**
 * The consumer harness: a fixture library built the way UI kits ship, and
 * applications that install the packed library and the packed dx-styles.
 *
 * - `acme`: built with the `vite.config.ts` and the `package.json` of
 *   `docs/publishing-a-library.md`, declarations by `tsc -b`, and the styling
 *   manifest that the package makes of WyW's metadata. A second build runs `tsc`
 *   and the command of that page.
 * - `app`: builds with WyW, reads the library's values in its own styles and
 *   type-checks against the emitted declarations.
 * - `northwind`: a kit on the packed library that extends one of its blocks.
 * - `jest-app` and `vitest-app`: render the library's component under Jest
 *   (jsdom, CommonJS mode) and Vitest (jsdom), with the configs of
 *   `docs/using-a-library.md`, and replace `dx-styles` with
 *   `dx-styles/test-support` for a component module. `vitest-app` reads the
 *   computed styles that the page's `app.css` gives.
 * - `bun-app`: the same replacement with Bun's `mock.module`.
 * - `plain`: imports the root under Node and Bun without the plugin and without
 *   a DOM and calls every value export.
 * - `vue-kit`: a kit of Vue single-file components, built in library mode.
 *
 * `shared/contracts.js` declares token contracts, references, parts and an extension. The application
 * builds it, every other consumer loads it without the plugin, and all of them
 * must give the same names and values.
 *
 * Every tool runs in a child process, as an application runs it. Run
 * `bun run build:wyw`, `bun run build:js` and `bun run build:types` first: the
 * harness packs the built package.
 */

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixturesRoot = join(projectRoot, "test", "consumer-harness");
const bin = {
  jest: join(projectRoot, "node_modules", "jest", "bin", "jest.js"),
  tsc: join(projectRoot, "node_modules", "typescript", "bin", "tsc"),
  vite: join(projectRoot, "node_modules", "vite", "bin", "vite.js"),
  vitest: join(projectRoot, "node_modules", "vitest", "vitest.mjs"),
  wyw: join(projectRoot, "node_modules", "@wyw-in-js", "cli", "bin", "wyw-in-js.js"),
};

const SHARED_MODULES = ["card.js", "contract-errors.js", "contracts.js"];

/** What the consumers without the plugin give for `shared/contracts.js` and `shared/contract-errors.js`. */
interface ContractResults {
  readonly card: unknown;
  readonly messages: readonly string[];
  readonly references: unknown;
  readonly tokens: unknown;
}

let workRoot = "";
let dxStylesTarball = "";
let acmeTarball = "";
let acmeRoot = "";
/** The exports of `shared/contracts.js` in the application's build. */
let builtContracts: Omit<ContractResults, "messages"> | null = null;

function run(
  command: string,
  args: readonly string[],
  cwd: string,
  env: Readonly<Record<string, string>> = {},
): string {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
  });

  if (result.status !== 0) {
    throw new Error(
      `${[command, ...args].join(" ")} failed in ${cwd} (${String(result.status ?? result.signal)}):\n${result.stdout}\n${result.stderr}`,
    );
  }

  return result.stdout;
}

/** Copies a fixture into the work folder and installs the packed packages it uses. */
async function setUpFixture(
  name: string,
  packages: Readonly<Record<string, string>>,
  /** Modules of `shared` to copy, by the folder they go to. */
  shared: Readonly<Record<string, readonly string[]>> = {},
  copyName = name,
): Promise<string> {
  const target = join(workRoot, copyName);
  await cp(join(fixturesRoot, name), target, { recursive: true });

  for (const [folder, files] of Object.entries(shared)) {
    for (const file of files) {
      await cp(join(fixturesRoot, "shared", file), join(target, folder, file));
    }
  }

  for (const [packageName, tarball] of Object.entries(packages)) {
    await installTarball(tarball, join(target, "node_modules"), packageName);
  }

  return target;
}

/** Copies `acme` with the `package.json` of the guide. */
async function setUpAcme(copyName: string): Promise<string> {
  const target = await setUpFixture("acme", { "dx-styles": dxStylesTarball }, {}, copyName);
  const manifest = readGuide("publishing-a-library.md", "## `package.json`", "json");
  await writeFile(join(target, "package.json"), manifest);

  return target;
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

function readCss(dir: string): string {
  return listFiles(dir)
    .filter((file) => file.endsWith(".css"))
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");
}

function readBuiltModule(file: string, expression: string, cwd: string): unknown {
  const script = `const m = await import(${JSON.stringify(pathToFileURL(file).href)}); console.log(JSON.stringify(${expression}));`;
  return JSON.parse(run("node", ["--input-type=module", "--eval", script], cwd)) as unknown;
}

/** Compares contracts that a consumer made without the plugin with those of the application's build. */
function expectBuiltContracts(consumer: string, results: ContractResults): void {
  const { messages, ...contracts } = results;

  if (builtContracts === null) {
    throw new Error("The test of the application's build runs before the ones that compare with it.");
  }

  expect(contracts, consumer).toEqual(builtContracts);
  expect(messages, consumer).toEqual([
    expect.stringContaining('key "a b" of leaf "a b" holds " " (U+0020)'),
    expect.stringContaining('$default of leaf "gap" is the number 4. Write "4px" for a length'),
    expect.stringContaining('leaf "gap" has an unknown key "$defualt"'),
    expect.stringContaining('has an unknown option "catgory". Known options: prefix, '),
    expect.stringContaining('option "declaredOn" holds "root", which is not a part handle'),
    expect.stringContaining('part "root" lists the state "opne", which the option states does not have.'),
    expect.stringContaining('extendParts() argument 1 is an object. Pass a block, the result of defineParts().'),
    expect.stringContaining('assignVars() leaf "gap" is "var(--a b)", which is not one var() reference'),
    expect.stringContaining('setVar() argument is "--gap", which is not one var() reference'),
    expect.stringContaining('varName() argument is "var(--dx styles)", which is not one var() reference'),
    expect.stringContaining("fallbackVar() argument 3 follows a fallback that is a value"),
    expect.stringContaining('createGlobalTheme() got the selector ":root{", which is not'),
  ]);
}

const readContracts = (dir: string) =>
  JSON.parse(readFileSync(join(dir, "contracts.json"), "utf8")) as ContractResults;

beforeAll(async () => {
  expect(existsSync(join(projectRoot, "dist", "index.d.ts"))).toBe(true);

  const tempRootBase = join(projectRoot, ".tmp", "consumer-harness");
  await mkdir(tempRootBase, { recursive: true });
  workRoot = await mkdtemp(join(tempRootBase, "run-"));
  dxStylesTarball = packPackage(projectRoot, workRoot);

  acmeRoot = await setUpAcme("acme");
  await writeFile(
    join(acmeRoot, "vite.config.mjs"),
    readGuide("publishing-a-library.md", "## Build with Vite"),
  );
  run(
    "node",
    [bin.vite, "build", "--config", join(acmeRoot, "vite.config.mjs"), acmeRoot],
    acmeRoot,
  );
  run("node", [bin.tsc, "-b", join(acmeRoot, "tsconfig.json")], acmeRoot);
  await rm(join(acmeRoot, "styling-manifest.json"), { force: true });
  run("node", [join(acmeRoot, "write-manifest.mjs")], acmeRoot);
  acmeTarball = packPackage(acmeRoot, workRoot);
}, 180_000);

afterAll(async () => {
  if (workRoot !== "") {
    await rm(workRoot, { force: true, recursive: true });
  }
});

describe("consumer harness", () => {
  it("builds the fixture library as UI kits ship", () => {
    const built = listFiles(join(acmeRoot, "dist")).map((file) => relative(acmeRoot, file));

    // WyW writes its metadata into the output folder...
    expect(built.some((file) => file.endsWith(".wyw-in-js.json"))).toBe(true);
    // ...and the package's `files` keeps it out of the tarball.
    const packed = listPackedFiles(acmeRoot);
    expect(packed.filter((file) => file.endsWith(".wyw-in-js.json"))).toEqual([]);
    expect(packed).toContain("dist/button.js");
    expect(packed).toContain("dist/button.d.ts");
    expect(packed).toContain("dist/tokens.d.ts");

    // The component module renders with a recipe, so its built module imports the runtime.
    const button = readFileSync(join(acmeRoot, "dist", "button.js"), "utf8");
    expect(button).toMatch(/from "dx-styles\/runtime"/u);
  });

  it("collects the styling manifest that the fixture library commits", () => {
    const manifest = readFileSync(join(acmeRoot, "styling-manifest.json"), "utf8");

    // Other packages hold this file, so a later 2.x may add to it, and never change or remove anything.
    expect(manifest).toBe(
      readFileSync(join(fixturesRoot, "acme", "styling-manifest.json"), "utf8"),
    );
    expect(listPackedFiles(acmeRoot)).toContain("styling-manifest.json");
  });

  it("builds an application that reads the library's values and type-checks against its declarations", async () => {
    const appRoot = await setUpFixture(
      "app",
      { acme: acmeTarball, "dx-styles": dxStylesTarball },
      { src: ["contracts.js"] },
    );
    run(
      "node",
      [bin.vite, "build", "--config", join(appRoot, "vite.config.mjs"), appRoot],
      appRoot,
    );
    run("node", [bin.tsc, "-p", join(appRoot, "tsconfig.json")], appRoot);

    // The names come from the values the built application exports, as a caller reads them.
    const values = readBuiltModule(
      join(appRoot, "dist", "main.js"),
      "{ assignments: m.assignments, button: m.mutedButtonClassName, contracts: m.contracts, dark: m.darkClassName, keyframes: m.keyframesName, panel: m.panel, popup: m.popup, popupAttributes: m.popupAttributes, popupClassName: m.popupClassName }",
      appRoot,
    ) as {
      assignments: Record<string, unknown>;
      button: string;
      contracts: Record<"buttonVars" | "defaults" | "tokens", unknown> & {
        internals: { ring: { width: string } };
      };
      dark: string;
      keyframes: string;
      panel: string;
      popup: string;
      popupAttributes: unknown;
      popupClassName: string;
    };
    const appCss = readCss(join(appRoot, "dist"));
    const buttonClassNames = values.button.split(" ");

    expect(buttonClassNames.length).toBeGreaterThan(0);
    // The library's CSS reaches the application's build...
    for (const className of buttonClassNames) {
      expect(appCss).toContain(`.${className}{`);
    }
    expect(appCss).toContain(`@keyframes ${values.keyframes}{`);
    expect(appCss).toContain("--acme-color-brand:rebeccapurple");
    // ...and the application's own rule reads the contract and the keyframes.
    const panelRule = appCss.split(`.${values.panel}{`)[1]?.split("}")[0];
    expect(panelRule).toContain("border-color:var(--acme-color-brand)");
    expect(panelRule).toContain(`animation-name:${values.keyframes}`);

    // The library's parts give their classes and the selectors of their states.
    expect(values.popupClassName).toBe(`acme-select__popup ${values.popup}`);
    for (const rule of [
      `.${values.popup}[data-side="top"]{color:red;}`,
      `.${values.popup}:not(:is([data-side="top"], [data-side="bottom"])){color:green;}`,
      `.acme-select[disabled] .${values.popup}{opacity:0.5;}`,
      `.acme-menu[data-state="open"] .${values.popup}{opacity:0;}`,
    ]) {
      expect(appCss).toContain(rule);
    }

    expect(values.popupAttributes).toEqual([
      { "data-size": "md" },
      { "data-modal": "", "data-size": "sm" },
    ]);

    // The theme module gives the library's own contract and a class that an application may write.
    expect(values.contracts.defaults).toEqual(values.contracts.tokens);
    expect(values.dark).toBe("acme-dark");
    expect(appCss).toMatch(/:root\{--acme-color-brand:navy;--acme-color-surface:white;\}/u);
    for (const selector of [".acme-dark", '[data-acme-theme="dark"]']) {
      expect(appCss).toContain(`${selector}{--acme-color-surface:black;`);
    }

    // A default is in every reference, and a leaf that refers to another one keeps both.
    const { buttonVars, internals, tokens } = values.contracts;
    expect(tokens).toEqual({
      color: {
        brand: "var(--acme-color-brand)",
        surface: "var(--acme-color-surface)",
        text: "var(--acme-text, black)",
      },
      gap: "var(--acme-gap, 4px)",
    });
    expect(buttonVars).toEqual({
      bg: "var(--acme-button-bg, var(--acme-color-brand))",
      bgHover: "var(--acme-button-bg-hover, var(--acme-color-brand, gray))",
    });
    expect(internals.ring.width).toMatch(/^var\(--acme-internal-[a-z0-9]+, 2px\)$/u);
    expect(appCss).toContain("background-color:var(--acme-button-bg, var(--acme-color-brand))");
    expect(panelRule).toContain("color:var(--acme-text, black)");
    expect(panelRule).toContain("gap:var(--acme-gap, 4px)");
    expect(panelRule).toContain(`outline-width:${internals.ring.width}`);
    expect(values.assignments).toEqual({
      "--acme-button-bg": "red",
      "--acme-gap": 8,
      "--acme-text": "navy",
      [internals.ring.width.slice("var(".length, internals.ring.width.indexOf(","))]: "3px",
    });

    builtContracts = readBuiltModule(
      join(appRoot, "dist", "contracts.js"),
      "{ card: m.card, references: m.references, tokens: m.tokens }",
      appRoot,
    ) as ContractResults;
    const built = readFileSync(join(appRoot, "dist", "contracts.js"), "utf8");
    expect(built).toContain('"var(--acme-app-gap, 4px)"');
    expect(built).not.toMatch(/createTokenContract|declaredOn|Palette/u);
  }, 120_000);

  it("builds the fixture library with tsc and WyW's CLI, for the same application", async () => {
    const cliRoot = await setUpAcme("acme-cli");
    const heading = "## Build without Vite";
    await writeFile(
      join(cliRoot, "wyw.config.mjs"),
      readGuide("publishing-a-library.md", heading, "js"),
    );
    run(
      "node",
      [bin.tsc, "-p", "tsconfig.json", "--emitDeclarationOnly", "false", "--outDir", "dist"],
      cliRoot,
    );
    const command = readGuide("publishing-a-library.md", heading, "sh");
    expect(command).toStartWith("wyw-in-js ");
    run("sh", ["-c", command.replace("wyw-in-js", `node "${bin.wyw}"`)], cliRoot);

    const built = (file: string) => readFileSync(join(cliRoot, "dist", file), "utf8");
    expect(built("theme.js")).toContain('import "./theme.css";');
    expect(built("tokens.js")).not.toContain("createTokenContract(");
    // This module emits no CSS, so its calls stay.
    expect(built("parts.js")).toContain("defineParts(");

    const appRoot = await setUpFixture(
      "app",
      {
        acme: packPackage(cliRoot, await mkdtemp(join(workRoot, "pack-"))),
        "dx-styles": dxStylesTarball,
      },
      { src: ["contracts.js"] },
      "app-cli",
    );
    run(
      "node",
      [bin.vite, "build", "--config", join(appRoot, "vite.config.mjs"), appRoot],
      appRoot,
    );
    const { button, keyframes } = readBuiltModule(
      join(appRoot, "dist", "main.js"),
      "{ button: m.mutedButtonClassName, keyframes: m.keyframesName }",
      appRoot,
    ) as { button: string; keyframes: string };
    const appCss = readCss(join(appRoot, "dist"));
    for (const rule of [...button.split(" ").map((name) => `.${name}{`), `@keyframes ${keyframes}{`]) {
      expect(appCss).toContain(rule);
    }
    expect(appCss).toContain(".acme-dark{--acme-color-surface:black;");
  }, 120_000);

  it("renders the packed library's component under Jest and replaces dx-styles with test-support", async () => {
    const jestRoot = await setUpFixture(
      "jest-app",
      { acme: acmeTarball, "dx-styles": dxStylesTarball },
      { ".": SHARED_MODULES },
    );
    await writeFile(
      join(jestRoot, "library.config.cjs"),
      readGuide("using-a-library.md", "## Tests", "js"),
    );
    run("node", [bin.jest, "--ci", "--config", join(jestRoot, "jest.config.cjs")], jestRoot);
    expectBuiltContracts("Jest", readContracts(jestRoot));
  }, 120_000);

  it("renders the packed library's component under Vitest and replaces dx-styles with test-support", async () => {
    const vitestRoot = await setUpFixture(
      "vitest-app",
      { acme: acmeTarball, "dx-styles": dxStylesTarball },
      { ".": SHARED_MODULES },
    );
    for (const [file, code] of Object.entries({
      "app.css": readGuide("using-a-library.md", "## Restyle a component", "css"),
      "layers.css": readGuide("using-a-library.md", "## The application's statement", "css"),
      "vitest.config.mjs": readGuide("using-a-library.md", "## Tests"),
    })) {
      await writeFile(join(vitestRoot, file), code);
    }
    const output = run("node", [bin.vitest, "run", "--root", vitestRoot], vitestRoot, {
      // The jsdom of this repository is the one that Jest installs, which ignores rules in layers.
      NODE_OPTIONS: `--import ${pathToFileURL(join(vitestRoot, "use-jsdom-31.mjs")).href}`,
    });
    expect(output).toContain("5 passed");
    expectBuiltContracts("Vitest", readContracts(vitestRoot));
  }, 120_000);

  it("replaces dx-styles with test-support under Bun's mock.module", async () => {
    const bunRoot = await setUpFixture(
      "bun-app",
      { "dx-styles": dxStylesTarball },
      { ".": SHARED_MODULES },
    );
    run(process.execPath, ["test", "./test-support.test.js"], bunRoot);
    expectBuiltContracts("Bun", readContracts(bunRoot));
  }, 120_000);

  it("calls every value export of the root under Node and Bun without the plugin", async () => {
    const plainRoot = await setUpFixture(
      "plain",
      { "dx-styles": dxStylesTarball },
      { ".": SHARED_MODULES },
    );
    const script = join(plainRoot, "call-every-export.mjs");

    for (const runtime of ["node", process.execPath]) {
      const results = JSON.parse(run(runtime, [script], plainRoot)) as Record<string, unknown>;
      expect(results.assignVars, runtime).toEqual({ "--plain-color-fg": "black" });
      expect(results.variantAttributes, runtime).toEqual({ "data-wide": "" });
      expect(results.varName, runtime).toMatch(/^--/u);

      expectBuiltContracts(
        runtime,
        JSON.parse(run(runtime, ["print-contracts.mjs"], plainRoot)) as ContractResults,
      );
    }
  }, 120_000);

  // WyW's `static` strategy evaluates no module: it reads a published contract only as a
  // plain object literal in a `const`.
  it("reads the packed library's contracts without evaluation, and neither a frozen copy nor a var", async () => {
    const staticRoot = join(workRoot, "static-app");
    await mkdir(staticRoot, { recursive: true });
    await installTarball(acmeTarball, join(staticRoot, "node_modules"), "acme");
    await installTarball(dxStylesTarball, join(staticRoot, "node_modules"), "dx-styles");
    const build = (from: string) =>
      transformStyles(
        [
          'import { css } from "dx-styles";',
          `import { buttonVars, internals } from ${JSON.stringify(from)};`,
          "export const box = css({ color: buttonVars.bgHover, width: internals.ring.width });",
        ].join("\n"),
        join(staticRoot, "entry.ts"),
        { pluginOptions: { eval: { strategy: "static" } }, root: staticRoot },
      );

    const { cssText } = await build("acme/tokens");
    expect(cssText).toContain(
      "color:var(--acme-button-bg-hover, var(--acme-color-brand, gray));",
    );
    expect(cssText).toMatch(/width:var\(--acme-internal-[a-z0-9]+, 2px\);/u);

    const published = readFileSync(join(acmeRoot, "dist", "tokens.js"), "utf8")
      .split("\n")
      .filter((line) => !line.startsWith("import "))
      .join("\n");
    expect(published).toContain("const buttonVars = {");
    const copies = {
      "frozen.js": published.replaceAll(
        /const (\w+) = (\{[\s\S]*?\n\});/gu,
        "const $1 = Object.freeze($2);",
      ),
      "plain.js": published,
      "var.js": published.replaceAll(/^const /gmu, "var "),
    };
    for (const [file, text] of Object.entries(copies)) {
      await writeFile(join(staticRoot, file), text);
    }

    expect((await build("./plain.js")).cssText).toBe(cssText);
    const failure = "imported value isn't statically analyzable from";
    expect(await errorOf(() => build("./frozen.js"))).toContain(`${failure} ./frozen.js`);
    expect(await errorOf(() => build("./var.js"))).toContain(`${failure} ./var.js`);
  }, 60_000);

  it("reads the packed library's parts through a second package, with and without evaluation", async () => {
    const appRoot = join(workRoot, "parts-app");
    const northwindRoot = join(appRoot, "node_modules", "northwind");
    await mkdir(northwindRoot, { recursive: true });
    await installTarball(acmeTarball, join(appRoot, "node_modules"), "acme");
    await installTarball(dxStylesTarball, join(appRoot, "node_modules"), "dx-styles");
    await writeFile(
      join(northwindRoot, "package.json"),
      JSON.stringify({
        exports: { ".": "./index.js", "./all": "./all.js" },
        name: "northwind",
        type: "module",
      }),
    );
    await writeFile(join(northwindRoot, "index.js"), 'export { menu, select } from "acme";\n');
    await writeFile(join(northwindRoot, "all.js"), 'export * from "acme";\n');
    const build = (from: string, strategy: string) =>
      transformStyles(
        [
          'import { css } from "dx-styles";',
          `import { menu, select } from ${JSON.stringify(from)};`,
          "export const box = css({",
          '  [select.popup.is.side.top]: { color: "red" },',
          '  [`${select.root.when.disabled} &`]: { color: "green" },',
          '  [`${menu.root.not.open} > span`]: { color: "blue" },',
          '  [select.popup.not.focused]: { color: "navy" },',
          '  [`${menu.root.when.current} &`]: { color: "teal" },',
          "});",
        ].join("\n"),
        join(appRoot, "entry.ts"),
        { classNameSlug: "[title]", pluginOptions: { eval: { strategy } }, root: appRoot },
      );

    const cssText = [
      '.box[data-side="top"]{color:red;}',
      ".acme-select[disabled] .box{color:green;}",
      '.box:not([data-state="open"])>span{color:blue;}',
      ".box:not(:is(:focus-visible, .acme-focused *)){color:navy;}",
      ".acme-menu.acme-menu-current .box{color:teal;}",
    ].join("");

    for (const strategy of ["static", "hybrid"]) {
      expect((await build("northwind", strategy)).cssText.trim(), strategy).toBe(cssText);
    }

    if (isWywAtLeast("2.8.0")) {
      expect((await build("northwind/all", "static")).cssText.trim()).toBe(cssText);
    } else {
      expect(await errorOf(() => build("northwind/all", "static"))).toContain(
        'eval.strategy: "static" cannot fall back to the build-time evaluator',
      );
    }
  }, 60_000);

  it("reads a second kit's extension of the packed library, with and without evaluation", async () => {
    const northwindRoot = await setUpFixture("northwind", {
      acme: acmeTarball,
      "dx-styles": dxStylesTarball,
    });
    run(
      "node",
      [bin.vite, "build", "--config", join(northwindRoot, "vite.config.mjs"), northwindRoot],
      northwindRoot,
    );
    expect(readFileSync(join(northwindRoot, "dist", "index.js"), "utf8")).not.toMatch(/\bimport\b/u);

    const appRoot = join(workRoot, "extension-app");
    for (const [name, tarball] of Object.entries({
      acme: acmeTarball,
      "dx-styles": dxStylesTarball,
      northwind: packPackage(northwindRoot, workRoot),
    })) {
      await installTarball(tarball, join(appRoot, "node_modules"), name);
    }

    for (const strategy of ["static", "hybrid"]) {
      const { cssText } = await transformStyles(
        [
          'import { select } from "acme";',
          'import { css } from "dx-styles";',
          'import { northwindSelect } from "northwind";',
          "const parts = { ...select, ...northwindSelect };",
          "export const box = css({",
          '  [northwindSelect.popup.is.side.top]: { color: "red" },',
          '  [northwindSelect.popup.is.northwindLoading]: { color: "green" },',
          '  [`${northwindSelect.northwindBadge.when.open} &`]: { color: "blue" },',
          '  [`${parts.root.when.disabled} &`]: { color: "navy" },',
          '  [parts.popup.not.disabled]: { color: "teal" },',
          "});",
        ].join("\n"),
        join(appRoot, "entry.ts"),
        { classNameSlug: "[title]", pluginOptions: { eval: { strategy } }, root: appRoot },
      );

      expect(cssText.trim(), strategy).toBe(
        [
          '.box[data-side="top"]{color:red;}',
          '.box[aria-busy="true"]{color:green;}',
          '.northwind-select__badge[data-state="open"] .box{color:blue;}',
          ".acme-select[disabled] .box{color:navy;}",
          ".box:not([disabled]){color:teal;}",
        ].join(""),
      );
    }
  }, 120_000);

  it("reads emptyValue of the packed dx-styles without evaluation", async () => {
    const libraryRoot = join(workRoot, "static-library");
    await mkdir(libraryRoot, { recursive: true });
    await installTarball(dxStylesTarball, join(libraryRoot, "node_modules"), "dx-styles");

    const { code, cssText } = await transformStyles(
      [
        'import { createTokenContract, css, emptyValue } from "dx-styles";',
        "export const cardVars = createTokenContract(",
        '  { raised: { $default: emptyValue } }, { prefix: "acme-card" },',
        ");",
        'export const raised = css({ "--acme-card-raised": emptyValue });',
      ].join("\n"),
      join(libraryRoot, "card.ts"),
      { pluginOptions: { eval: { strategy: "static" } }, root: libraryRoot },
    );

    expect(code).toContain('"var(--acme-card-raised, var(--dx-styles-empty,))"');
    expect(cssText).toContain("--acme-card-raised:var(--dx-styles-empty,);");
  }, 60_000);

  it("builds and renders a kit of Vue components, whose types take assignments as a style", async () => {
    const vueRoot = await setUpFixture("vue-kit", { "dx-styles": dxStylesTarball });
    run("node", [bin.vite, "build", "--config", join(vueRoot, "vite.config.mjs"), vueRoot], vueRoot);
    run("node", [bin.tsc, "-p", join(vueRoot, "tsconfig.json")], vueRoot);
    await writeFile(
      join(vueRoot, "render.mjs"),
      [
        'import { createSSRApp, h } from "vue";',
        'import { renderToString } from "vue/server-renderer";',
        'import { Toolbar } from "./dist/index.js";',
        "const render = (props) => renderToString(createSSRApp({ render: () => h(Toolbar, props) }));",
        "console.log(JSON.stringify([await render({}), await render({ gap: 8 })]));",
      ].join("\n"),
    );
    const [plain, spaced] = JSON.parse(run("node", ["render.mjs"], vueRoot)) as [string, string];
    const className = /class="(?<name>[^"]+)"/u.exec(plain)?.groups?.name ?? "";

    expect(readCss(join(vueRoot, "dist"))).toMatch(
      new RegExp(`\\.${className}\\{[^}]*gap:var\\(--northwind-toolbar-gap, 4px\\);\\}`, "u"),
    );
    expect(plain).toContain('style="--northwind-toolbar-ring-color:navy;"');
    expect(spaced).toContain('style="--northwind-toolbar-ring-color:navy;--northwind-toolbar-gap:8px;"');
  }, 120_000);
});
