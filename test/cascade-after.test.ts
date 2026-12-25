import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { cp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { resolveCascadeAfter } from "../processors/cascade-after.ts";
import { cascadeStatement } from "../processors/cascade.ts";
import { installTarball } from "./packed-package.ts";
import {
  caseFolder,
  installLayout,
  type KitDefinition,
  type Layout,
  layoutWywVersions,
  packDxStyles,
  packKit,
  runWywCli,
  scoped,
  serveKits,
} from "./kit-layouts.ts";
import { errorOf, projectRoot, transformStyles } from "./wyw-transform.ts";

/**
 * `cascade.after` from a kit whose node_modules holds packed kits with
 * ESM-only `exports`, under npm and pnpm layouts. Every case runs in a fresh
 * folder of its own, whose node_modules links to the installed layout: once
 * through WyW's transform in this process and once as a build of the
 * checkout's WyW CLI, which give the same result.
 */

const workRoot = join(projectRoot, ".tmp/cascade-after");
const tarballs = join(workRoot, "tarballs");
const statementOf = (chain: readonly string[], layer: string) =>
  `${chain.length > 0 ? `@layer ${chain.join(", ")}; ` : ""}@layer ${layer} { @layer tokens, themes, components; }`;

const KITS: readonly KitDefinition[] = [
  { field: { layers: ["acme"] }, short: "acme" },
  { field: { layers: ["acme-core", "acme"] }, peers: [["acme-core", "^1.0.0"]], short: "acme", version: "1.1.0" },
  { field: { layers: ["acme-core"] }, short: "acme-core" },
  { field: { layers: ["acme", "northwind"] }, peers: [["acme", "^1.0.0"]], short: "northwind" },
  { field: { layers: ["acme", "globex"] }, peers: [["acme", "^1.0.0"]], short: "globex" },
  // Two kits on the same two independent bases, listed in different orders.
  { field: { layers: ["acme", "northwind", "globex", "x"] }, peers: [["northwind", "^1.0.0"], ["globex", "^1.0.0"]], short: "x" },
  { field: { layers: ["acme", "globex", "northwind", "y"] }, peers: [["northwind", "^1.0.0"], ["globex", "^1.0.0"]], short: "y" },
  { field: { layers: ["vendor.acme"] }, short: "vendor-acme" },
  { short: "legacy" },
  { field: "northwind", short: "bad-notobject" },
  { field: ["acme"], short: "bad-array" },
  { field: null, short: "bad-null" },
  { field: { layers: "acme" }, short: "bad-layers" },
  { field: { layers: [] }, short: "bad-empty" },
  { field: { layers: ["acme", "revert"] }, short: "bad-keyword" },
  { field: { layers: [1] }, short: "bad-number" },
  { field: { layers: ["north wind"] }, short: "bad-space" },
  { field: { layers: ["acme", "acme"] }, short: "bad-twice" },
  { field: { manifest: "./dx-styles.json" }, short: "nolayers" },
  { field: { layers: ["acme", "unknownkey"], manifest: "./dx-styles.json" }, peers: [["acme", "^1.0.0"]], short: "unknownkey" },
  { field: { layers: ["cb", "ca"] }, short: "cyc-a" },
  { field: { layers: ["ca", "cb"] }, short: "cyc-b" },
  { field: { layers: ["contoso", "owna"] }, short: "own-a" },
  { field: { layers: ["vendor", "ownb"] }, short: "own-b" },
];

const INSTALLED = [
  "northwind",
  "x",
  "y",
  "vendor-acme",
  "legacy",
  "bad-notobject",
  "bad-array",
  "bad-null",
  "bad-layers",
  "bad-empty",
  "bad-keyword",
  "bad-number",
  "bad-space",
  "bad-twice",
  "nolayers",
  "unknownkey",
  "cyc-a",
  "cyc-b",
  "own-a",
  "own-b",
];

const WHO = scoped("contoso");
const unpublished = (entry: string, here: string, hints = "") =>
  `dx-styles: cascade.after of ${WHO} names "${entry}", which no dependency publishes${here === "" ? "" : ` (${here})`}.${hints} cascade.after lists the layers of the dx-styles kits that ${WHO} is built on, as the "dx-styles".layers field in the package.json of each kit in its dependencies or peerDependencies gives them. The application orders its own layers in its statement, and checkCascade() reports a wrong order.`;
const NORTHWIND_HERE = `${scoped("northwind")} publishes acme, northwind`;
const legacyHint = (name: string) =>
  ` If ${scoped(name)} is built with cascade, its package.json needs "dx-styles": { "layers": ["${name}"] }, with the layers of its own bases before "${name}". If it is built with dx-styles 1.x or another tool, leave "${name}" out of cascade.after: the application's statement orders its layer, and CSS without a layer wins over this build.`;

interface Case {
  readonly cascade: { readonly after?: readonly string[]; readonly layer: string };
  readonly changes?: Readonly<Record<string, unknown>>;
  readonly expected: { readonly error: string } | { readonly statement: string };
  /** Only the folder of the compiled file: a package.json there without a name. */
  readonly noPackage?: boolean;
  readonly peers: readonly string[];
  readonly title: string;
}

const CASES: readonly Case[] = [
  { cascade: { after: ["northwind"], layer: "contoso" }, expected: { statement: statementOf(["acme", "northwind"], "contoso") }, peers: ["northwind"], title: "the direct base only" },
  { cascade: { after: ["acme", "northwind"], layer: "contoso" }, expected: { statement: statementOf(["acme", "northwind"], "contoso") }, peers: ["northwind"], title: "the whole chain, base first" },
  { cascade: { after: ["northwind", "acme"], layer: "contoso" }, expected: { statement: statementOf(["acme", "northwind"], "contoso") }, peers: ["northwind"], title: "the whole chain, downstream first" },
  { cascade: { after: ["acme"], layer: "contoso" }, expected: { statement: statementOf(["acme"], "contoso") }, peers: ["northwind"], title: "a deeper base alone, northwind left out" },
  { cascade: { after: ["x", "y"], layer: "contoso" }, expected: { statement: statementOf(["acme", "northwind", "globex", "x", "y"], "contoso") }, peers: ["x", "y"], title: "a kit built on two kits that list the same independent bases in different orders" },
  { cascade: { after: ["unknownkey"], layer: "contoso" }, expected: { statement: statementOf(["acme", "unknownkey"], "contoso") }, peers: ["unknownkey"], title: "a dependency whose field carries a key the reader does not know" },
  { cascade: { after: ["northwind"], layer: "contoso" }, changes: { "dx-styles": { layers: ["acme", "northwind", "contoso"] } }, expected: { statement: statementOf(["acme", "northwind"], "contoso") }, peers: ["northwind"], title: "this package's own field agrees with the build" },
  { cascade: { after: ["northwind"], layer: "contoso.utilities" }, changes: { "dx-styles": { layers: ["acme", "northwind", "contoso"] } }, expected: { statement: statementOf(["acme", "northwind"], "contoso.utilities") }, peers: ["northwind"], title: "a second build inside the field's last entry, with the main build's after" },
  { cascade: { layer: "contoso.utilities" }, changes: { "dx-styles": { layers: ["contoso"] } }, expected: { statement: statementOf([], "contoso.utilities") }, peers: [], title: "a second build with no after in a package that publishes its own layer only" },
  { cascade: { after: [], layer: "contoso" }, expected: { statement: statementOf([], "contoso") }, peers: ["northwind"], title: "after: [] writes nothing more" },
  { cascade: { after: ["vendor.acme"], layer: "vendor.contoso" }, expected: { statement: statementOf(["vendor.acme"], "vendor.contoso") }, peers: ["vendor-acme"], title: "a published dotted name from a build inside the same outer layer" },
  { cascade: { after: ["utilities"], layer: "contoso" }, expected: { error: unpublished("utilities", NORTHWIND_HERE) }, peers: ["northwind"], title: "an application layer of Tailwind CSS" },
  { cascade: { after: ["reset"], layer: "contoso" }, expected: { error: unpublished("reset", NORTHWIND_HERE) }, peers: ["northwind"], title: "an application reset layer" },
  { cascade: { after: ["northwnd"], layer: "contoso" }, expected: { error: unpublished("northwnd", NORTHWIND_HERE) }, peers: ["northwind"], title: "a misspelled base" },
  { cascade: { after: ["contoso"], layer: "contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} names "contoso", this build's own layer. List only the layers of kits this one is built on.` }, peers: ["northwind"], title: "this build's own layer" },
  { cascade: { after: ["vendor"], layer: "vendor.contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} names "vendor", which holds this build's own layer "vendor.contoso". List only the layers of kits this one is built on.` }, peers: ["northwind"], title: "a dotted prefix of this build's own layer" },
  { cascade: { after: ["contoso.tokens"], layer: "contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} names "contoso.tokens", which is inside this build's own layer "contoso". List only the layers of kits this one is built on.` }, peers: ["northwind"], title: "a name inside this build's own layer" },
  { cascade: { after: ["acme.components"], layer: "contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} names "acme.components", a sublayer of "acme", which a dependency publishes. List the published layer ("acme"): a sublayer name declares that sublayer before the base kit's own statement does and changes the base's role order.` }, peers: ["northwind"], title: "a role sublayer of a published name" },
  { cascade: { after: ["revert-layer"], layer: "contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} names "revert-layer", which is not a CSS layer name.` }, peers: ["northwind"], title: "a CSS-wide keyword" },
  { cascade: { after: ["north wind"], layer: "contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} names "north wind", which is not a CSS layer name.` }, peers: ["northwind"], title: "a name with a space" },
  { cascade: { after: ["acme."], layer: "contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} names "acme.", which is not a CSS layer name.` }, peers: ["northwind"], title: "a name with an empty segment" },
  { cascade: { after: ["northwind", "northwind"], layer: "contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} names "northwind" twice.` }, peers: ["northwind"], title: "a name listed twice" },
  { cascade: { after: ["northwind", "legacy"], layer: "contoso" }, expected: { error: unpublished("legacy", NORTHWIND_HERE, legacyHint("legacy")) }, peers: ["northwind", "legacy"], title: "a dependency with no field" },
  { cascade: { after: ["northwind"], layer: "contoso" }, expected: { error: unpublished("northwind", "", ` ${scoped("northwind")} publishes "northwind" but is only a devDependency of ${WHO}: list it in peerDependencies.`) }, peers: [], title: "a base that is only a devDependency" },
  ...(
    [
      ["bad-notobject", `dx-styles: package.json "dx-styles" of ${scoped("bad-notobject")} is not an object.`, "a field that is a string"],
      ["bad-array", `dx-styles: package.json "dx-styles" of ${scoped("bad-array")} is not an object.`, "a field that is an array"],
      ["bad-null", `dx-styles: package.json "dx-styles" of ${scoped("bad-null")} is not an object.`, "a field that is null"],
      ["bad-layers", `dx-styles: package.json "dx-styles".layers of ${scoped("bad-layers")} is not a non-empty list of CSS layer names.`, "layers that is a string"],
      ["bad-empty", `dx-styles: package.json "dx-styles".layers of ${scoped("bad-empty")} is not a non-empty list of CSS layer names.`, "empty layers"],
      ["bad-keyword", `dx-styles: package.json "dx-styles".layers of ${scoped("bad-keyword")} is not a non-empty list of CSS layer names.`, "layers with a CSS-wide keyword"],
      ["bad-number", `dx-styles: package.json "dx-styles".layers of ${scoped("bad-number")} is not a non-empty list of CSS layer names.`, "layers with a number"],
      ["bad-space", `dx-styles: package.json "dx-styles".layers of ${scoped("bad-space")} is not a non-empty list of CSS layer names.`, "layers with a space in a name"],
      ["bad-twice", `dx-styles: package.json "dx-styles".layers of ${scoped("bad-twice")} lists "acme" twice.`, "layers that list a name twice"],
    ] as const
  ).map(([short, error, title]): Case => ({ cascade: { after: ["northwind"], layer: "contoso" }, expected: { error }, peers: ["northwind", short], title: `the reading rule: ${title}` })),
  { cascade: { after: ["nolayers"], layer: "contoso" }, expected: { error: unpublished("nolayers", NORTHWIND_HERE, legacyHint("nolayers")) }, peers: ["northwind", "nolayers"], title: "the reading rule: a field without layers, named in after" },
  { cascade: { after: ["ca", "cb"], layer: "contoso" }, expected: { error: `dx-styles: the published layers that cascade.after of ${WHO} reads form a cycle: ca < cb < ca (${scoped("cyc-b")} publishes ca, cb; ${scoped("cyc-a")} publishes cb, ca). Each list gives only that the names before the publishing kit's own layer rank below it, and these lists cannot all hold.` }, peers: ["cyc-a", "cyc-b"], title: "a cycle among the published relations" },
  { cascade: { after: ["owna"], layer: "contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} reads a published chain that holds this build's own layer "contoso": ${scoped("own-a")} publishes contoso, owna. A kit cannot be built on a kit whose chain holds its own layer; each kit of a chain has a layer of its own.` }, peers: ["own-a"], title: "a published chain that holds this build's own layer" },
  { cascade: { after: ["ownb"], layer: "vendor.contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} reads a published chain that holds this build's own layer "vendor.contoso" (as "vendor"): ${scoped("own-b")} publishes vendor, ownb. A kit cannot be built on a kit whose chain holds its own layer; each kit of a chain has a layer of its own.` }, peers: ["own-b"], title: "a published chain that holds a dotted prefix of this build's own layer" },
  { cascade: { after: ["northwind"], layer: "contoso" }, changes: { "dx-styles": { layers: ["northwind", "contoso"] } }, expected: { error: `dx-styles: package.json "dx-styles".layers of ${WHO} is ["northwind","contoso"], but this build declares ["acme","northwind","contoso"]. Write "dx-styles": { "layers": ["acme","northwind","contoso"] } so that kits built on ${WHO} read the right order.` }, peers: ["northwind"], title: "this package's own field differs" },
  { cascade: { layer: "contoso" }, changes: { "dx-styles": { layers: ["northwind", "contoso"] } }, expected: { error: `dx-styles: package.json "dx-styles".layers of ${WHO} is ["northwind","contoso"], but this build declares ["contoso"]. Write after: ["northwind"] in cascade. If ${WHO} is not built on northwind, write "dx-styles": { "layers": ["contoso"] } instead.` }, peers: ["northwind"], title: "this package's own field is right, and after is forgotten" },
  { cascade: { after: ["vendor.acme"], layer: "contoso" }, changes: { "dx-styles": { layers: ["acme", "northwind", "vendor.acme", "contoso"] } }, expected: { error: `dx-styles: package.json "dx-styles".layers of ${WHO} is ["acme","northwind","vendor.acme","contoso"], but this build declares ["vendor.acme","contoso"]. Write after: ["acme","northwind","vendor.acme"] in cascade. If ${WHO} is not built on acme or northwind, write "dx-styles": { "layers": ["vendor.acme","contoso"] } instead.` }, peers: ["northwind", "vendor-acme"], title: "this package's own field is right, and after lacks a base" },
  { cascade: { after: ["acme", "northwind", "vendor.acme"], layer: "contoso" }, changes: { "dx-styles": { layers: ["acme", "northwind", "vendor.acme", "contoso"] } }, expected: { statement: statementOf(["acme", "northwind", "vendor.acme"], "contoso") }, peers: ["northwind", "vendor-acme"], title: "the after that the message gives" },
  { cascade: { layer: "contoso.utilities" }, changes: { "dx-styles": { layers: ["acme", "northwind", "contoso"] } }, expected: { error: `dx-styles: package.json "dx-styles".layers of ${WHO} is ["acme","northwind","contoso"], but this build, whose layer "contoso.utilities" lies inside "contoso", declares ["contoso"]. List in its cascade.after the kits that the build of "contoso" lists, so that it declares ["acme","northwind","contoso"].` }, peers: ["northwind"], title: "a second build inside the field's last entry without the main build's after" },
  { cascade: { after: ["northwind"], layer: "contoso" }, changes: { "dx-styles": "contoso" }, expected: { error: `dx-styles: package.json "dx-styles" of ${WHO} is not an object.` }, peers: ["northwind"], title: "the reading rule on this package's own field" },
  { cascade: { after: ["vendor"], layer: "vendor.contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} names "vendor", which holds this build's own layer "vendor.contoso". List only the layers of kits this one is built on.` }, peers: ["vendor-acme"], title: "the outer layer of a published dotted name" },
  { cascade: { after: ["vendor"], layer: "contoso" }, expected: { error: unpublished("vendor", `${scoped("vendor-acme")} publishes vendor.acme`, ` ${scoped("own-b")} publishes "vendor" but is only a devDependency of ${WHO}: list it in peerDependencies.`) }, peers: ["vendor-acme"], title: "the outer layer of a published dotted name, from a build outside it" },
  { cascade: { after: ["vendor.acme.components"], layer: "vendor.contoso" }, expected: { error: `dx-styles: cascade.after of ${WHO} names "vendor.acme.components", a sublayer of "vendor.acme", which a dependency publishes. List the published layer ("vendor.acme"): a sublayer name declares that sublayer before the base kit's own statement does and changes the base's role order.` }, peers: ["vendor-acme"], title: "a role sublayer of a published dotted name" },
  { cascade: { after: ["northwind"], layer: "contoso" }, expected: { error: "" }, noPackage: true, peers: ["northwind"], title: "a compiled file whose nearest package.json declares dependencies and no name" },
];

const tarballOf = new Map<string, string>();
let dxStylesTarball = "";
let registry: Awaited<ReturnType<typeof serveKits>> | undefined;
const layoutDirs = new Map<Layout, string>();
const reportedVersions: string[] = [];

const STYLE = `import { css } from "dx-styles";\nexport const box = css({ color: "rgb(1, 2, 3)" });\n`;

function tarball(short: string, version = "1.0.0"): string {
  const file = tarballOf.get(`${short}@${version}`);
  if (file === undefined) {
    throw new Error(`No packed kit ${short}@${version}.`);
  }

  return file;
}

async function installMain(layout: "npm" | "pnpm"): Promise<string> {
  const dir = join(workRoot, layout, "kit");
  await installLayout({
    devDependencies: Object.fromEntries(INSTALLED.map((short) => [short, { range: "^1.0.0", tarball: tarball(short) }])),
    dir,
    dxStylesTarball,
    layout,
    npmOverrides: { acme: tarball("acme"), globex: tarball("globex"), northwind: tarball("northwind"), "vendor-acme": tarball("vendor-acme") },
    registry: registry?.url("main"),
    workRoot,
  });
  reportedVersions.push(`${layout}: ${JSON.stringify(layoutWywVersions(dir))}`);

  return dir;
}

beforeAll(async () => {
  await rm(workRoot, { force: true, recursive: true });
  await mkdir(workRoot, { recursive: true });

  for (const kit of KITS) {
    tarballOf.set(`${kit.short}@${kit.version ?? "1.0.0"}`, await packKit(workRoot, kit, tarballs));
  }

  dxStylesTarball = await packDxStyles(join(workRoot, "dx-styles"));
  registry = await serveKits(tarballs, {
    main: (name, version) => !(name === scoped("acme") && version !== "1.0.0"),
    stale: () => true,
  });

  layoutDirs.set("npm", await installMain("npm"));
  layoutDirs.set("pnpm", await installMain("pnpm"));
}, 600_000);

afterAll(async () => {
  console.log(`WyW versions that each layout's dx-styles resolves:\n${reportedVersions.join("\n")}`);
  await registry?.close();
  await rm(workRoot, { force: true, recursive: true });
});

/** A case's folder, named after its title. */
const folderOf = (testCase: Case) => testCase.title.replace(/[^a-z0-9]+/giu, "-").replace(/^-|-$/gu, "").toLowerCase();

async function writeCase(layout: "npm" | "pnpm", testCase: Case): Promise<{ dir: string; file: string; root: string }> {
  const dir = join(workRoot, layout, "cases", folderOf(testCase));
  const sourceRoot = testCase.noPackage === true ? "nopkg" : "src";
  const manifest = {
    name: WHO,
    version: "1.0.0",
    type: "module",
    dependencies: { "dx-styles": "^2.0.0-next.0" },
    devDependencies: Object.fromEntries(INSTALLED.map((short) => [scoped(short), "^1.0.0"])),
    ...(testCase.peers.length > 0
      ? { peerDependencies: Object.fromEntries(testCase.peers.map((short) => [scoped(short), "^1.0.0"])) }
      : {}),
    ...testCase.changes,
  };
  await caseFolder(dir, layoutDirs.get(layout) ?? "", {
    "package.json": `${JSON.stringify(manifest, null, 2)}\n`,
    "wyw.config.cjs": `module.exports = { displayName: true, processors: { dxStyles: { cascade: ${JSON.stringify(testCase.cascade)} } } };\n`,
    [`${sourceRoot}/index.ts`]: STYLE,
    ...(testCase.noPackage === true
      ? {
          "nopkg/package.json": `${JSON.stringify({ dependencies: { [scoped("northwind")]: "^1.0.0" }, private: true }, null, 2)}\n`,
        }
      : {}),
  });

  return { dir, file: join(dir, sourceRoot, "index.ts"), root: sourceRoot };
}

function expectedOf(testCase: Case, dir: string): { error?: string; statement?: string } {
  if (testCase.noPackage === true) {
    return {
      error: `dx-styles: cascade.after needs the package that ${join(dir, "nopkg/index.ts")} belongs to, but its nearest package.json, ${join(dir, "nopkg/package.json")}, declares dependencies but no "name". cascade.after is resolved from the "dependencies" and "peerDependencies" of the nearest package.json with a "name" above the compiled file.`,
    };
  }

  return testCase.expected;
}

const firstLine = (css: string) => css.split("\n", 1)[0];

for (const layout of ["npm", "pnpm"] as const) {
  describe(`cascade.after under the ${layout} layout`, () => {
    for (const testCase of CASES) {
      it(testCase.title, async () => {
        const { dir, file, root } = await writeCase(layout, testCase);
        const expected = expectedOf(testCase, dir);
        const build = () =>
          transformStyles(STYLE, file, { dxStyles: { cascade: testCase.cascade }, root: dir, salted: true });

        if (expected.statement !== undefined) {
          expect(firstLine((await build()).cssText)).toBe(expected.statement);
          const cli = runWywCli(dir, root);
          expect(cli.error).toBeUndefined();
          expect(firstLine(cli.css ?? "")).toBe(expected.statement);
        } else {
          expect(await errorOf(build)).toBe(expected.error ?? "");
          expect(runWywCli(dir, root)).toEqual({ error: expected.error });
        }
      }, 60_000);
    }
  });
}

describe("one resolution per package", () => {
  it("keeps the statement of a package for its second module after its base's field changes", async () => {
    const dir = join(workRoot, "one-resolution");
    await rm(dir, { force: true, recursive: true });
    const modules = join(dir, "node_modules");
    await mkdir(join(modules, "@kits"), { recursive: true });
    // An own copy of the bases, not a link: the case rewrites one of them.
    await installTarball(tarball("acme"), modules, scoped("acme"));
    const northwind = await installTarball(tarball("northwind"), modules, scoped("northwind"));
    await symlink(join(layoutDirs.get("npm") ?? "", "node_modules/dx-styles"), join(modules, "dx-styles"), "junction");
    await writeFile(
      join(dir, "package.json"),
      `${JSON.stringify({ name: WHO, peerDependencies: { [scoped("northwind")]: "^1.0.0" }, type: "module" }, null, 2)}\n`,
    );
    const cascade = { after: ["northwind"], layer: "contoso" };
    const first = await transformStyles(STYLE, join(dir, "src/first.ts"), { dxStyles: { cascade }, root: dir });

    const manifest = JSON.parse(await readFile(join(northwind, "package.json"), "utf8")) as Record<string, unknown>;
    await writeFile(
      join(northwind, "package.json"),
      JSON.stringify({ ...manifest, "dx-styles": { layers: ["globex", "acme", "northwind"] } }),
    );
    const second = await transformStyles(STYLE, join(dir, "src/second.ts"), { dxStyles: { cascade }, root: dir });

    expect(firstLine(first.cssText)).toBe(statementOf(["acme", "northwind"], "contoso"));
    expect(firstLine(second.cssText)).toBe(statementOf(["acme", "northwind"], "contoso"));
  }, 60_000);
});

describe("the package.json files that cascade.after reads", () => {
  /** A package of its own that peers on northwind, with an own copy of the kits it names. */
  async function packageWith(
    name: string,
    kits: readonly string[],
    optionalPeers: readonly string[] = [],
  ): Promise<string> {
    const dir = join(workRoot, name);
    await rm(dir, { force: true, recursive: true });
    const modules = join(dir, "node_modules");
    await mkdir(join(modules, "@kits"), { recursive: true });
    for (const short of kits) {
      await installTarball(tarball(short), modules, scoped(short));
    }
    await symlink(join(layoutDirs.get("npm") ?? "", "node_modules/dx-styles"), join(modules, "dx-styles"), "junction");
    const manifest = {
      name: WHO,
      peerDependencies: Object.fromEntries(
        [scoped("northwind"), ...optionalPeers].map((peer) => [peer, "^1.0.0"]),
      ),
      ...(optionalPeers.length === 0
        ? {}
        : { peerDependenciesMeta: Object.fromEntries(optionalPeers.map((peer) => [peer, { optional: true }])) }),
      type: "module",
    };
    await writeFile(join(dir, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);

    return dir;
  }

  it("reads a dependency's package.json that starts with a byte order mark", async () => {
    const dir = await packageWith("bom-dependency", ["acme", "northwind"]);
    const northwind = join(dir, "node_modules", scoped("northwind"), "package.json");
    await writeFile(northwind, `\uFEFF${await readFile(northwind, "utf8")}`);
    const cascade = { after: ["northwind"], layer: "contoso" };
    const { cssText } = await transformStyles(STYLE, join(dir, "src/index.ts"), { dxStyles: { cascade }, root: dir });

    expect(firstLine(cssText)).toBe(statementOf(["acme", "northwind"], "contoso"));
  }, 60_000);

  it("says to install a listed base whose package.json is not in node_modules", async () => {
    const dir = await packageWith("missing-base", []);
    const cascade = { after: ["northwind"], layer: "contoso" };

    expect(
      await errorOf(() => transformStyles(STYLE, join(dir, "src/index.ts"), { dxStyles: { cascade }, root: dir })),
    ).toBe(
      unpublished(
        "northwind",
        "",
        ` ${scoped("northwind")} is in the dependencies or peerDependencies of ${WHO}, but its package.json was not found in node_modules: install it.`,
      ),
    );
  }, 60_000);

  it("does not say to install an absent optional peer, unless it is the kit the entry names", async () => {
    const dir = await packageWith("absent-optional-peer", ["acme", "northwind"], ["@acme-ui/vue-bridge"]);
    const install = "@acme-ui/vue-bridge is in the dependencies or peerDependencies";
    const misspelled = await errorOf(() =>
      transformStyles(STYLE, join(dir, "src/index.ts"), {
        dxStyles: { cascade: { after: ["northwnd"], layer: "contoso" } },
        root: dir,
      }),
    );
    const named = await errorOf(() =>
      transformStyles(STYLE, join(dir, "src/index.ts"), {
        dxStyles: { cascade: { after: ["vue-bridge"], layer: "contoso" } },
        root: dir,
      }),
    );

    expect(misspelled).toContain('names "northwnd", which no dependency publishes');
    expect(misspelled).not.toContain(install);
    expect(named).toContain(`${install} of ${WHO}, but its package.json was not found in node_modules: install it.`);
  }, 60_000);
});

describe("a kit two levels below a base that changed its chain", () => {
  // acme 1.1.0 builds on acme-core; northwind 1.0.0 still publishes [acme, northwind].
  const stale = statementOf(["acme", "northwind"], "contoso");
  const current = statementOf(["acme-core", "acme", "northwind"], "contoso");
  const variants = {
    "lists only its direct base": { after: ["northwind"], devDependencies: ["northwind"], peers: ["northwind"] },
    "lists the whole chain": { after: ["acme", "northwind"], devDependencies: ["acme", "northwind"], peers: ["acme", "northwind"] },
  } as const;

  for (const layout of ["npm", "pnpm", "pnpm-strict"] as const) {
    for (const [name, variant] of Object.entries(variants)) {
      describe(`${name}, under ${layout}`, () => {
        const dir = join(workRoot, "two-levels", layout, name.replaceAll(" ", "-"));
        const file = join(dir, "src/index.ts");
        const resolve = (transitiveFrom: "base" | "none" | "package") =>
          cascadeStatement(
            { layer: "contoso", sublayers: ["tokens", "themes", "components"] },
            resolveCascadeAfter({ after: variant.after, filename: file, layer: "contoso", transitiveFrom }).chain,
          );

        beforeAll(async () => {
          await installLayout({
            devDependencies: Object.fromEntries(
              variant.devDependencies.map((short) => [
                short,
                short === "acme"
                  ? { range: "^1.1.0", tarball: tarball("acme", "1.1.0") }
                  : { range: "^1.0.0", tarball: tarball(short) },
              ]),
            ),
            dir,
            dxStylesTarball,
            layout,
            manifest: {
              name: WHO,
              peerDependencies: Object.fromEntries(
                variant.peers.map((short) => [scoped(short), short === "acme" ? "^1.1.0" : "^1.0.0"]),
              ),
            },
            npmOverrides: { acme: tarball("acme", "1.1.0"), "acme-core": tarball("acme-core") },
            registry: registry?.url("stale"),
            workRoot,
          });
          await mkdir(join(dir, "src"), { recursive: true });
          await writeFile(file, STYLE);
          await writeFile(
            join(dir, "wyw.config.cjs"),
            `module.exports = { displayName: true, processors: { dxStyles: { cascade: ${JSON.stringify({ after: variant.after, layer: "contoso" })} } } };\n`,
          );
          reportedVersions.push(`${layout} (${name}): ${JSON.stringify(layoutWywVersions(dir))}`);
        }, 300_000);

        it("picks the change up through the transitive read, in the resolution and in WyW builds", async () => {
          expect(resolve("base")).toBe(current);
          const built = await transformStyles(STYLE, file, {
            dxStyles: { cascade: { after: variant.after, layer: "contoso" } },
            root: dir,
          });
          expect(firstLine(built.cssText)).toBe(current);
          expect(firstLine(runWywCli(dir).css ?? "")).toBe(current);
        }, 60_000);

        if (name === "lists the whole chain") {
          it("picks the change up with the transitive read off", () => {
            expect(resolve("none")).toBe(current);
          });
        } else {
          it("keeps the stale chain with the transitive read off", () => {
            expect(resolve("none")).toBe(stale);
          });

          if (layout !== "npm") {
            it("misses the change when a base's own bases are looked up from this package's folder", () => {
              expect(resolve("package")).toBe(stale);
            });
          }
        }
      });
    }
  }
});

describe("the walk rule", () => {
  const repo = () => join(workRoot, "walk", "repo");
  const resolveFrom = (filename: string, layer = "kit") =>
    resolveCascadeAfter({ after: ["northwind"], filename, layer });
  const noPackage = (filename: string, clause: string) =>
    `dx-styles: cascade.after needs the package that ${filename} belongs to, but ${clause}. cascade.after is resolved from the "dependencies" and "peerDependencies" of the nearest package.json with a "name" above the compiled file.`;
  const kitStatement = statementOf(["acme", "northwind"], "kit");

  beforeAll(async () => {
    const root = repo();
    await rm(root, { force: true, recursive: true });
    const kitPackage = { name: scoped("kit"), peerDependencies: { [scoped("northwind")]: "^1.0.0" } };
    const files: Record<string, unknown> = {
      "package.json": { name: scoped("repo-root"), devDependencies: { [scoped("northwind")]: "^1.0.0" }, private: true },
      "kit/package.json": kitPackage,
      "kit/src/esm/package.json": { type: "module" },
      "kit/Button/package.json": { main: "../dist/Button.js", module: "../dist/Button.mjs", sideEffects: false },
      "kit/dist-named/package.json": { ...kitPackage },
      "kit/dist-tshy/esm/package.json": { type: "module" },
      "examples/demo/package.json": { dependencies: { [scoped("northwind")]: "^1.0.0" }, private: true },
      "packages/ui/package.json": { name: scoped("ui"), peerDependencies: { [scoped("northwind")]: "^1.0.0" } },
    };

    for (const [file, json] of Object.entries(files)) {
      await mkdir(join(root, file, ".."), { recursive: true });
      await writeFile(join(root, file), `${JSON.stringify(json, null, 2)}\n`);
    }

    await mkdir(join(root, "node_modules/.cache/dx"), { recursive: true });
    await cp(join(layoutDirs.get("npm") ?? "", "node_modules/@kits"), join(root, "node_modules/@kits"), {
      recursive: true,
      verbatimSymlinks: true,
    });
  }, 60_000);

  it("a module in a package belongs to the package", () => {
    expect(resolveFrom(join(repo(), "kit/src/a.ts")).packageName).toBe(scoped("kit"));
    expect(cascadeStatement({ layer: "kit", sublayers: ["tokens", "themes", "components"] }, resolveFrom(join(repo(), "kit/src/a.ts")).chain)).toBe(kitStatement);
  });

  it("an unnamed marker package.json is passed", () => {
    expect(resolveFrom(join(repo(), "kit/src/esm/b.ts")).packageName).toBe(scoped("kit"));
  });

  it("an unnamed sub-path stub is passed", () => {
    expect(resolveFrom(join(repo(), "kit/Button/c.ts")).packageName).toBe(scoped("kit"));
  });

  it("a named package.json inside dist/ counts, its dependencies found upward from there", () => {
    const result = resolveFrom(join(repo(), "kit/dist-named/a.js"));
    expect(result.packageName).toBe(scoped("kit"));
    expect(result.chain).toEqual(["acme", "northwind"]);
  });

  it("an unnamed marker inside dist/ is passed: the output belongs to the package above", () => {
    expect(resolveFrom(join(repo(), "kit/dist-tshy/esm/a.js")).packageName).toBe(scoped("kit"));
  });

  it("an unnamed package.json that declares dependencies stops the walk", () => {
    const file = join(repo(), "examples/demo/src/d.ts");
    expect(() => resolveFrom(file)).toThrow(
      noPackage(file, `its nearest package.json, ${join(repo(), "examples/demo/package.json")}, declares dependencies but no "name"`),
    );
  });

  it("a folder without a package.json belongs to the named repository root", () => {
    expect(() => resolveFrom(join(repo(), "tools/e.ts"))).toThrow(
      `dx-styles: cascade.after of ${scoped("repo-root")} names "northwind", which no dependency publishes. ${scoped("northwind")} publishes "northwind" but is only a devDependency of ${scoped("repo-root")}: list it in peerDependencies. cascade.after lists the layers of the dx-styles kits that ${scoped("repo-root")} is built on, as the "dx-styles".layers field in the package.json of each kit in its dependencies or peerDependencies gives them. The application orders its own layers in its statement, and checkCascade() reports a wrong order.`,
    );
  });

  it("the walk never leaves a node_modules folder", () => {
    const file = join(repo(), "node_modules/.cache/dx/f.ts");
    expect(() => resolveFrom(file)).toThrow(
      noPackage(file, `the walk up from it reached the folder ${join(repo(), "node_modules")} first`),
    );
  });

  it("a file with no package.json up to the root has no package", () => {
    const file = "/dx-styles-walk-case-without-package/g.ts";
    expect(() => resolveFrom(file)).toThrow(noPackage(file, `no package.json with a "name" is in its folder or above`));
  });

  it("a virtual id, with and without \\0, is no file path", () => {
    for (const id of ["\0virtual:theme.ts", "virtual:theme.ts"]) {
      expect(() => resolveFrom(id)).toThrow(noPackage(JSON.stringify(id), "it is not a file path"));
    }
  });

  it("a query is removed for the walk", () => {
    expect(resolveFrom(join(repo(), "kit/src/Comp.vue?vue&type=script&lang.ts")).packageName).toBe(scoped("kit"));
  });

  it("a workspace package has its own package.json", () => {
    const result = resolveFrom(join(repo(), "packages/ui/src/button.ts"));
    expect(result.packageName).toBe(scoped("ui"));
    expect(result.chain).toEqual(["acme", "northwind"]);
  });
});

describe("a workspace", () => {
  for (const layout of ["npm", "pnpm"] as const) {
    it(`adds a base's new chain through the transitive read and stops a stale own field, under ${layout}`, async () => {
      const dir = join(workRoot, "workspace", layout);
      await rm(dir, { force: true, recursive: true });
      const link = layout === "npm" ? "*" : "workspace:*";
      const packages: Record<string, Record<string, unknown>> = {
        "acme-core": { "dx-styles": { layers: ["acme-core"] } },
        acme: { "dx-styles": { layers: ["acme-core", "acme"] }, peer: "acme-core" },
        northwind: { "dx-styles": { layers: ["acme", "northwind"] }, peer: "acme" },
        contoso: { "dx-styles": { layers: ["acme", "northwind", "contoso"] }, peer: "northwind" },
        "contoso-plain": { peer: "northwind" },
      };

      for (const [short, { peer, ...rest }] of Object.entries(packages)) {
        const manifest = {
          name: scoped(short),
          version: "1.0.0",
          ...rest,
          ...(typeof peer === "string"
            ? { devDependencies: { [scoped(peer)]: link }, peerDependencies: { [scoped(peer)]: "*" } }
            : {}),
        };
        await mkdir(join(dir, "packages", short, "src"), { recursive: true });
        await writeFile(join(dir, "packages", short, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
      }

      await writeFile(
        join(dir, "package.json"),
        `${JSON.stringify({ name: "kit-workspace", private: true, ...(layout === "npm" ? { workspaces: ["packages/*"] } : {}) }, null, 2)}\n`,
      );

      if (layout === "npm") {
        const { run } = await import("./kit-layouts.ts");
        run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--cache", join(workRoot, "npm-cache")], dir);
      } else {
        const { run } = await import("./kit-layouts.ts");
        await writeFile(join(dir, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n");
        await writeFile(join(dir, ".npmrc"), `store-dir=${join(workRoot, "pnpm-store")}\nauto-install-peers=true\n`);
        run(join(projectRoot, "node_modules/.bin/pnpm"), ["install", "--ignore-scripts", "--reporter=append-only"], dir);
      }

      expect(() =>
        resolveCascadeAfter({ after: ["northwind"], filename: join(dir, "packages/contoso/src/index.ts"), layer: "contoso" }),
      ).toThrow(
        `dx-styles: package.json "dx-styles".layers of ${WHO} is ["acme","northwind","contoso"], but this build declares ["acme-core","acme","northwind","contoso"]. Write "dx-styles": { "layers": ["acme-core","acme","northwind","contoso"] } so that kits built on ${WHO} read the right order.`,
      );
      expect(
        resolveCascadeAfter({
          after: ["northwind"],
          filename: join(dir, "packages/contoso-plain/src/index.ts"),
          layer: "contoso",
        }).chain,
      ).toEqual(["acme-core", "acme", "northwind"]);
    }, 300_000);
  }
});

describe("an application's Vite build that compiles a workspace package's source", () => {
  it("checks the package's own field and its dependencies against the application's cascade", async () => {
    const { build } = await import("vite");
    const { default: wyw } = await import("@wyw-in-js/vite");
    const dir = join(workRoot, "app-workspace");
    await rm(dir, { force: true, recursive: true });
    const npmModules = join(layoutDirs.get("npm") ?? "", "node_modules");
    const packages = {
      "ui-own-field": { "dx-styles": { layers: ["acme", "northwind", "ui"] }, peerDependencies: { [scoped("northwind")]: "^1.0.0" } },
      "ui-without-northwind": {},
    };

    for (const [short, rest] of Object.entries(packages)) {
      await mkdir(join(dir, "packages", short, "src"), { recursive: true });
      await writeFile(join(dir, "packages", short, "package.json"), `${JSON.stringify({ name: scoped(short), ...rest }, null, 2)}\n`);
      await writeFile(join(dir, "packages", short, "src/button.ts"), STYLE);
      await symlink(npmModules, join(dir, "packages", short, "node_modules"), "junction");
    }

    const app = join(dir, "app");
    await mkdir(join(app, "src"), { recursive: true });
    await symlink(npmModules, join(app, "node_modules"), "junction");
    await writeFile(join(app, "package.json"), `${JSON.stringify({ name: "app", peerDependencies: { [scoped("northwind")]: "^1.0.0" }, private: true, type: "module" }, null, 2)}\n`);
    const buildApp = async (short: string) => {
      await writeFile(join(app, "src/main.ts"), `export { box } from "../../packages/${short}/src/button.ts";\n`);
      await build({
        build: { emptyOutDir: true, lib: { entry: join(app, "src/main.ts"), formats: ["es"] }, outDir: join(app, "dist"), write: false },
        configFile: false,
        logLevel: "silent",
        plugins: [wyw({ displayName: true, processors: { dxStyles: { cascade: { after: ["northwind"], layer: "app" } } } })],
        root: app,
      });
    };

    expect(await errorOf(() => buildApp("ui-own-field"))).toContain(
      `dx-styles: package.json "dx-styles".layers of ${scoped("ui-own-field")} is ["acme","northwind","ui"], but this build declares ["acme","northwind","app"]. Write "dx-styles": { "layers": ["acme","northwind","app"] } so that kits built on ${scoped("ui-own-field")} read the right order.`,
    );
    expect(await errorOf(() => buildApp("ui-without-northwind"))).toContain(
      `dx-styles: cascade.after of ${scoped("ui-without-northwind")} names "northwind", which no dependency publishes. cascade.after lists the layers of the dx-styles kits that ${scoped("ui-without-northwind")} is built on, as the "dx-styles".layers field in the package.json of each kit in its dependencies or peerDependencies gives them. The application orders its own layers in its statement, and checkCascade() reports a wrong order.`,
    );
  }, 120_000);
});
