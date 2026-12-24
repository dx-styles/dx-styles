import { describe, expect, it } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { projectRoot, transformStyles } from "./wyw-transform";

/**
 * The styling manifest: what the calls that declare something leave in the metadata of a build, and
 * what `collectStylingManifest()` makes of it.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and `bun run build:js` first.
 */

const workRoot = join(projectRoot, ".tmp", "manifest");

type Files = Readonly<Record<string, string>>;

let buildIndex = 0;

/** Builds the modules, each with the calls of dx-styles at hand, and gives what WyW returns by file. */
async function buildModules(
  files: Files,
  dxStyles: Readonly<Record<string, unknown>> = {},
  pluginOptions: Readonly<Record<string, unknown>> = { outputMetadata: true },
) {
  buildIndex += 1;
  const root = join(workRoot, `case-${buildIndex}`);
  const sources = Object.entries(files).map(
    ([file, body]) =>
      [
        file,
        `import { assignVars, createGlobalTheme, createTheme, createTokenContract, css, defineParts, emptyValue, extendParts } from "dx-styles";\n${body}`,
      ] as const,
  );
  mkdirSync(root, { recursive: true });
  sources.forEach(([file, text]) => writeFileSync(join(root, file), text));

  return Promise.all(
    sources.map(async ([file, text]) => ({
      ...(await transformStyles(text, join(root, file), { dxStyles, pluginOptions, root })),
      file,
    })),
  );
}

interface MetadataFile {
  readonly processors: readonly { readonly artifacts: readonly (readonly [string, unknown])[] }[];
  readonly source: string;
}

/** The metadata files of a build, as a library reads them. */
async function readMetadata(
  files: Files,
  dxStyles?: Readonly<Record<string, unknown>>,
): Promise<MetadataFile[]> {
  return (await buildModules(files, dxStyles)).map(
    ({ file, metadata }) =>
      JSON.parse(
        JSON.stringify({ ...metadata, source: `src/${file}`, version: 1 }),
      ) as MetadataFile,
  );
}

const tokens = `export const tokens = createTokenContract(
  { fg: { $default: "#222" }, bg: { $default: "#fff" } },
  { prefix: "acme" },
);`;
const select = `export const select = defineParts(
  "acme-select",
  { root: {}, trigger: { states: ["open"] } },
  { states: { open: true, side: ["top", "bottom"] } },
);`;

describe("the metadata of a build", () => {
  /** The declarations in the metadata of a module. */
  const declarationsOf = async (body: string, dxStyles?: Readonly<Record<string, unknown>>) =>
    (await readMetadata({ "a.ts": body }, dxStyles))[0].processors.flatMap(({ artifacts }) =>
      artifacts.filter(([name]) => name === "dx-styles:manifest").map(([, entry]) => entry),
    );

  it("holds the literal of defineParts() and extendParts(), and the block of an extension", async () => {
    const declarations = (await declarationsOf(
      `${select}\nexport const more = extendParts(select, { trigger: { states: ["side"] } });`,
    )) as { readonly base?: unknown; readonly value: { readonly $block: unknown } }[];

    expect(declarations).toMatchObject([
      { kind: "parts", value: { $block: { name: "acme-select" } }, version: 1 },
      { kind: "parts", value: { $extension: { block: "acme-select" } }, version: 1 },
    ]);
    expect(declarations[0]).not.toHaveProperty("base");
    expect(declarations[1].base).toEqual(declarations[0].value.$block);
  });

  it("holds the prefix and the leaves of a contract", async () => {
    expect(
      await declarationsOf(
        'export const gap = createTokenContract({ gap: { $default: "4px" } }, { prefix: " acme ", internal: true });',
      ),
    ).toEqual([
      {
        contract: "acme",
        internal: true,
        kind: "contract",
        leaves: [{ default: "4px", name: "--acme-gap", path: ["gap"], stability: "stable" }],
        version: 1,
      },
    ]);
  });

  it("holds the target, the values and the extra of a theme, and its sublayer under cascade", async () => {
    const themes = `${tokens}
export const dark = createTheme(tokens, { bg: "#000" }, { name: "acme-dark", extra: { colorScheme: "dark" } });
createGlobalTheme(":root", tokens, { fg: "#111" });`;
    const dark = {
      assignments: { "--acme-bg": "#000" },
      className: "acme-dark",
      extra: { colorScheme: "dark" },
      kind: "theme",
      version: 1,
    };
    const root = {
      assignments: { "--acme-fg": "#111" },
      extra: {},
      kind: "theme",
      selector: ":root",
      version: 1,
    };

    expect((await declarationsOf(themes)).slice(1)).toEqual([dark, root]);
    expect(
      (
        await declarationsOf(themes, {
          cascade: { layer: "acme", sublayers: ["tokens", "base", "themes", "components"] },
        })
      ).slice(1),
    ).toEqual([
      { ...dark, place: 2, sublayer: "themes" },
      { ...root, place: 0, sublayer: "tokens" },
    ]);
  });

  it("is not made in a build that writes none, and changes neither JavaScript nor CSS", async () => {
    // Processors that hand their artifacts to the test, which WyW gives to nobody without metadata.
    const names = [
      "createGlobalTheme",
      "createTheme",
      "createTokenContract",
      "defineParts",
      "extendParts",
    ];
    const artifacts: (readonly [string, unknown])[] = [];
    Object.assign(globalThis, { dxStylesArtifacts: artifacts });
    mkdirSync(join(workRoot, "processors"), { recursive: true });
    for (const name of names) {
      writeFileSync(
        join(workRoot, "processors", `${name}.mjs`),
        `import Processor from ${JSON.stringify(join(projectRoot, "processors", `${name}.js`))};
export default class extends Processor {
  build(values) {
    super.build(values);
    globalThis.dxStylesArtifacts.push(...this.artifacts);
  }
}
`,
      );
    }
    const body = `${tokens}\n${select}
export const more = extendParts(select, { badge: {} });
export const dark = createTheme(tokens, { bg: "#000" }, { name: "acme-dark" });
createGlobalTheme(":root", tokens, { fg: "#111" });`;
    const run = async (outputMetadata: boolean) => {
      artifacts.length = 0;
      const [{ code, cssText }] = await buildModules({ "a.ts": body }, undefined, {
        outputMetadata,
        tagResolver: (source: string, tag: string) =>
          source === "dx-styles" && names.includes(tag)
            ? join(workRoot, "processors", `${tag}.mjs`)
            : null,
      });
      return {
        code,
        count: artifacts.filter(([name]) => name === "dx-styles:manifest").length,
        cssText,
      };
    };
    const [withMetadata, without] = [await run(true), await run(false)];

    expect(withMetadata.count).toBe(5);
    expect(without).toEqual({ ...withMetadata, count: 0 });
  });
});
