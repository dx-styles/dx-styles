import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { installTarball, listPackedFiles, packPackage } from "./packed-package";

/**
 * The consumer harness: a fixture library built the way UI kits ship, and
 * applications that install the packed library and the packed dx-styles.
 *
 * - `acme`: Vite library mode with `preserveModules` and WyW's `outputMetadata`,
 *   declarations by `tsc -b`, and a `files` list that keeps WyW's metadata out.
 * - `app`: builds with WyW, reads the library's values in its own styles and
 *   type-checks against the emitted declarations.
 * - `jest-app` and `vitest-app`: render the library's component under Jest
 *   (jsdom, CommonJS mode) and Vitest (jsdom), and replace `dx-styles` with
 *   `dx-styles/test-support` for a component module.
 * - `bun-app`: the same replacement with Bun's `mock.module`.
 * - `plain`: imports the root under Node and Bun without the plugin and without
 *   a DOM and calls every value export.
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
};

let workRoot = "";
let dxStylesTarball = "";
let acmeTarball = "";
let acmeRoot = "";

function run(command: string, args: readonly string[], cwd: string): string {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });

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
  options: { readonly withCard?: boolean } = {},
): Promise<string> {
  const target = join(workRoot, name);
  await cp(join(fixturesRoot, name), target, { recursive: true });

  if (options.withCard === true) {
    await cp(join(fixturesRoot, "shared", "card.js"), join(target, "card.js"));
  }

  for (const [packageName, tarball] of Object.entries(packages)) {
    await installTarball(tarball, join(target, "node_modules"), packageName);
  }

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

beforeAll(async () => {
  expect(existsSync(join(projectRoot, "dist", "index.d.ts"))).toBe(true);

  const tempRootBase = join(projectRoot, ".tmp", "consumer-harness");
  await mkdir(tempRootBase, { recursive: true });
  workRoot = await mkdtemp(join(tempRootBase, "run-"));
  dxStylesTarball = packPackage(projectRoot, workRoot);

  acmeRoot = await setUpFixture("acme", { "dx-styles": dxStylesTarball });
  run(
    "node",
    [bin.vite, "build", "--config", join(acmeRoot, "vite.config.mjs"), acmeRoot],
    acmeRoot,
  );
  run("node", [bin.tsc, "-b", join(acmeRoot, "tsconfig.json")], acmeRoot);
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

  it("builds an application that reads the library's values and type-checks against its declarations", async () => {
    const appRoot = await setUpFixture("app", { acme: acmeTarball, "dx-styles": dxStylesTarball });
    run(
      "node",
      [bin.vite, "build", "--config", join(appRoot, "vite.config.mjs"), appRoot],
      appRoot,
    );
    run("node", [bin.tsc, "-p", join(appRoot, "tsconfig.json")], appRoot);

    // The names come from the values the built application exports, as a caller reads them.
    const entry = pathToFileURL(join(appRoot, "dist", "main.js")).href;
    const values = JSON.parse(
      run(
        "node",
        [
          "--input-type=module",
          "--eval",
          `const m = await import(${JSON.stringify(entry)}); console.log(JSON.stringify({ button: m.mutedButtonClassName, keyframes: m.keyframesName, panel: m.panel }));`,
        ],
        appRoot,
      ),
    ) as { button: string; keyframes: string; panel: string };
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
  }, 120_000);

  it("renders the packed library's component under Jest and replaces dx-styles with test-support", async () => {
    const jestRoot = await setUpFixture(
      "jest-app",
      { acme: acmeTarball, "dx-styles": dxStylesTarball },
      { withCard: true },
    );
    run("node", [bin.jest, "--ci", "--config", join(jestRoot, "jest.config.cjs")], jestRoot);
  }, 120_000);

  it("renders the packed library's component under Vitest and replaces dx-styles with test-support", async () => {
    const vitestRoot = await setUpFixture(
      "vitest-app",
      { acme: acmeTarball, "dx-styles": dxStylesTarball },
      { withCard: true },
    );
    const output = run("node", [bin.vitest, "run", "--root", vitestRoot], vitestRoot);
    expect(output).toContain("2 passed");
  }, 120_000);

  it("replaces dx-styles with test-support under Bun's mock.module", async () => {
    const bunRoot = await setUpFixture(
      "bun-app",
      { "dx-styles": dxStylesTarball },
      { withCard: true },
    );
    run(process.execPath, ["test", "./test-support.test.js"], bunRoot);
  }, 120_000);

  it("calls every value export of the root under Node and Bun without the plugin", async () => {
    const plainRoot = await setUpFixture("plain", { "dx-styles": dxStylesTarball });
    const script = join(plainRoot, "call-every-export.mjs");

    for (const runtime of ["node", process.execPath]) {
      const results = JSON.parse(run(runtime, [script], plainRoot)) as Record<string, unknown>;
      expect(results.assignVars, runtime).toEqual({ "--plain-color-fg": "black" });
      expect(results.varName, runtime).toMatch(/^--/u);
    }
  }, 120_000);
});
