import { afterAll, describe, expect, it } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";

import { JSDOM } from "jsdom";

import { variantAttributes } from "../src/index";
import { collectStylingManifest, type StylingManifest } from "../src/manifest";
import { createRuntimeRecipe } from "../src/runtime/index";
import { readDefinition } from "./in-every-entry";
import { buildKit, type KitTool, prepareKit } from "./kit-builds";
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

afterAll(async () => {
  await rm(workRoot, { force: true, recursive: true });
});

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
        `import { assignVars, createGlobalTheme, createTheme, createTokenContract, css, defineParts, emptyValue, extendParts, recipe, slotRecipe } from "dx-styles";\n${body}`,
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

  it("holds the parts and the axes of a recipe over parts, and nothing of one without", async () => {
    const parts = [
      { className: "acme-select", key: "root" },
      { className: "acme-select__trigger", key: "trigger" },
    ];
    const declarations = await declarationsOf(
      `${select}
export const styles = slotRecipe({ parts: select, slots: ["fade"], variants: { textAlign: { start: {} }, wide: { true: {} } }, variantAttributes: ["trigger"] });
export const plain = recipe({ part: select.trigger, variants: { "no name": { a: {}, $b: {} } } });
export const alone = [recipe({ variants: { a: { b: {} } } }), slotRecipe({ slots: ["root"] })];`,
    );

    expect(declarations.slice(1)).toEqual([
      {
        attributes: { textAlign: "data-text-align", wide: "data-wide" },
        block: "acme-select",
        kind: "recipe",
        parts: [parts[0], { ...parts[1], variantAttributes: true }],
        variants: [
          {
            axis: "textAlign",
            values: [{ selector: '[data-text-align="start"]', value: "start" }],
          },
          { axis: "wide", values: [{ selector: "[data-wide]", value: "true" }] },
        ],
        version: 1,
      },
      {
        attributes: {},
        block: "acme-select",
        kind: "recipe",
        parts: [parts[1]],
        variants: [{ axis: "no name", values: [{ value: "a" }, { value: "$b" }] }],
        version: 1,
      },
    ]);
  });

  it("is the same with `$rtl` in the styles", async () => {
    const body = (marker: string) => `${select}
export const more = extendParts(select, { badge: { states: ["side"] } });
export const badge = recipe({
  part: more.badge,
  base: { ${marker} left: 1, [more.badge.is.side.top]: { left: 2 } },
  variants: { size: { sm: { ${marker} right: 3 } } },
  variantAttributes: true,
});
export const styles = slotRecipe({
  parts: select,
  base: { trigger: { ${marker} textAlign: "left" } },
  variants: { wide: { true: { trigger: { ${marker} paddingLeft: 4 } } } },
  variantAttributes: ["trigger"],
});`;

    for (const output of ["semantic", "atomic"]) {
      const plain = await declarationsOf(body(""), { output });
      expect(plain).toHaveLength(4);
      expect(await declarationsOf(body("$rtl: true,"), { output })).toStrictEqual(plain);
    }
  });

  it("is not made in a build that writes none, and changes neither JavaScript nor CSS", async () => {
    // Processors that hand their artifacts to the test, which WyW gives to nobody without metadata.
    const names = [
      "createGlobalTheme",
      "createTheme",
      "createTokenContract",
      "defineParts",
      "extendParts",
      "recipe",
      "slotRecipe",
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
createGlobalTheme(":root", tokens, { fg: "#111" });
const variants = { size: { sm: {} } };
export const trigger = recipe({ part: select.trigger, variants, variantAttributes: true });
export const styles = slotRecipe({ parts: select, variants, variantAttributes: ["root"] });`;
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

    expect(withMetadata.count).toBe(7);
    expect(without).toEqual({ ...withMetadata, count: 0 });
  });
});

/** The manifest of the modules. A list in `dxStyles` or none stands for the options of the build. */
const manifestOf = async (files: Files, dxStyles?: Readonly<Record<string, unknown>>) =>
  collectStylingManifest(await readMetadata(files, dxStyles));

/** The lines of the error about names that are declared twice. */
async function problemsOf(files: Files, dxStyles?: Readonly<Record<string, unknown>>) {
  const metadata = await readMetadata(files, dxStyles);
  const messages = [metadata, metadata.toReversed()].map((order) => {
    try {
      collectStylingManifest(order);
    } catch (error) {
      return String(error).split("\n");
    }

    throw new Error("Expected a problem.");
  });
  const [[title, ...lines], reversed] = messages;

  expect(title).toBe(
    "Error: dx-styles collectStylingManifest() found names that are declared twice:",
  );
  expect(reversed).toEqual([title, ...lines]);
  return lines;
}

describe("the manifest of a kit", () => {
  const kit = join(projectRoot, "test/fixtures/manifest-kit");

  /** Builds the kit, and gives its manifest and its other files. */
  async function build(tool: KitTool, outputMetadata = true) {
    const dir = join(workRoot, `kit-${tool}-${outputMetadata}`);
    await prepareKit(kit, dir, "branch", workRoot);
    const built = Object.entries(
      await buildKit(
        dir,
        tool,
        { displayName: true, dxStyles: {}, outputMetadata },
        join(dir, "dist"),
      ),
    );
    const isMetadata = ([file]: [string, string]) => file.endsWith(".wyw-in-js.json");
    const metadata = built.filter(isMetadata).map(([, text]) => JSON.parse(text) as unknown);

    return { metadata, output: Object.fromEntries(built.filter((file) => !isMetadata(file))) };
  }

  it("is one text from Vite and the CLI, whose JavaScript and CSS stay as they are without metadata", async () => {
    const manifests: StylingManifest[] = [];

    for (const tool of ["cli", "vite"] as const) {
      const { metadata, output } = await build(tool);
      const without = await build(tool, false);

      expect(without.metadata).toEqual([]);
      expect(Object.keys(output).length).toBeGreaterThan(1);
      expect(output).toEqual(without.output);
      manifests.push(collectStylingManifest(metadata));
    }

    const [manifest, other] = manifests;
    expect(JSON.stringify(other)).toBe(JSON.stringify(manifest));
    const compactClassName = manifest.themes[1].className;
    expect(compactClassName).toMatch(/^compact_/u);
    expect(manifest).toStrictEqual({
      version: 1,
      blocks: [
        {
          name: "acme-select",
          parts: [
            {
              key: "root",
              className: "acme-select",
              states: [{ name: "disabled", selector: "[disabled]", attribute: "disabled" }],
            },
            {
              key: "trigger",
              className: "AcmeTrigger",
              states: [
                {
                  name: "open",
                  selector: '[data-state="open"]',
                  attribute: "data-state",
                  value: "open",
                },
                {
                  name: "size",
                  selector: ':is([data-size="small"], [data-size="large"])',
                  values: [
                    { value: "small", selector: '[data-size="small"]' },
                    { value: "large", selector: '[data-size="large"]' },
                  ],
                  attribute: "data-size",
                },
                { name: "filtering", selector: "[data-filtering]", attribute: "data-filtering" },
              ],
            },
            {
              key: "popup",
              className: "acme-select__popup",
              states: [{ name: "dragging", selector: ":is(.acme-dragging *)" }],
            },
            {
              key: "clear",
              className: "acme-select__clear",
              states: [{ name: "disabled", selector: "[disabled]", attribute: "disabled" }],
            },
          ],
        },
      ],
      variables: [
        {
          name: "--acme-color-fg",
          contract: "acme",
          default: "#222",
          description: "Text on a surface.",
          category: "Color",
          declaredOn: ["themes"],
        },
        {
          name: "--acme-color-ring",
          contract: "acme",
          category: "Color",
          declaredOn: ["themes"],
        },
        {
          name: "--acme-space",
          contract: "acme",
          default: "8px",
          category: "Spacing",
          deprecated: "Use gap.",
          declaredOn: ["themes"],
        },
        {
          name: "--acme-select-max-height",
          contract: "acme-select",
          default: "300px",
          stability: "experimental",
          declaredOn: [{ block: "acme-select", part: "popup" }],
        },
      ],
      themes: [
        {
          className: "acme-dark",
          variables: { "--acme-color-fg": "#eee", "--acme-color-ring": "#fff" },
        },
        { className: compactClassName, variables: { "--acme-space": "4px" } },
        { selector: ":root", variables: { "--acme-color-fg": "#222" } },
        {
          selector: ":root",
          condition: ["@media (prefers-contrast: more)"],
          variables: { "--acme-color-fg": "#000" },
        },
      ],
      recipes: [],
    });
  }, 120_000);
});

describe("the order of a manifest", () => {
  const bodies = [
    `${select}\nexport const tag = defineParts("acme-tag", { root: {} });`,
    `import { select } from "./block";\nexport const more = extendParts(select, { badge: {} });`,
    `import { select } from "./block";\nexport const more = extendParts(select, { chip: {}, trigger: { states: ["side"] } });`,
    'export const menu = defineParts("acme-menu", { root: {} });',
    'export const gap = createTokenContract({ gap: null }, { prefix: "acme" });\ncreateGlobalTheme(":root", gap, { gap: "1px" });',
    'export const ink = createTokenContract({ ink: null }, { prefix: "acme", category: "Color" });\ncreateGlobalTheme(":root", ink, { ink: "red" }, { sublayer: "base" });\nexport const night = createTheme(ink, { ink: "blue" }, { name: "acme-night" });',
    'export const z = createTokenContract({ a: null }, { prefix: "acme-Z" });\ncreateGlobalTheme("#acme", z, { a: "0" }, { sublayer: "themes" });',
    'import { select } from "./block";\nexport const sizes = recipe({ part: select.trigger, variants: { size: { sm: {} } }, variantAttributes: true });',
    'import { select } from "./block";\nexport const tones = recipe({ part: select.trigger, variants: { size: { lg: {} } } });\nexport const tab = recipe({ part: defineParts("acme-tab", { root: {} }).root });',
    'import { select } from "./block";\nexport const all = slotRecipe({ parts: select, variants: { align: { end: {} } } });',
  ];
  const cascade = { layer: "acme", sublayers: ["tokens", "base", "themes", "components"] };

  it("follows names and sublayers, whatever the files are called and in whatever order they come", async () => {
    const texts = new Set<string>();

    for (const names of ["abcdefghij", "jihgfedcba", "dajgbifhce"]) {
      const metadata = await readMetadata(
        Object.fromEntries(
          bodies.map((body, index) => [`${index === 0 ? "block" : names[index]}.ts`, body]),
        ),
        { cascade },
      );
      texts.add(JSON.stringify(collectStylingManifest(metadata)));
      texts.add(JSON.stringify(collectStylingManifest(metadata.toReversed())));
    }

    expect(texts.size).toBe(1);
    const { blocks, recipes, themes, variables } = JSON.parse([...texts][0]) as StylingManifest;
    expect(blocks.map(({ name, parts }) => [name, ...parts.map(({ key }) => key)])).toEqual([
      ["acme-menu", "root"],
      ["acme-select", "root", "trigger", "badge", "chip"],
      ["acme-tab", "root"],
      ["acme-tag", "root"],
    ]);
    expect(
      recipes.map(({ block, parts, variants }) => [
        block,
        parts.map(({ key }) => key),
        ...variants.map(({ axis, values }) => [axis, ...values.map(({ value }) => value)]),
      ]),
    ).toEqual([
      ["acme-select", ["root", "trigger"], ["align", "end"]],
      ["acme-select", ["trigger"], ["size", "sm"]],
      ["acme-select", ["trigger"], ["size", "lg"]],
      ["acme-tab", ["root"]],
    ]);
    // By code point: a capital letter comes before the small ones.
    expect(variables.map(({ name }) => name)).toEqual(["--acme-gap", "--acme-ink", "--acme-Z-a"]);
    expect(
      themes.map(({ className, selector, sublayer }) => [sublayer, selector ?? className]),
    ).toEqual([
      ["tokens", ":root"],
      ["base", ":root"],
      ["themes", "#acme"],
      ["themes", "acme-night"],
    ]);
  });
});

describe("the blocks of a manifest", () => {
  const block = `export const select = defineParts(
    "acme-select",
    { root: { states: ["busy"] }, trigger: { states: ["busy"] }, popup: {} },
    { states: { busy: true, open: { attribute: "data-state", value: "open" } } },
  );`;
  const extension = (parts: string, states = "{}") =>
    `import { select } from "./a";\nexport const more = extendParts(select, ${parts}, { states: ${states} });`;

  it("has the parts and states that an extension adds to the block of another library", async () => {
    const metadata = await readMetadata({
      "a.ts": block,
      // `busy` is on the trigger already, and `open` is a state of the block on no part of it.
      "b.ts": extension(
        '{ trigger: { states: ["busy", "loading", "open"] }, badge: { states: ["open"] }, constructor: {} }',
        "{ loading: true }",
      ),
    });

    expect(collectStylingManifest(metadata.slice(1)).blocks).toStrictEqual([
      {
        name: "acme-select",
        extension: true,
        parts: [
          {
            key: "trigger",
            className: "acme-select__trigger",
            extension: true,
            states: [
              { name: "loading", selector: "[data-loading]", attribute: "data-loading" },
              {
                name: "open",
                selector: '[data-state="open"]',
                attribute: "data-state",
                value: "open",
              },
            ],
          },
          {
            key: "badge",
            className: "acme-select__badge",
            states: [
              {
                name: "open",
                selector: '[data-state="open"]',
                attribute: "data-state",
                value: "open",
              },
            ],
          },
          { key: "constructor", className: "acme-select__constructor", states: [] },
        ],
      },
    ]);
  });

  it("has a state of the other library as it was published, and the blocks by name", async () => {
    const [, ...metadata] = await readMetadata({
      "a.ts": block,
      "b.ts": extension('{ popup: { states: ["open"] } }'),
      "c.ts": 'export const tag = defineParts("acme-tag", { root: {} });',
    });
    // A later dx-styles accepts a pseudo-class that this one does not know.
    const later = JSON.parse(
      JSON.stringify(metadata)
        .replaceAll('{"attribute":"data-state","value":"open"}', '{"selector":":later-class"}')
        .replaceAll('[data-state=\\"open\\"]', ":later-class"),
    ) as unknown[];
    const { blocks } = collectStylingManifest(later);

    expect(blocks.map(({ name }) => name)).toEqual(["acme-select", "acme-tag"]);
    expect(blocks[0].parts[0].states).toStrictEqual([{ name: "open", selector: ":later-class" }]);
  });

  it("takes the forms of one state for one", async () => {
    const { blocks } = await manifestOf({
      "a.ts": block,
      "b.ts": extension('{ popup: { states: ["idle"] }, badge: {} }', "{ idle: true }"),
      "c.ts": extension(
        '{ popup: { states: ["idle"] }, badge: {} }',
        '{ idle: { attribute: "data-idle" } }',
      ),
    });

    expect(blocks[0].parts.slice(2)).toStrictEqual([
      {
        key: "popup",
        className: "acme-select__popup",
        states: [{ name: "idle", selector: "[data-idle]", attribute: "data-idle" }],
      },
      { key: "badge", className: "acme-select__badge", states: [] },
    ]);
  });

  it("refuses two blocks of one name", async () => {
    const line = '- the block "acme-select": defineParts() in src/a.ts and in src/b.ts';
    const other = 'defineParts("acme-select", { root: { className: "northwind-select" } })';

    expect(await problemsOf({ "a.ts": select, "b.ts": select })).toEqual([line]);
    // One line, and none for the parts, which belong to two blocks.
    expect(await problemsOf({ "a.ts": select, "b.ts": `export const s = ${other};` })).toEqual([
      line,
    ]);
  });

  it("refuses parts that share a class, and a part with two", async () => {
    expect(
      await problemsOf({
        "a.ts": block,
        "b.ts": extension('{ badge: { className: "acme-mark" }, tag: { className: "acme-tag" } }'),
        "c.ts": extension(
          '{ badge: { className: "acme-sign" }, mark: { className: "Acme-Mark" }, tag: { className: "Acme-Tag" } }',
        ),
      }),
    ).toEqual([
      '- the part "badge" of "acme-select": the class acme-mark in src/b.ts and the class acme-sign in src/c.ts',
      '- the class acme-mark of "acme-select": the part "badge" in src/b.ts and the part "mark" in src/c.ts',
      '- the part "tag" of "acme-select": the class acme-tag in src/b.ts and the class Acme-Tag in src/c.ts',
    ]);
  });

  it("refuses a state in two ways on one part, and two states that one value may match", async () => {
    expect(
      await problemsOf({
        "a.ts": block,
        "b.ts": extension(
          '{ popup: { states: ["editing", "reading", "mode", "warm"] } }',
          '{ editing: { attribute: "data-view", value: "edit" }, reading: { attribute: "data-view", value: "read" }, mode: { selector: ":is([data-mode=\\"edit\\"])" }, warm: { attribute: "data-hot" } }',
        ),
        "c.ts": extension(
          '{ popup: { states: ["mode", "view", "warm"] } }',
          '{ mode: ["edit"], view: ["edit", "read"], warm: true }',
        ),
      }),
    ).toEqual([
      '- the state "mode" on the part "popup" of "acme-select": the selector :is([data-mode="edit"]) in src/b.ts and the values :is([data-mode="edit"]) in src/c.ts',
      '- the attribute data-view on the part "popup" of "acme-select": the state "editing" in src/b.ts and the state "view" in src/c.ts',
      '- the attribute data-view on the part "popup" of "acme-select": the state "reading" in src/b.ts and the state "view" in src/c.ts',
      '- the state "warm" on the part "popup" of "acme-select": the selector [data-hot] in src/b.ts and the selector [data-warm] in src/c.ts',
    ]);
  });

  it("lets a state differ on two parts, as the local states of one call may", async () => {
    const { blocks } = await manifestOf({
      "a.ts": block,
      "b.ts": extension('{ popup: { states: ["warm"] } }', "{ warm: true }"),
      "c.ts": extension('{ trigger: { states: ["warm"] } }', '{ warm: ["a", "b"] }'),
    });

    expect(blocks[0].parts.map(({ states }) => states.at(-1)?.selector)).toEqual([
      "[data-busy]",
      ':is([data-warm="a"], [data-warm="b"])',
      "[data-warm]",
    ]);
  });
});

describe("the recipes of a manifest", () => {
  const block = `export const select = defineParts(
    "acme-select",
    { root: {}, trigger: { className: "AcmeTrigger", states: ["open"] } },
    { states: { open: { attribute: "data-state", value: "open" } } },
  );`;
  const ofBlock = (body: string) => `import { select } from "./a";\n${body}`;
  const extension = (parts: string, states: string) =>
    ofBlock(`export const more = extendParts(select, ${parts}, { states: ${states} });`);

  it("have the class of each part, and a selector for each value of the parts that carry the attributes", async () => {
    const { recipes } = await manifestOf({
      "a.ts": `${block}
export const styles = slotRecipe({
  parts: select,
  slots: ["fade"],
  variants: {
    size: { sm: {}, 2: {}, "extra large": {} },
    fullWidth: { true: {} },
    checked: { true: {}, false: {}, mixed: {} },
    wide: { true: {}, false: {} },
  },
  defaultVariants: { size: "sm", checked: false, fullWidth: false, wide: false },
  variantAttributes: ["trigger"],
});`,
    });

    expect(recipes).toStrictEqual([
      {
        block: "acme-select",
        parts: [
          { key: "root", className: "acme-select" },
          { key: "trigger", className: "AcmeTrigger", variantAttributes: true },
        ],
        variants: [
          {
            axis: "size",
            default: "sm",
            values: [
              { value: "2", selector: '[data-size="2"]' },
              { value: "sm", selector: '[data-size="sm"]' },
              { value: "extra large", selector: '[data-size="extra large"]' },
            ],
          },
          // `false` is no value of this axis, so it has no default.
          { axis: "fullWidth", values: [{ value: "true", selector: "[data-full-width]" }] },
          {
            axis: "checked",
            default: "false",
            values: [
              { value: "true", selector: '[data-checked="true"]' },
              { value: "false", selector: '[data-checked="false"]' },
              { value: "mixed", selector: '[data-checked="mixed"]' },
            ],
          },
          {
            axis: "wide",
            default: "false",
            values: [
              { value: "true", selector: "[data-wide]" },
              { value: "false", selector: ":not([data-wide])" },
            ],
          },
        ],
      },
    ]);
  });

  it("have no selector for false in an axis without a default, where nothing may be chosen", async () => {
    const { recipes } = await manifestOf({
      "a.ts": `${block}
export const styles = recipe({
  part: select.root,
  variants: { wide: { true: {}, false: {} }, still: { false: {} }, moving: { false: {} } },
  defaultVariants: { moving: true },
  variantAttributes: true,
});`,
    });

    expect(recipes[0].variants).toStrictEqual([
      { axis: "wide", values: [{ value: "true", selector: "[data-wide]" }, { value: "false" }] },
      { axis: "still", values: [{ value: "false" }] },
      { axis: "moving", values: [{ value: "false", selector: ":not([data-moving])" }] },
    ]);
  });

  it("have no selectors without the option, and leave out a recipe without parts", async () => {
    const { recipes } = await manifestOf({
      "a.ts": block,
      "b.ts": ofBlock(`export const styles = slotRecipe({
  parts: select,
  variants: { size: { sm: {}, md: {} }, wide: { true: {} }, constructor: { name: {} } },
  defaultVariants: { size: "md", wide: false },
});
export const empty = recipe({ part: select.root, base: { gap: 1 } });
export const alone = recipe({ variants: { size: { sm: {} } } });
export const slots = slotRecipe({ slots: ["root"], variants: { size: { sm: {} } } });`),
    });

    expect(recipes).toStrictEqual([
      {
        block: "acme-select",
        parts: [
          { key: "root", className: "acme-select" },
          { key: "trigger", className: "AcmeTrigger" },
        ],
        variants: [
          { axis: "size", default: "md", values: [{ value: "sm" }, { value: "md" }] },
          { axis: "wide", values: [{ value: "true" }] },
          { axis: "constructor", values: [{ value: "name" }] },
        ],
      },
      { block: "acme-select", parts: [{ key: "root", className: "acme-select" }], variants: [] },
    ]);
  });

  it("have the class of a part of another library", async () => {
    const [, recipe] = await readMetadata({
      "a.ts": block,
      "b.ts": ofBlock(
        "export const styles = recipe({ part: select.trigger, variants: { size: { sm: {} } }, variantAttributes: true });",
      ),
    });

    expect(collectStylingManifest([recipe])).toStrictEqual({
      version: 1,
      blocks: [],
      variables: [],
      themes: [],
      recipes: [
        {
          block: "acme-select",
          parts: [{ key: "trigger", className: "AcmeTrigger", variantAttributes: true }],
          variants: [{ axis: "size", values: [{ value: "sm", selector: '[data-size="sm"]' }] }],
        },
      ],
    });
  });

  it("refuse an attribute that a state of an extension in another file has", async () => {
    const files = {
      "a.ts": block,
      "b.ts": extension(
        '{ root: { states: ["view"] }, trigger: { states: ["busy", "tone", "near"] } }',
        `{ busy: true, tone: ["info"], view: true, near: { selector: ':is([data-near="1"], .a)' } }`,
      ),
    };
    const styles = (list: string) =>
      ofBlock(`export const styles = slotRecipe({
  parts: select,
  variants: { tone: { info: {}, plain: {} }, busy: { a: {} }, near: { 2: {} }, view: { a: {} } },
  variantAttributes: ${list},
});`);

    expect(await problemsOf({ ...files, "c.ts": styles('["trigger"]') })).toEqual([
      '- the attribute data-tone on the part "trigger" of "acme-select": the state "tone" in src/b.ts and the axis "tone" in src/c.ts',
      '- the attribute data-busy on the part "trigger" of "acme-select": the state "busy" in src/b.ts and the axis "busy" in src/c.ts',
      '- the attribute data-near on the part "trigger" of "acme-select": the state "near" in src/b.ts and the axis "near" in src/c.ts',
    ]);
    // Of another part or block, and of a recipe that does not write the attributes.
    expect(
      (
        await manifestOf({
          "a.ts": `${block}
export const bar = defineParts("acme-bar", { root: { states: ["view"] } }, { states: { view: true } });`,
          "b.ts": extension('{ trigger: { states: ["view"] } }', "{ view: true }"),
          "c.ts": styles('["root"]'),
          "d.ts": styles("undefined"),
        })
      ).recipes,
    ).toHaveLength(2);
  });

  it("match where the variant is chosen and nowhere else, for each selection", async () => {
    const [{ code, metadata }] = await buildModules({
      "a.ts": `${block}
export const styles = recipe({
  part: select.trigger,
  variants: {
    size: { sm: { gap: 1 }, md: { gap: 2 } },
    tone: { quiet: { order: 1 } },
    wide: { true: { width: 1 }, false: { width: 2 } },
    still: { false: { height: 1 } },
    moving: { false: { opacity: 0 } },
    checked: { true: { left: 1 }, false: { left: 2 }, mixed: { left: 3 } },
  },
  defaultVariants: { size: "md", wide: false, moving: true, checked: "mixed" },
  variantAttributes: true,
});`,
    });
    const [{ parts, variants }] = collectStylingManifest([{ ...metadata, source: "a.ts" }]).recipes;
    const definition = readDefinition<Parameters<typeof createRuntimeRecipe>[0]>(code);
    const styles = createRuntimeRecipe(definition);
    const { document } = new JSDOM("").window;
    const element = document.createElement("div");
    let count = 0;

    for (const { axis } of variants) {
      for (const chosen of [undefined, true, false, "sm", "md", "quiet", "mixed", "no value"]) {
        const selection = { [axis]: chosen };
        element.className = styles(selection);
        element.getAttributeNames().slice(1).forEach((name) => element.removeAttribute(name));
        Object.entries(variantAttributes(styles, selection)).forEach(([name, value]) => {
          element.setAttribute(name, String(value));
        });

        for (const { axis: other, values } of variants) {
          for (const { selector, value } of values.filter((entry) => entry.selector !== undefined)) {
            count += 1;
            // Where `false` is the absence of the attribute, any other string is a type error.
            if (!(other === axis && typeof chosen === "string" && selector?.startsWith(":not"))) {
              expect(
                element.matches(`.${parts[0].className}${selector}`),
                `${other}=${value} for ${JSON.stringify(selection)}`,
              ).toBe(element.classList.contains(definition.variants[other][value]));
            }
          }
        }
      }
    }

    expect(count).toBeGreaterThan(400);
  });
});

describe("the properties of a manifest", () => {
  const contract = (leaf: string, options = "") =>
    `export const vars = createTokenContract({ gap: ${leaf} }, { prefix: "acme"${options} });`;

  it("are one for equal declarations, and none for internal ones", async () => {
    expect(
      (
        await manifestOf({
          "a.ts": contract('{ $default: "4px", $deprecated: true, $stability: "stable" }'),
          "b.ts": contract('{ $default: "4px", $deprecated: true }'),
          "c.ts":
            'export const ring = createTokenContract({ ring: null }, { prefix: "acme", internal: true });',
        })
      ).variables,
    ).toStrictEqual([{ name: "--acme-gap", contract: "acme", default: "4px", deprecated: true }]);
  });

  it("refuses a property with two declarations, or in an internal and a public contract", async () => {
    expect(
      await problemsOf({
        "a.ts": contract('{ $default: "4px" }'),
        "b.ts": contract('{ $default: "8px" }'),
      }),
    ).toEqual([
      '- the property --acme-gap: {"name":"--acme-gap","contract":"acme","default":"4px"} in src/a.ts and {"name":"--acme-gap","contract":"acme","default":"8px"} in src/b.ts',
    ]);
    expect(
      await problemsOf({ "a.ts": contract("null"), "b.ts": contract("null", ", internal: true") }),
    ).toEqual([
      '- the property --acme-gap: {"name":"--acme-gap","contract":"acme"} in src/a.ts and {"name":"--acme-gap","contract":"acme"} of an internal contract in src/b.ts',
    ]);
  });
});

describe("the themes of a manifest", () => {
  const theme = (values: string, options: string, call = "dark") =>
    `import { tokens } from "./tokens";\nexport const ${call} = createTheme(tokens, ${values}, { partial: true, ${options} });`;
  const globalTheme = (selector: string, values: string, options = "{}") =>
    `import { tokens } from "./tokens";\ncreateGlobalTheme(${JSON.stringify(selector)}, tokens, ${values}, ${options});`;

  it("have an entry for each condition, the outermost at-rule first", async () => {
    const { themes } = await manifestOf({
      "a.ts": `${tokens}
export const dark = createTheme(tokens, { bg: "#000", fg: "" }, {
  name: "acme-dark",
  partial: true,
  extra: {
    colorScheme: "dark",
    "--acme-scale": 0,
    "@media (min-width: 40em)": {
      color: "red",
      "@supports (color: lab(0 0 0))": assignVars(tokens, { fg: "lab(90 0 0)" }),
    },
    "@container (width > 1px)": { "--acme-scale": "2" },
  },
});`,
    });

    expect(themes).toStrictEqual([
      { className: "acme-dark", variables: { "--acme-bg": "#000", "--acme-scale": "0" } },
      {
        className: "acme-dark",
        condition: ["@media (min-width: 40em)", "@supports (color: lab(0 0 0))"],
        variables: { "--acme-fg": "lab(90 0 0)" },
      },
      {
        className: "acme-dark",
        condition: ["@container (width > 1px)"],
        variables: { "--acme-scale": "2" },
      },
    ]);
  });

  it("have an entry without properties for a theme with regular ones alone", async () => {
    expect(
      (
        await manifestOf({
          "tokens.ts": tokens,
          "a.ts": theme("{}", 'name: "acme-dark", extra: { colorScheme: "dark" }'),
        })
      ).themes,
    ).toStrictEqual([{ className: "acme-dark", variables: {} }]);
  });

  it("have the value that wins where extra repeats a property", async () => {
    const { themes } = await manifestOf({
      "tokens.ts": tokens,
      "a.ts": theme(
        '{ bg: "#000 ! IMPORTANT", fg: "var(--acme-important)" }',
        'name: "acme-dark", extra: { "--acme-bg": "#111", "--acme-fg": "#fff" }',
      ),
      "b.ts": theme(
        '{ bg: "#000 !IMPORTANT" }',
        'name: "acme-night", extra: { "--acme-bg": "#111 ! important" }',
        "night",
      ),
    });

    expect(themes.map(({ variables }) => variables)).toStrictEqual([
      { "--acme-bg": "#000 ! IMPORTANT", "--acme-fg": "#fff" },
      { "--acme-bg": "#111 ! important" },
    ]);
  });

  it("add up on one target and sublayer, and refuse a property that two set there", async () => {
    const files = (selector: string, values: string, options?: string) => ({
      "tokens.ts": tokens,
      "a.ts": theme(
        '{ bg: "#000" }',
        'name: "acme-dark", extra: { "@media print": { "--acme-fg": "#000" } }',
      ),
      "b.ts": globalTheme(selector, values, options),
    });

    expect(
      (await manifestOf(files(".acme-dark", "{ }", '{ extra: { "--acme-gap": "1px" } }'))).themes,
    ).toStrictEqual([
      { className: "acme-dark", variables: { "--acme-bg": "#000", "--acme-gap": "1px" } },
      { className: "acme-dark", condition: ["@media print"], variables: { "--acme-fg": "#000" } },
    ]);
    // Under another condition, and with one value, the order of the style sheet still decides.
    expect(await problemsOf(files(".acme-dark", '{ bg: "#000", fg: "#111" }'))).toEqual([
      "- the property --acme-fg on .acme-dark: createTheme() in src/a.ts and createGlobalTheme() in src/b.ts",
      "- the property --acme-bg on .acme-dark: createTheme() in src/a.ts and createGlobalTheme() in src/b.ts",
    ]);
    expect((await manifestOf(files(":root", '{ bg: "#fff" }'))).themes.length).toBe(3);

    const cascade = { layer: "acme" };
    expect(
      (await manifestOf(files(".acme-dark", '{ bg: "#fff" }'), { cascade })).themes,
    ).toHaveLength(3);
    expect(
      await problemsOf(files(".acme-dark", '{ bg: "#fff" }', '{ sublayer: "themes" }'), {
        cascade,
      }),
    ).toEqual([
      '- the property --acme-bg on .acme-dark in the sublayer "themes": createTheme() in src/a.ts and createGlobalTheme() in src/b.ts',
    ]);
  });

  it("give one target one spelling, whichever call writes it", async () => {
    const files = {
      "tokens.ts": tokens,
      "a.ts": theme('{ bg: "#000" }', 'name: "acme-dark"'),
      "b.ts": globalTheme(
        ".acme-dark ",
        "{}",
        '{ extra: { "@media print": { "--acme-fg": "#000" } } }',
      ),
      "c.ts": globalTheme(".acme-dark.acme-dim", '{ bg: "#111" }'),
      "d.ts": globalTheme(".acme-grün", '{ bg: "#222" }'),
    };

    expect((await manifestOf(files)).themes).toStrictEqual([
      { className: "acme-dark", variables: { "--acme-bg": "#000" } },
      { className: "acme-dark", condition: ["@media print"], variables: { "--acme-fg": "#000" } },
      { selector: ".acme-dark.acme-dim", variables: { "--acme-bg": "#111" } },
      { className: "acme-grün", variables: { "--acme-bg": "#222" } },
    ]);
    expect(
      await problemsOf({ ...files, "b.ts": globalTheme(" .acme-dark", '{ bg: "#fff" }') }),
    ).toEqual([
      "- the property --acme-bg on .acme-dark: createTheme() in src/a.ts and createGlobalTheme() in src/b.ts",
    ]);
  });

  it("refuse one class from two calls", async () => {
    expect(
      await problemsOf({
        "tokens.ts": tokens,
        "a.ts": theme('{ bg: "#000" }', 'name: "acme-dark"'),
        "b.ts": theme('{ fg: "#fff" }', 'name: "acme-dark"'),
      }),
    ).toEqual(['- the theme "acme-dark": createTheme() in src/a.ts and in src/b.ts']);
  });
});

describe("the input of the collector", () => {
  const messageOf = (metadata: unknown) => {
    try {
      collectStylingManifest(metadata as unknown[]);
    } catch (error) {
      return String(error);
    }

    throw new Error("Expected an error.");
  };

  it("is the metadata of one build, parsed", async () => {
    const [file] = await readMetadata({ "a.ts": select });
    const [plain] = await readMetadata({ "a.ts": 'export const box = css({ color: "red" });' });
    const later = JSON.parse(
      JSON.stringify(file).replace(
        '"dx-styles:manifest",{"version":1',
        '"dx-styles:manifest",{"version":2',
      ),
    ) as MetadataFile;
    const nothing =
      "Error: dx-styles collectStylingManifest() found no declaration of dx-styles. Build with outputMetadata: true, and pass the parsed .wyw-in-js.json files.";

    expect(collectStylingManifest([file, { ...plain, source: "src/b.ts" }]).blocks.length).toBe(1);
    expect(messageOf([file, file])).toBe(
      "Error: dx-styles collectStylingManifest() got two files for src/a.ts. Pass the metadata of one build.",
    );
    for (const input of [
      [],
      [plain],
      [later],
      [file, { ...later, source: "src/b.ts" }],
      [file, "dist/b.wyw-in-js.json"],
      [JSON.stringify(file)],
      [{ name: "acme" }],
      [{ source: "src/a.ts" }],
      [{ ...file, source: undefined }],
      [null],
      file,
      undefined,
    ]) {
      expect(messageOf(input)).toBe(nothing);
    }
  });
});
