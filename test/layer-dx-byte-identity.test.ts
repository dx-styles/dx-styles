import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { buildKit, type DxStylesCopy, explicitSlug, type KitConfig, type KitTool, prepareKit } from "./kit-builds.ts";
import { projectRoot } from "./wyw-transform.ts";

/**
 * The 1.x `layer` option keeps 1.7's output byte for byte: a kit with every
 * 1.7.1 call kind and a free nested `@layer` in a style, built by the WyW CLI
 * and a Vite library build against this branch and against the published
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
    builds[copy] = await buildKit(dir, tool, config, join(workRoot, name, tool, `out-${copy}`));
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

describe("the 1.x behaviour of at-rule keys", () => {
  const rows: Readonly<Record<string, string>> = {
    "A2, a @keyframes key inside a selector key": `{ "&.acme-on": { animation: "acme-grow 1s", "@keyframes acme-grow": { from: { opacity: 0 } } } }`,
    "A3, a @keyframes key inside @media and inside @layer inner": `{ "@media (min-width: 1px)": { "@keyframes acme-blink": { from: { opacity: 0 } } }, "@layer inner": { "@keyframes acme-blink": { from: { opacity: 0 } } } }`,
    "A9, @font-feature-values": `{ "@font-feature-values AcmeProbe": { "@styleset": { nice: 1 } } }`,
  };

  for (const [row, style] of Object.entries(rows)) {
    for (const [option, dxStyles] of [
      ["the layer dx option", { layer: "dx" }],
      ["no layer option", {}],
    ] as const) {
      it(`builds ${row} with ${option} as 1.7.1 does`, async () => {
        const source = join(workRoot, "rows-source", row.slice(0, 2));
        await rm(source, { force: true, recursive: true });
        await mkdir(join(source, "src"), { recursive: true });
        await writeFile(join(source, "package.json"), `${JSON.stringify({ name: "acme", type: "module" })}\n`);
        await writeFile(
          join(source, "src/index.ts"),
          `import { css } from "dx-styles";\nexport const probe = css(${style});\n`,
        );
        const builds = await buildBoth(
          `row-${row.slice(0, 2)}-${Object.keys(dxStyles).length}`,
          "cli",
          { classNameSlug: explicitSlug(true), displayName: true, dxStyles },
          source,
        );

        expect(Object.keys(builds.branch)).toEqual(Object.keys(builds["1.7.1"]));
        for (const file of Object.keys(builds["1.7.1"])) {
          expect(builds.branch[file]).toBe(builds["1.7.1"][file]);
        }
      }, 60_000);
    }
  }
});
