import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

import { disposeEvalBroker, transform, TransformCacheCollection } from "@wyw-in-js/transform";

import { preevalCreateTheme, preevalCreateTokenContract } from "../preeval-runtime";
import { parseVarRef } from "../src/contract-core";
import * as root from "../src/index";
import type { ContractShape } from "../src/index";
import * as testSupport from "../src/test-support";

/**
 * Runs the shared naming vectors of `test/naming-vectors.json`.
 *
 * Name cases: every path that builds a token contract (the WyW processor, the
 * preeval runtime, `dx-styles` and `dx-styles/test-support`) gives the recorded
 * name, or throws where the case records an error.
 *
 * Default cases: a leaf `bg` of a contract with the prefix `acme` and the
 * recorded `$default` gives the recorded reference, or an error, on every path.
 *
 * Reference cases: `parseVarRef` gives the recorded name and fallback, or
 * `null`; the 1.x helpers still read leaves as 1.7.1 did (the `v1_7_1` columns).
 *
 * The processor path needs the compiled processors: run `bun run build:wyw` first.
 */

interface ReferenceCase {
  readonly input: string;
  readonly line: string;
  readonly parseVarRef: ReturnType<typeof parseVarRef>;
  readonly v1_7_1: {
    readonly flattenContractAssignments: null | string;
    readonly VAR_REFERENCE: null | string;
  };
}

type ContractOptions = Readonly<Record<string, unknown>> & { readonly prefix: string };

interface NameCase {
  /** A part of the error's message. */
  readonly error?: string;
  readonly line: string;
  readonly name?: string;
  /** Options next to `prefix`. */
  readonly options?: Readonly<Record<string, unknown>>;
  readonly path?: readonly string[];
  readonly prefix: string;
  readonly shape: ContractShape;
  readonly throws?: true;
}

interface DefaultCase {
  readonly default: unknown;
  readonly error?: string;
  readonly line: string;
  readonly reference?: string;
}

interface NamingVectors {
  readonly defaults: readonly DefaultCase[];
  readonly names: readonly NameCase[];
  readonly references: readonly ReferenceCase[];
  readonly version: number;
}

type BuildContract = (shape: ContractShape, options: ContractOptions) => unknown;

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const vectors = JSON.parse(
  readFileSync(join(projectRoot, "test", "naming-vectors.json"), "utf8"),
) as NamingVectors;

function readLeaf(contract: unknown, path: readonly string[]): unknown {
  return path.reduce<unknown>((value, key) => {
    if (typeof value !== "object" || value === null) {
      return undefined;
    }

    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor === undefined ? undefined : (descriptor.value as unknown);
  }, contract);
}

function optionsOf(nameCase: NameCase): ContractOptions {
  return { ...nameCase.options, prefix: nameCase.prefix };
}

function describeCase(nameCase: NameCase): string {
  return `${JSON.stringify(optionsOf(nameCase))} ${JSON.stringify(nameCase.shape)} at ${nameCase.path?.join(".") ?? "the call"}`;
}

/** The part of the message that a case expects; "" for a case that only records that it throws, null for none. */
function expectedError(vector: { readonly error?: string; readonly throws?: true }): null | string {
  return vector.error ?? (vector.throws === true ? "" : null);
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

function resolveImport(specifier: string, importer: string): Promise<null | string> {
  try {
    return Promise.resolve(createRequire(importer).resolve(specifier));
  } catch {
    return Promise.resolve(null);
  }
}

async function transformModule(source: string, fileName: string) {
  const cache = new TransformCacheCollection();

  try {
    return await transform(
      {
        cache,
        options: {
          filename: join(projectRoot, ".tmp", "naming-vectors", fileName),
          root: projectRoot,
          pluginOptions: {
            configFile: false,
            displayName: true,
            features: { happyDOM: false },
            importOverrides: { "./preeval-runtime.js": { unknown: "allow" } },
            outputMetadata: false,
            processors: { dxStyles: { minifyClassNames: false } },
          },
        },
      },
      source,
      resolveImport,
    );
  } finally {
    disposeEvalBroker(cache);
  }
}

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }

  throw new Error("Expected the promise to reject.");
}

/** The contract literal that the processor writes in place of `createTokenContract()`. */
async function buildWithProcessor(
  shape: unknown,
  options: ContractOptions,
  fileName: string,
): Promise<unknown> {
  const result = await transformModule(
    [
      'import { createTokenContract } from "dx-styles";',
      `export const tokens = createTokenContract(${toSource(shape)}, ${toSource(options)});`,
    ].join("\n"),
    fileName,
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

  return parseVarRef(leaf)?.name ?? leaf;
}

const runtimePaths: readonly (readonly [string, BuildContract])[] = [
  ["preeval runtime", (shape, options) => preevalCreateTokenContract(shape, options)],
  ["dx-styles", (shape, options) => root.createTokenContract(shape, options)],
  ["dx-styles/test-support", (shape, options) => testSupport.createTokenContract(shape, options)],
];

describe("naming vectors", () => {
  it("hold cases of both release lines", () => {
    expect(vectors.version).toBe(1);
    expect(vectors.references.filter((entry) => entry.line === "1.x").length).toBeGreaterThan(30);
    expect(vectors.names.filter((entry) => entry.line === "1.x").length).toBeGreaterThan(20);
    expect(vectors.names.filter((entry) => entry.line === "2.0").length).toBeGreaterThan(50);
    expect(vectors.defaults.length).toBeGreaterThan(20);
  });
});

describe("contract names", () => {
  for (const [pathName, build] of runtimePaths) {
    it(`come out of ${pathName} as recorded`, () => {
      for (const nameCase of vectors.names) {
        const options = optionsOf(nameCase);
        const error = expectedError(nameCase);

        if (error !== null) {
          expect(() => build(nameCase.shape, options), describeCase(nameCase)).toThrow(error);
          continue;
        }

        expect(
          readName(readLeaf(build(nameCase.shape, options), nameCase.path ?? [])),
          describeCase(nameCase),
        ).toBe(nameCase.name);
      }
    });

    it(`carry the defaults out of ${pathName} as recorded`, () => {
      for (const defaultCase of vectors.defaults) {
        const run = () =>
          build({ bg: { $default: defaultCase.default } } as unknown as ContractShape, {
            prefix: "acme",
          });

        if (defaultCase.error === undefined) {
          expect(run(), JSON.stringify(defaultCase)).toEqual({ bg: defaultCase.reference });
        } else {
          expect(run, JSON.stringify(defaultCase)).toThrow(defaultCase.error);
        }
      }
    });
  }

  it("come out of the WyW processor as recorded", async () => {
    for (const [index, nameCase] of vectors.names.entries()) {
      const build = buildWithProcessor(nameCase.shape, optionsOf(nameCase), `name-${index}.ts`);
      const expected = expectedError(nameCase);

      if (expected !== null) {
        const error = await rejectionOf(build);
        expect(error, describeCase(nameCase)).toBeInstanceOf(Error);
        expect((error as Error).message, describeCase(nameCase)).toContain(expected);
        continue;
      }

      expect(readName(readLeaf(await build, nameCase.path ?? [])), describeCase(nameCase)).toBe(
        nameCase.name,
      );
    }
  }, 120_000);

  it("carry the defaults out of the WyW processor as recorded", async () => {
    for (const [index, defaultCase] of vectors.defaults.entries()) {
      const build = buildWithProcessor(
        { bg: { $default: defaultCase.default } },
        { prefix: "acme" },
        `default-${index}.ts`,
      );

      if (defaultCase.error === undefined) {
        expect(await build, JSON.stringify(defaultCase)).toEqual({ bg: defaultCase.reference });
      } else {
        const error = await rejectionOf(build);
        expect((error as Error).message, JSON.stringify(defaultCase)).toContain(defaultCase.error);
      }
    }
  }, 120_000);
});

describe("parseVarRef", () => {
  it("reads every reference case as the grammar records it", () => {
    for (const referenceCase of vectors.references) {
      expect(parseVarRef(referenceCase.input), JSON.stringify(referenceCase.input)).toEqual(
        referenceCase.parseVarRef,
      );
    }
  });
});

describe("1.x helpers", () => {
  for (const [entryName, entry] of [
    ["dx-styles", root],
    ["dx-styles/test-support", testSupport],
  ] as const) {
    it(`assignVars of ${entryName} reads a leaf as 1.7.1 did`, () => {
      for (const referenceCase of vectors.references) {
        const expectedName = referenceCase.v1_7_1.flattenContractAssignments;

        expect(
          entry.assignVars({ k: referenceCase.input }, { k: "x" }),
          JSON.stringify(referenceCase.input),
        ).toEqual(expectedName === null ? {} : { [expectedName]: "x" });
      }
    });

    it(`varName of ${entryName} reads a handle as 1.7.1 did`, () => {
      for (const referenceCase of vectors.references) {
        const expectedName = referenceCase.v1_7_1.VAR_REFERENCE;
        const read = () => entry.varName(referenceCase.input);

        if (expectedName === null) {
          expect(read, JSON.stringify(referenceCase.input)).toThrow(
            "dx-styles varName() expects a createVar() handle",
          );
        } else {
          expect(read(), JSON.stringify(referenceCase.input)).toBe(expectedName);
        }
      }
    });
  }

  it("keeps the 1.7.1 example: a fallback is part of the assignVars key and fails varName", () => {
    expect(root.assignVars({ k: "var(--a, 4px)" }, { k: "x" })).toEqual({ "--a, 4px": "x" });
    expect(() => root.varName("var(--a, 4px)")).toThrow();
  });
});

describe("value errors", () => {
  const cases = [
    {
      build: 'Invalid contract leaf for "k".',
      contract: { k: "x" },
      runtimeAssignVars: {},
      runtimeCreateTheme: 'Missing contract leaf for "k".',
      values: { k: "1px" },
    },
    {
      build: 'Missing contract leaf for "k".',
      contract: { k: 5 },
      runtimeAssignVars: {},
      runtimeCreateTheme: 'Missing contract leaf for "k".',
      values: { k: "1px" },
    },
    {
      build: 'Invalid value for "k".',
      contract: { k: "var(--a)" },
      runtimeAssignVars: 'Invalid variable value for "k".',
      runtimeCreateTheme: 'Invalid variable value for "k".',
      values: { k: true },
    },
    {
      build: 'Invalid value for "g".',
      contract: { g: { k: "var(--a)" } },
      runtimeAssignVars: 'Invalid variable value for "g".',
      runtimeCreateTheme: 'Invalid variable value for "g".',
      values: { g: "1px" },
    },
  ] as const;

  type AnyCall = (contract: unknown, values: unknown) => unknown;

  for (const [index, entry] of cases.entries()) {
    const label = `${JSON.stringify(entry.contract)} with ${JSON.stringify(entry.values)}`;

    it(`keep the build text for ${label}`, async () => {
      expect(() => preevalCreateTheme(entry.contract, entry.values)).toThrow(entry.build);
      const error = await rejectionOf(
        transformModule(
          [
            'import { createTheme } from "dx-styles";',
            `export const theme = createTheme(${toSource(entry.contract)}, ${toSource(entry.values)});`,
          ].join("\n"),
          `value-error-${index}.ts`,
        ),
      );
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain(entry.build);
    });

    it(`keep the run-time texts for ${label}`, () => {
      for (const module of [root, testSupport]) {
        const createTheme = module.createTheme as AnyCall;
        const assignVars = module.assignVars as AnyCall;

        expect(() => createTheme(entry.contract, entry.values)).toThrow(entry.runtimeCreateTheme);

        if (typeof entry.runtimeAssignVars === "string") {
          expect(() => assignVars(entry.contract, entry.values)).toThrow(entry.runtimeAssignVars);
        } else {
          expect(assignVars(entry.contract, entry.values)).toEqual(entry.runtimeAssignVars);
        }
      }
    });
  }
});
