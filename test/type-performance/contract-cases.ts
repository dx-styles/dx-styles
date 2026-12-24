/**
 * Writes the sources of the type-performance cases: a library with token
 * contracts or blocks of a stated size and the calls that kits make over them, and
 * an application that reads the library through its emitted declarations.
 *
 * The sizes are round numbers for a large kit, not the counts of one kit. The
 * ceilings in `contract-cases.test.ts` hold for these sources only: a change
 * here needs new ceilings.
 */

export interface GeneratedCase {
  /** The application's one module. */
  readonly app: string;
  /** The leaves of the contracts, or the parts of the blocks. */
  readonly leafCount: number;
  /** The library's modules by file name; `index.ts` is its entry. */
  readonly library: ReadonlyMap<string, string>;
}

interface Leaf {
  readonly hasDefault: boolean;
  readonly path: readonly string[];
}

interface SourceTree {
  [key: string]: SourceTree | string;
}

const HELPER = `export function helper<T extends ContractShape>(contract: TokenContract<T>, values: ContractValues<T>): string {
  return createTheme(contract, values);
}
`;

function nest(leaves: readonly Leaf[], leafSource: (leaf: Leaf, index: number) => string): SourceTree {
  const root: SourceTree = {};

  leaves.forEach((leaf, index) => {
    let node = root;

    for (const key of leaf.path.slice(0, -1)) {
      node[key] ??= {};
      node = node[key] as SourceTree;
    }

    node[leaf.path[leaf.path.length - 1]] = leafSource(leaf, index);
  });

  return root;
}

function print(node: SourceTree | string, indent = "  "): string {
  if (typeof node === "string") {
    return node;
  }

  const lines = Object.keys(node).map(
    (key) => `${indent}${key}: ${print(node[key], `${indent}  `)},`,
  );
  return `{\n${lines.join("\n")}\n${indent.slice(2)}}`;
}

/** One line, so that the error of an unknown key stays under its directive. */
function printLine(node: SourceTree | string): string {
  return typeof node === "string"
    ? node
    : `{ ${Object.keys(node)
        .map((key) => `${key}: ${printLine(node[key])}`)
        .join(", ")} }`;
}

const pixels = (_leaf: Leaf, index: number) => `"${index}px"`;
const valuesOf = (leaves: readonly Leaf[]) => print(nest(leaves, pixels));
const shapeOf = (
  leaves: readonly Leaf[],
  defaultSource: (leaf: Leaf, index: number) => string = pixels,
) =>
  print(
    nest(leaves, (leaf, index) =>
      leaf.hasDefault ? `{ $default: ${defaultSource(leaf, index)} }` : "null",
    ),
  );
const withoutDefaults = (leaves: readonly Leaf[]) => leaves.filter((leaf) => !leaf.hasDefault);

/** One contract with every call over it. `group` is the path of a deep group, where the shape has one. */
function createContractCase(leaves: readonly Leaf[], group: readonly string[] = []): GeneratedCase {
  const all = valuesOf(leaves);
  const firstTwo = withoutDefaults(leaves).slice(0, 2);
  const firstThree = withoutDefaults(leaves).slice(0, 3);
  const inGroup = leaves
    .filter((leaf) => group.every((key, index) => leaf.path[index] === key))
    .slice(0, 2)
    .map((leaf) => ({ ...leaf, path: leaf.path.slice(group.length) }));
  const names = `{ assignVars, createGlobalTheme, createTheme, createTokenContract, type ContractShape, type ContractValues, type TokenContract }`;
  const library = [
    `import ${names} from "dx-styles";`,
    "",
    `export const tokens = createTokenContract(${shapeOf(leaves)}, { prefix: "acme" });`,
    ...Array.from({ length: 10 }, (_, index) => `export const theme${index} = createTheme(tokens, ${all});`),
    `export const shortTheme = createTheme(tokens, ${valuesOf(withoutDefaults(leaves))});`,
    `export const partialTheme = createTheme(tokens, ${valuesOf(firstTwo)}, { name: "acme-dark", partial: true });`,
    `export const defaults: typeof tokens = createGlobalTheme(":root", tokens, ${all});`,
    `export const assigned = assignVars(tokens, ${valuesOf(firstTwo)});`,
    ...(group.length === 0
      ? []
      : [`export const assignedGroup = assignVars(tokens.${group.join(".")}, ${valuesOf(inGroup)});`]),
    HELPER,
    `export const throughHelper = helper(tokens, ${all});`,
    "// @ts-expect-error an unknown key",
    'export const unknownKey = assignVars(tokens, { tokenUnknown: "x" });',
    ...(group.length === 0
      ? []
      : [
          "// @ts-expect-error an unknown key inside a group",
          `export const unknownInGroup = assignVars(tokens, ${printLine(
            nest([{ hasDefault: false, path: [...group, "leafUnknown"] }], () => '"x"'),
          )});`,
        ]),
    "",
  ].join("\n");
  const app = [
    'import { assignVars, type PartialValuesOf } from "dx-styles";',
    'import { helper, theme0, tokens } from "acme-kit";',
    "",
    `export const assigned = assignVars(tokens, ${valuesOf(firstThree)});`,
    `export const leaf: string = tokens.${firstThree[0].path.join(".")};`,
    `export const palette: PartialValuesOf<typeof tokens> = ${valuesOf(firstThree)};`,
    `export const full: string = theme0 + helper(tokens, ${all});`,
    "",
  ].join("\n");

  return { app, leafCount: leaves.length, library: new Map([["index.ts", library]]) };
}

/** A contract without groups; every third leaf has a default. */
export function createFlatCase(leafCount: number): GeneratedCase {
  return createContractCase(
    Array.from({ length: leafCount }, (_, index) => ({
      hasDefault: index % 3 === 0,
      path: [`token${index}`],
    })),
  );
}

/** Groups of 32 leaves, one to five group keys deep; every seventh leaf has a default. */
export function createNestedCase(groupCount: number): GeneratedCase {
  const leaves: Leaf[] = [];
  let deepGroup: readonly string[] = [];

  for (let group = 0; group < groupCount; group += 1) {
    const parents = [
      `c${group % 6}`,
      `s${(group >> 1) % 4}`,
      `t${(group >> 2) % 3}`,
      `u${(group >> 3) % 2}`,
    ].slice(0, group % 5);
    const path = [...parents, `g${group}`];

    if (path.length === 5 && deepGroup.length === 0) {
      deepGroup = path;
    }

    for (let leaf = 0; leaf < 32; leaf += 1) {
      leaves.push({ hasDefault: leaves.length % 7 === 0, path: [...path, `leaf${leaf}`] });
    }
  }

  return createContractCase(leaves, deepGroup);
}

const LARGE_CONTRACTS = [150, 190, 240, 300, 380];
const GLOBAL_LEAVES = 160;

/**
 * A package with one contract per module, most of them under 50 leaves and a
 * few of 150 to 380, and a global contract. A module sets some values of its
 * contract, and writes a global and a partial theme of it, and one module writes
 * more themes over every tenth contract. With
 * `refersToGlobal`, every leaf takes its default from a leaf of the global contract.
 */
export function createPackageCase(contractCount: number, refersToGlobal: boolean): GeneratedCase {
  const library = new Map<string, string>();
  const globalLeaves = Array.from({ length: GLOBAL_LEAVES }, (_, index) => ({
    hasDefault: false,
    path: [`g${index}`],
  }));
  library.set(
    "global.ts",
    [
      'import { createTheme, createTokenContract } from "dx-styles";',
      "",
      `export const globalTokens = createTokenContract(${shapeOf(globalLeaves)}, { prefix: "acme" });`,
      `export const globalTheme = createTheme(globalTokens, ${valuesOf(globalLeaves)});`,
      "",
    ].join("\n"),
  );

  const index = ['export { globalTokens } from "./global";'];
  const themes = [
    'import { assignVars, createTheme, type ContractShape, type ContractValues, type TokenContract } from "dx-styles";',
  ];
  const calls: string[] = [HELPER];
  const app = [
    'import { assignVars, type PartialValuesOf } from "dx-styles";',
    'import * as kit from "acme-kit";',
    "",
  ];
  let leafCount = GLOBAL_LEAVES;

  for (let contract = 0; contract < contractCount; contract += 1) {
    const size =
      contract % 17 === 8
        ? LARGE_CONTRACTS[Math.floor(contract / 17) % LARGE_CONTRACTS.length]
        : 8 + ((contract * 13) % 42);
    const leaves = Array.from({ length: size }, (_, leaf) => ({
      hasDefault: refersToGlobal || leaf % 7 === 0,
      path: [`c${contract}Token${leaf}`],
    }));
    const name = `c${contract}Tokens`;
    const shape = shapeOf(
      leaves,
      refersToGlobal
        ? (_leaf, leaf) => `globalTokens.g${(contract * 7 + leaf) % GLOBAL_LEAVES}`
        : pixels,
    );

    leafCount += size;
    library.set(
      `c${contract}.ts`,
      [
        'import { assignVars, createGlobalTheme, createTheme, createTokenContract } from "dx-styles";',
        ...(refersToGlobal ? ['import { globalTokens } from "./global";'] : []),
        "",
        `export const ${name} = createTokenContract(${shape}, { prefix: "acme-c${contract}" });`,
        `export const c${contract}Dark = assignVars(${name}, ${valuesOf(leaves.slice(0, 3))});`,
        `export const c${contract}Theme = createTheme(${name}, ${valuesOf(leaves.slice(0, 3))}, { name: "acme-c${contract}", partial: true });`,
        `export const c${contract}Defaults: typeof ${name} = createGlobalTheme(".acme-c${contract}-root", ${name}, ${valuesOf(leaves)});`,
        "",
      ].join("\n"),
    );
    index.push(
      `export { ${name}, c${contract}Dark, c${contract}Defaults, c${contract}Theme } from "./c${contract}";`,
    );
    themes.push(`import { ${name} } from "./c${contract}";`);
    calls.push(
      `export const compact${contract} = assignVars(${name}, ${valuesOf(leaves.slice(0, 2))});`,
    );

    if (contract % 10 === 0) {
      calls.push(
        `export const full${contract} = createTheme(${name}, ${valuesOf(leaves)});`,
        `export const throughHelper${contract} = helper(${name}, ${valuesOf(leaves)});`,
      );
      if (!refersToGlobal) {
        calls.push(
          `export const short${contract} = createTheme(${name}, ${valuesOf(withoutDefaults(leaves))});`,
        );
      }
    }

    if (contract % 5 === 0) {
      app.push(
        `export const app${contract} = assignVars(kit.${name}, ${valuesOf(leaves.slice(0, 2))});`,
        `export const leaf${contract}: string = kit.${name}.c${contract}Token0;`,
      );
    }
  }

  calls.push(
    "// @ts-expect-error an unknown key",
    'export const unknownKey = assignVars(c0Tokens, { c0TokenUnknown: "x" });',
  );
  library.set("themes.ts", `${[...themes, "", ...calls].join("\n")}\n`);
  index.push('export * from "./themes";');
  library.set("index.ts", `${index.join("\n")}\n`);
  app.push('export const palette: PartialValuesOf<typeof kit.c1Tokens> = { c1Token0: "1px" };');

  return { app: `${app.join("\n")}\n`, leafCount, library };
}

const STATES = 50;
const PARTS = 10;

/**
 * A package with one block of ten parts per module, over one vocabulary of 50
 * states. A part lists four of them, and its module uses the selector of one in a
 * style. The application does so for every fifth block.
 */
export function createBlocksCase(blockCount: number): GeneratedCase {
  const stateEntry = (state: number) =>
    [
      '["a", "b", "c"]',
      `{ attribute: "aria-s${state}", value: "true" }`,
      `{ attribute: "data-s${state}" }`,
      `{ attribute: "aria-s${state}", values: ["a", "b"] }`,
      "true",
    ][state % 5];
  const library = new Map([
    [
      "states.ts",
      [
        'import type { StateVocabulary } from "dx-styles";',
        "",
        "export const states = {",
        ...Array.from({ length: STATES }, (_, state) => `  state${state}: ${stateEntry(state)},`),
        "} as const satisfies StateVocabulary;",
        "",
      ].join("\n"),
    ],
  ]);
  const index = ['export { states } from "./states";'];
  const app = ['import { css } from "dx-styles";', 'import * as kit from "acme-kit";', ""];

  for (let block = 0; block < blockCount; block += 1) {
    const parts = Array.from({ length: PARTS }, (_, part) => ({
      key: part === 0 ? "root" : `part${part}`,
      states: [0, 6, 12, 18].map((step) => (block * 7 + part * 11 + step) % STATES),
    }));
    const usesOf = (blockSource: string) =>
      parts
        .map(({ key, states: [, state] }) => {
          const choice = state % 5 === 0 || state % 5 === 3 ? ".any" : "";
          return `  [${blockSource}.${key}.is.state${state}${choice}]: { order: "${state}" },`;
        })
        .join("\n");

    library.set(
      `b${block}.ts`,
      [
        'import { css, defineParts } from "dx-styles";',
        'import { states } from "./states";',
        "",
        `export const block${block} = defineParts("acme-b${block}", {`,
        ...parts.map(
          ({ key, states }) =>
            `  ${key}: { states: [${states.map((state) => `"state${state}"`).join(", ")}] },`,
        ),
        "}, { states });",
        `export const style${block} = css({\n${usesOf(`block${block}`)}\n});`,
        "",
      ].join("\n"),
    );
    index.push(`export { block${block} } from "./b${block}";`);

    if (block % 5 === 0) {
      app.push(`export const style${block} = css({\n${usesOf(`kit.block${block}`)}\n});`);
    }
  }

  library.set("index.ts", `${index.join("\n")}\n`);
  app.push("// @ts-expect-error a state that the part does not list", "kit.block0.root.is.state1;");

  return { app: `${app.join("\n")}\n`, leafCount: blockCount * PARTS, library };
}

/**
 * The package of blocks, with an extension of each in a module of its own, which puts
 * states of both on two parts of the block and adds a part. The module uses three of
 * their selectors in a style, and the application does so for every fifth extension.
 */
export function createExtensionsCase(blockCount: number): GeneratedCase {
  const blocks = createBlocksCase(blockCount);
  const library = new Map(blocks.library);
  const index = [library.get("index.ts") ?? ""];
  const app = [blocks.app];

  for (let block = 0; block < blockCount; block += 1) {
    const listed = `state${(block * 7 + 1) % STATES}`;
    const styleOf = (extension: string) =>
      [
        `export const extensionStyle${block} = css({`,
        `  [${extension}.root.is.busy]: { order: "1" },`,
        `  [${extension}.part1.not.tone.any]: { order: "2" },`,
        `  [${extension}.badge.when.busy + " &"]: { order: "3" },`,
        "});",
        "",
      ].join("\n");

    library.set(
      `e${block}.ts`,
      [
        'import { css, extendParts } from "dx-styles";',
        `import { block${block} } from "./b${block}";`,
        "",
        `export const extension${block} = extendParts(block${block}, {`,
        `  root: { states: ["${listed}", "busy"] },`,
        `  part1: { states: ["${listed}", "tone"] },`,
        `  badge: { states: ["${listed}", "busy"] },`,
        '}, { states: { busy: { value: "true" }, tone: ["calm", "loud"] } });',
        styleOf(`extension${block}`),
      ].join("\n"),
    );
    index.push(`export { extension${block} } from "./e${block}";\n`);

    if (block % 5 === 0) {
      app.push(styleOf(`kit.extension${block}`));
    }
  }

  library.set("index.ts", index.join(""));
  app.push(
    "// @ts-expect-error a state that neither the block nor the extension puts on the part",
    "kit.extension0.root.is.tone;",
    "",
  );

  return { app: app.join("\n"), leafCount: blocks.leafCount + blockCount, library };
}
