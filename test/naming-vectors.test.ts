import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

import { preevalCreateTheme, preevalCreateTokenContract } from "../preeval-runtime";
import * as root from "../src/index";
import type { ContractShape } from "../src/index";
import * as testSupport from "../src/test-support";
import { createRuntimeClassName } from "../style-primitives";
import { errorOf, projectRoot, transformStyles } from "./wyw-transform";

/**
 * Runs the `1.x` cases of the shared naming vectors, `test/naming-vectors.json`.
 * The file is the same, byte for byte, on `main` and on `release/1.x`.
 *
 * Reference cases: `parseVarRef` records what a reference is made of. The helpers of
 * 1.x read only its name and do not check the fallback, so they also give a name for
 * the references in `brokenFallbacks`. Every other string that the grammar rejects
 * keeps the result of 1.7.1, which the `v1_7_1` columns record. So the columns show
 * every result that changed since 1.7.1.
 *
 * Name cases: every path that builds a token contract (the WyW processor, the
 * preeval runtime, `dx-styles` and `dx-styles/test-support`) gives the recorded
 * name, or throws where the case records an error.
 *
 * The build cases need the compiled processors and `dist/`: run
 * `bun run build:wyw` and `bun run build:js` first.
 */

interface ReferenceCase {
  readonly input: string;
  readonly line: string;
  readonly parseVarRef: null | { readonly fallback?: string; readonly name: string };
  readonly v1_7_1: {
    /** What `assignVars` and `createTheme` of 1.7.1 read. */
    readonly flattenContractAssignments: null | string;
    /** What `varName` and `setVar` of 1.7.1 read. */
    readonly VAR_REFERENCE: null | string;
  };
}

interface NameCase {
  readonly line: string;
  readonly name?: string;
  readonly path: readonly string[];
  readonly prefix: string;
  readonly shape: ContractShape;
  readonly throws?: true;
}

interface NamingVectors {
  readonly names: readonly NameCase[];
  readonly references: readonly ReferenceCase[];
  readonly version: number;
}

type BuildContract = (shape: ContractShape, options: { readonly prefix: string }) => unknown;

const vectors = JSON.parse(
  readFileSync(join(projectRoot, "test", "naming-vectors.json"), "utf8"),
) as NamingVectors;
const references = vectors.references.filter((entry) => entry.line === "1.x");
const names = vectors.names.filter((entry) => entry.line === "1.x");

/** The references to `--a` that the grammar rejects only for their fallback. */
const brokenFallbacks: readonly string[] = [
  "var(--a, (b)",
  'var(--a, "b)',
  "var(--a, [)])",
  "var(--a, b; c)",
  "var(--a, b !important)",
];

/** The name of a reference, which 1.x reads without its fallback. */
function referenceName({ input, parseVarRef }: ReferenceCase): string | undefined {
  return brokenFallbacks.includes(input) ? "--a" : parseVarRef?.name;
}

/** The name that `assignVars` and `createTheme` read from a leaf, or `null`. */
function leafName(referenceCase: ReferenceCase): null | string {
  return referenceName(referenceCase) ?? referenceCase.v1_7_1.flattenContractAssignments;
}

/** The name that `varName` and `setVar` read from a handle, or `null` where they throw. */
function handleName(referenceCase: ReferenceCase): null | string {
  return referenceName(referenceCase) ?? referenceCase.v1_7_1.VAR_REFERENCE;
}

function handleError(input: string): string {
  return `dx-styles varName() expects a createVar() handle, received "${input}".`;
}

/** The published 1.7.1, loaded by a computed name so that its types stay out of this program. */
async function loadPublished(): Promise<typeof root> {
  const specifier: string = "dx-styles-1x";
  return (await import(specifier)) as typeof root;
}

function readLeaf(contract: unknown, path: readonly string[]): unknown {
  return path.reduce<unknown>((value, key) => {
    if (typeof value !== "object" || value === null) {
      return undefined;
    }

    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor === undefined ? undefined : (descriptor.value as unknown);
  }, contract);
}

function describeCase(nameCase: NameCase): string {
  return `${JSON.stringify(nameCase.prefix)} ${JSON.stringify(nameCase.shape)} at ${nameCase.path.join(".")}`;
}

/** Writes a value as JavaScript source, every key computed so that `__proto__` stays an own key. */
function toSource(value: unknown): string {
  if (typeof value === "object" && value !== null) {
    const entries = Object.keys(value).map(
      (key) => `[${JSON.stringify(key)}]: ${toSource((value as Record<string, unknown>)[key])}`,
    );
    return `{ ${entries.join(", ")} }`;
  }

  return JSON.stringify(value);
}

function transformModule(lines: readonly string[], fileName: string) {
  return transformStyles(
    lines.join("\n"),
    join(projectRoot, ".tmp", "naming-vectors", fileName),
    "none",
  );
}

/** The contract literal that the processor writes in place of `createTokenContract()`. */
async function buildWithProcessor(nameCase: NameCase, index: number): Promise<unknown> {
  const result = await transformModule(
    [
      'import { createTokenContract } from "dx-styles";',
      `export const tokens = createTokenContract(${toSource(nameCase.shape)}, { prefix: ${JSON.stringify(nameCase.prefix)} });`,
    ],
    `name-${index}.ts`,
  );
  const code = result.code.replace(/^export const tokens = /u, "contract = ");
  const context: { contract?: unknown } = {};
  runInNewContext(code, context);
  return context.contract;
}

function readName(leaf: unknown): unknown {
  if (typeof leaf !== "string") {
    return leaf;
  }

  return /^var\((.*)\)$/su.exec(leaf)?.[1] ?? leaf;
}

const runtimePaths: readonly (readonly [string, BuildContract])[] = [
  ["preeval runtime", (shape, options) => preevalCreateTokenContract(shape, options)],
  ["dx-styles", (shape, options) => root.createTokenContract(shape, options)],
  ["dx-styles/test-support", (shape, options) => testSupport.createTokenContract(shape, options)],
];

describe("naming vectors", () => {
  it("hold 1.x reference and name cases", () => {
    expect(vectors.version).toBe(1);
    expect(references.length).toBeGreaterThan(30);
    expect(names.length).toBeGreaterThan(20);
  });

  it("record what the published 1.7.1 reads", async () => {
    const published = await loadPublished();

    for (const { input, v1_7_1 } of references) {
      const leaf = v1_7_1.flattenContractAssignments;
      expect(published.assignVars({ k: input }, { k: "x" }), JSON.stringify(input)).toEqual(
        leaf === null ? {} : { [leaf]: "x" },
      );

      const read = () => published.varName(input);
      if (v1_7_1.VAR_REFERENCE === null) {
        expect(read, JSON.stringify(input)).toThrow(handleError(input));
      } else {
        expect(read(), JSON.stringify(input)).toBe(v1_7_1.VAR_REFERENCE);
      }
    }
  });
});

describe("contract names", () => {
  for (const [pathName, build] of runtimePaths) {
    it(`come out of ${pathName} as recorded`, () => {
      for (const nameCase of names) {
        const options = { prefix: nameCase.prefix };

        if (nameCase.throws === true) {
          expect(() => build(nameCase.shape, options), describeCase(nameCase)).toThrow();
          continue;
        }

        expect(
          readName(readLeaf(build(nameCase.shape, options), nameCase.path)),
          describeCase(nameCase),
        ).toBe(nameCase.name);
      }
    });
  }

  it("come out of the WyW processor as recorded", async () => {
    for (const [index, nameCase] of names.entries()) {
      if (nameCase.throws === true) {
        await errorOf(() => buildWithProcessor(nameCase, index));
        continue;
      }

      expect(
        readName(readLeaf(await buildWithProcessor(nameCase, index), nameCase.path)),
        describeCase(nameCase),
      ).toBe(nameCase.name);
    }
  }, 60_000);
});

describe("references", () => {
  it("hold the broken fallbacks, which the grammar rejects", () => {
    for (const input of brokenFallbacks) {
      expect(references.find((entry) => entry.input === input)?.parseVarRef, input).toBeNull();
    }
  });

  for (const [entryName, entry] of [
    ["dx-styles", root],
    ["dx-styles/test-support", testSupport],
  ] as const) {
    it(`give assignVars of ${entryName} the property it sets`, () => {
      for (const referenceCase of references) {
        const name = leafName(referenceCase);

        expect(
          entry.assignVars({ k: referenceCase.input }, { k: "x" }),
          JSON.stringify(referenceCase.input),
        ).toEqual(name === null ? {} : { [name]: "x" });
      }
    });

    it(`give createTheme of ${entryName} the property it sets`, () => {
      for (const referenceCase of references) {
        const name = leafName(referenceCase);
        const create = () => entry.createTheme({ k: referenceCase.input }, { k: "x" });

        if (name === null) {
          expect(create, JSON.stringify(referenceCase.input)).toThrow(
            'Missing contract leaf for "k".',
          );
        } else {
          // The run-time class name is a hash of the assignments, so equal
          // class names mean equal property names.
          expect(create(), JSON.stringify(referenceCase.input)).toBe(
            createRuntimeClassName("dxt", { [name]: "x" }),
          );
        }
      }
    });
  }

  it("give varName and setVar the property they name", () => {
    for (const referenceCase of references) {
      const { input } = referenceCase;
      const name = handleName(referenceCase);

      if (name === null) {
        expect(() => root.varName(input), JSON.stringify(input)).toThrow(handleError(input));
        expect(() => root.setVar(input, "x"), JSON.stringify(input)).toThrow(handleError(input));
      } else {
        expect(root.varName(input), JSON.stringify(input)).toBe(name);
        expect(root.setVar(input, "x"), JSON.stringify(input)).toEqual({ [name]: "x" });
      }
    }
  });

  it("are read by varName from the string form of a value that is not a string", async () => {
    const published = await loadPublished();

    for (const varName of [root.varName, published.varName] as ((handle: unknown) => string)[]) {
      expect(varName({ toString: () => "var(--a)" })).toBe("--a");
      expect(() => varName(undefined)).toThrow(handleError("undefined"));
    }
  });

  it("give preevalCreateTheme the property it sets", () => {
    for (const referenceCase of references) {
      const name = leafName(referenceCase);
      const create = () => preevalCreateTheme({ k: referenceCase.input }, { k: "x" });

      if (name === null) {
        expect(create, JSON.stringify(referenceCase.input)).toThrow(
          'Invalid contract leaf for "k".',
        );
      } else {
        expect(create().__dxStyles.assignments, JSON.stringify(referenceCase.input)).toEqual({
          [name]: "x",
        });
      }
    }
  });

  it("give the calls inside css() the property they name in the build", async () => {
    const lines = [
      'import { assignVars, css, setVar, varName } from "dx-styles";',
      "const attempt = (read) => {",
      "  try {",
      "    return read();",
      "  } catch (error) {",
      '    return { "--error": JSON.stringify(error.message) };',
      "  }",
      "};",
    ];

    for (const [index, { input }] of references.entries()) {
      const source = JSON.stringify(input);
      lines.push(
        `export const assign${index} = css({ top: "0" }, assignVars({ k: ${source} }, { k: "x" }));`,
        `export const set${index} = css(attempt(() => setVar(${source}, "x")));`,
        `export const name${index} = css(attempt(() => ({ [varName(${source})]: "x" })));`,
      );
    }

    const { cssText } = await transformModule(lines, "calls.ts");
    // One rule per call, `.<name>_<hash> {<declarations>}`, with a blank line between.
    const bodies = new Map(
      cssText.split("\n\n").map((rule) => {
        const match = /^\.([a-z]+\d+)_\w+ \{(.*)\}$/su.exec(rule);
        return [match?.[1], match?.[2]];
      }),
    );

    for (const [index, referenceCase] of references.entries()) {
      const { input } = referenceCase;
      const label = JSON.stringify(input);
      const leaf = leafName(referenceCase);
      const handle = handleName(referenceCase);
      const read =
        handle === null ? `--error:${JSON.stringify(handleError(input))};` : `${handle}:x;`;

      expect(bodies.get(`assign${index}`), label).toBe(
        leaf === null ? "top:0;" : `top:0;${leaf}:x;`,
      );
      expect(bodies.get(`set${index}`), label).toBe(read);
      expect(bodies.get(`name${index}`), label).toBe(read);
    }
  }, 60_000);

  it("give the createTheme processor the property it sets", async () => {
    for (const [index, referenceCase] of references.entries()) {
      const label = JSON.stringify(referenceCase.input);
      const name = leafName(referenceCase);
      const build = () =>
        transformModule(
          [
            'import { createTheme } from "dx-styles";',
            `export const theme = createTheme({ k: ${label} }, { k: "x" });`,
          ],
          `theme-${index}.ts`,
        );

      if (name === null) {
        expect(await errorOf(build), label).toContain('Invalid contract leaf for "k".');
      } else {
        const { cssText } = await build();
        expect(/^\.theme_\w+ \{(.*)\}$/su.exec(cssText.trim())?.[1], label).toBe(`${name}:x;`);
      }
    }
  }, 60_000);
});
