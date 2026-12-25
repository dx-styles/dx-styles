import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import {
  buildKit,
  type DxStylesCopy,
  explicitSlug,
  type KitConfig,
  type KitTool,
  prepareKit,
  withoutDeclarations,
} from "./kit-builds.ts";
import { projectRoot } from "./wyw-transform.ts";

/**
 * The 1.x `layer` option keeps 1.7's output byte for byte: a kit with every
 * 1.7.1 call kind and a free nested `@layer` in a style, built by the WyW CLI
 * and a Vite library build against this checkout and against the published
 * 1.7.1, with the explicit slug that reproduces WyW's unsalted names.
 */

const workRoot = join(projectRoot, ".tmp/layer-dx-byte-identity");
const kitSource = join(projectRoot, "test/fixtures/salt-kits/acme");

const CONFIGS: Readonly<Record<string, KitConfig>> = {
  "layer dx, displayName on": { classNameSlug: explicitSlug(true), displayName: true, dxStyles: { layer: "dx" } },
  "layer dx, displayName off, minified": {
    classNameSlug: explicitSlug(false),
    displayName: false,
    dxStyles: { layer: "dx", minifyClassNames: true },
  },
};

beforeAll(async () => {
  await rm(workRoot, { force: true, recursive: true });
  await mkdir(workRoot, { recursive: true });
});

afterAll(async () => {
  await rm(workRoot, { force: true, recursive: true });
});

async function buildBoth(
  name: string,
  tool: KitTool,
  config: KitConfig,
  source = kitSource,
): Promise<Record<DxStylesCopy, Record<string, string>>> {
  const builds = {} as Record<DxStylesCopy, Record<string, string>>;

  for (const copy of ["1.7.1", "branch"] as const) {
    // One folder for both copies, so that the paths in the metadata agree.
    const dir = join(workRoot, name, tool, "kit");
    await prepareKit(source, dir, copy, workRoot);
    const files = await buildKit(dir, tool, config, join(workRoot, name, tool, `out-${copy}`));
    builds[copy] =
      copy === "branch"
        ? Object.fromEntries(
            Object.entries(files).map(([file, text]) => [file, withoutDeclarations(file, text)]),
          )
        : files;
  }

  return builds;
}

describe("the 1.x layer option", () => {
  for (const tool of ["cli", "vite"] as const) {
    for (const [name, config] of Object.entries(CONFIGS)) {
      it(`writes every output file as 1.7.1 does, ${tool}, ${name}`, async () => {
        const builds = await buildBoth(name.replaceAll(/\W+/gu, "-"), tool, config);

        expect(Object.keys(builds.branch).length).toBeGreaterThan(0);
        expect(Object.keys(builds.branch)).toEqual(Object.keys(builds["1.7.1"]));
        for (const file of Object.keys(builds["1.7.1"])) {
          expect(`${file}\n${builds.branch[file]}`).toBe(`${file}\n${builds["1.7.1"][file]}`);
        }
      }, 120_000);
    }
  }
});

describe("the 1.x behaviour of at-rule and :global() keys", () => {
  const probe = (style: string) => `export const probe = css(${style});`;
  // The :global() forms that cascade refuses or allows, $rtl left out: its override moves in 2.0.
  const globalForms = [
    `{ ":global(.acme-chip)": { color: "red", "&:hover": { color: "blue" } } }`,
    `{ ":global(.acme-a) :global(.acme-b)": { color: "red" } }`,
    `{ ":global(.acme-x)::before": { color: "red" } }`,
    `{ ":global(.acme-dark) &": { color: "red" } }`,
    `{ ".acme-page :global(.acme-chip)": { color: "red" } }`,
    `{ "&:hover, :global(.acme-x)::after": { color: "red" } }`,
    `{ "&:hover": { ":global(.acme-chip)": { color: "red" } } }`,
    `{ "&:hover": { ":global()": { ".acme-chip": { color: "red" } } } }`,
    `{ ":global()": { ":global(.acme-y)": { color: "red" }, ".acme-z": { color: "blue" } } }`,
    `{ "&:global(.acme-on)": { color: "red" } }`,
    `{ "& :global(.acme-a), :global(.acme-b)": { color: "red" } }`,
    `{ "& :global(.acme-a, .acme-b)": { color: "red" } }`,
    `{ ":global()": { "& .acme-a": { color: "red" } } }`,
    `{ ":global()": { ".acme-a": { ".acme-b &": { color: "red" } } } }`,
    `{ ":global()": { ".acme-a": { "& + &": { color: "red" } } } }`,
    `{ ":global( )": { ".acme-a": { color: "red" } } }`,
    `{ ":global(), .acme-b": { color: "red" } }`,
    `{ "& :global()": { ".acme-a": { color: "red" } } }`,
    `{ ":global()": { color: "red" } }`,
    `{ ":global(.acme-chip)": { color: "red", "@media (min-width: 1px)": { color: "blue" } } }`,
    `{ ":global(.acme-a), :global(.acme-b)": { color: "red" } }`,
    `{ "& :global(.acme-chip)": { color: "red" } }`,
    `{ ":global()": { ".acme-chip": { color: "red", "&:hover": { color: "blue" } } } }`,
    `{ "@media (min-width: 1px)": { ":global()": { ".acme-chip": { color: "red" } } } }`,
    `{ "@keyframes :global(acme-wave)": { from: { opacity: 0 } }, animation: ":global(acme-wave) 1s" }`,
  ];
  const rows: Readonly<Record<string, string>> = {
    "a @keyframes key inside a selector key": probe(`{ "&.acme-on": { animation: "acme-grow 1s", "@keyframes acme-grow": { from: { opacity: 0 } } } }`),
    "a @keyframes key inside @media and inside @layer inner": probe(`{ "@media (min-width: 1px)": { "@keyframes acme-blink": { from: { opacity: 0 } } }, "@layer inner": { "@keyframes acme-blink": { from: { opacity: 0 } } } }`),
    "@font-feature-values": probe(`{ "@font-feature-values AcmeProbe": { "@styleset": { nice: 1 } } }`),
    "the :global() keys": globalForms.map((style, index) => `export const probe${index} = css(${style});`).join("\n"),
  };

  // The metadata holds the class that css() makes without the build plugin. Its hash sorts the keys
  // of a style by code point since 2.0, not by locale, so the style with the keys ":global(.acme-y)"
  // and ".acme-z" gets another one. No other file holds that class. The metadata also holds the text
  // before stylis, where the declarations of a style stand before its nested keys since 2.0.
  const readPublished = (file: string, text: string) =>
    file.endsWith(".wyw-in-js.json")
      ? text
          .replaceAll('"dxs_cg98ym"', '"dxs_bu1v08"')
          .replaceAll(
            '"@keyframes :global(acme-wave){from{opacity:0;}}animation::global(acme-wave) 1s;"',
            '"animation::global(acme-wave) 1s;@keyframes :global(acme-wave){from{opacity:0;}}"',
          )
      : text;

  for (const [row, body] of Object.entries(rows)) {
    const slug = row.replaceAll(/\W+/gu, "-");
    for (const [option, dxStyles] of [
      ["the layer dx option", { layer: "dx" }],
      ["no layer option", {}],
    ] as const) {
      it(`builds ${row} with ${option} as 1.7.1 does`, async () => {
        const source = join(workRoot, "rows-source", slug);
        await rm(source, { force: true, recursive: true });
        await mkdir(join(source, "src"), { recursive: true });
        await writeFile(join(source, "package.json"), `${JSON.stringify({ name: "acme", type: "module" })}\n`);
        await writeFile(
          join(source, "src/index.ts"),
          `import { css } from "dx-styles";\n${body}\n`,
        );
        const builds = await buildBoth(
          `row-${slug}-${Object.keys(dxStyles).length}`,
          "cli",
          { classNameSlug: explicitSlug(true), displayName: true, dxStyles },
          source,
        );

        expect(Object.keys(builds["1.7.1"]).length).toBeGreaterThan(0);
        expect(Object.keys(builds.branch)).toEqual(Object.keys(builds["1.7.1"]));
        for (const file of Object.keys(builds["1.7.1"])) {
          expect(builds.branch[file]).toBe(readPublished(file, builds["1.7.1"][file]));
        }
      }, 60_000);
    }
  }
});
