import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";

import { branchCopy, listFiles } from "./kit-builds.ts";
import { expectMarkedErrors } from "./marked-errors.ts";
import { listPackedFiles } from "./packed-package.ts";
import { runTypeScript, type TypeScriptVersion } from "./typescript-versions.ts";

/**
 * Regression tests for https://github.com/dx-styles/dx-styles/issues/49.
 *
 * A consumer installs the built package and type-checks against its published
 * declarations in `dist/`. Under `node16` and `nodenext` module resolution an
 * ESM declaration file has to name its relative imports with a file extension;
 * when it does not, the imports stay unresolved and the public types re-exported
 * through them silently become `any` behind `skipLibCheck`.
 *
 * Run `bun run build:types` first: the tests read the declarations it emits.
 */

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

// The reproduction of the report: `@ts-expect-error` is only used when
// `StyleHandle` is a real type that `NotAny` does not accept.
const STYLE_HANDLE_PROBE = `import { type StyleHandle } from "dx-styles";

class NotAny {
  private readonly brand = 0;
}
// @ts-expect-error
export const probe: NotAny = null as unknown as StyleHandle;
`;

const PUBLIC_ENTRIES = `${STYLE_HANDLE_PROBE}
export { cx } from "dx-styles";
export { checkCascade } from "dx-styles/diagnostics";
export { collectStylingManifest, type StylingManifest } from "dx-styles/manifest";
export { createRuntimeRecipe } from "dx-styles/runtime";
export { css } from "dx-styles/test-support";
`;

const SAME =
  "type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;";

// The types of token contracts and parts, which a module and its replacement for tests name alike.
const CONTRACT_TYPES = `import type * as root from "dx-styles";
import type * as testSupport from "dx-styles/test-support";

${SAME}
interface Shape {
  readonly bg: null;
  readonly gap: { readonly $default: "4px" };
}
type Contract = root.TokenContract<Shape>;
interface States {
  readonly open: true;
  readonly side: readonly ["top", "bottom"];
}
interface Specs {
  readonly root: { readonly states: readonly ["open", "side"] };
}
export const same: [
  Same<root.AnyPart, testSupport.AnyPart>,
  Same<root.ContractLeaf, testSupport.ContractLeaf>,
  Same<root.ContractObject, testSupport.ContractObject>,
  Same<root.ContractShape, testSupport.ContractShape>,
  Same<root.ContractValues<Shape>, testSupport.ContractValues<Shape>>,
  Same<root.CssEmptyValue, testSupport.CssEmptyValue>,
  Same<root.CssValue, testSupport.CssValue>,
  Same<root.CssVar, testSupport.CssVar>,
  Same<root.GlobalThemeOptions, testSupport.GlobalThemeOptions>,
  Same<root.PartialContractValues<Shape>, testSupport.PartialContractValues<Shape>>,
  Same<root.PartialThemeValuesOf<Contract>, testSupport.PartialThemeValuesOf<Contract>>,
  Same<root.PartialValuesOf<Contract>, testSupport.PartialValuesOf<Contract>>,
  Same<root.Stability, testSupport.Stability>,
  Same<root.ThemeAtRules, testSupport.ThemeAtRules>,
  Same<root.ThemeExtra, testSupport.ThemeExtra>,
  Same<root.ThemeOptions, testSupport.ThemeOptions>,
  Same<root.ThemeProperties, testSupport.ThemeProperties>,
  Same<root.ThemeValuesOf<Contract>, testSupport.ThemeValuesOf<Contract>>,
  Same<Contract, testSupport.TokenContract<Shape>>,
  Same<root.TokenContractOptions, testSupport.TokenContractOptions>,
  Same<root.VarAssignments, testSupport.VarAssignments>,
  Same<root.Block<"acme", States, Specs>, testSupport.Block<"acme", States, Specs>>,
  Same<root.BlockMeta<"acme", States, Specs>, testSupport.BlockMeta<"acme", States, Specs>>,
  Same<root.Part<States, "open">, testSupport.Part<States, "open">>,
  Same<root.PartSpec, testSupport.PartSpec>,
  Same<root.PartSpecs, testSupport.PartSpecs>,
  Same<root.StateEntry, testSupport.StateEntry>,
  Same<root.StateSelectors<States, "side">, testSupport.StateSelectors<States, "side">>,
  Same<root.StateVocabulary, testSupport.StateVocabulary>,
  Same<
    root.Extension<root.Block<"acme", States, Specs>, Specs, States>,
    testSupport.Extension<testSupport.Block<"acme", States, Specs>, Specs, States>
  >,
  Same<root.ExtensionMeta<"acme">, testSupport.ExtensionMeta<"acme">>,
  Same<typeof root.defineParts, typeof testSupport.defineParts>,
  Same<typeof root.extendParts, typeof testSupport.extendParts>,
  Same<typeof root.createGlobalTheme, typeof testSupport.createGlobalTheme>,
  Same<typeof root.createTheme, typeof testSupport.createTheme>,
  Same<typeof root.createTokenContract, typeof testSupport.createTokenContract>,
  Same<typeof root.assignVars, typeof testSupport.assignVars>,
  Same<typeof root.fallbackVar, typeof testSupport.fallbackVar>,
  Same<typeof root.parseVarRef, typeof testSupport.parseVarRef>,
  Same<typeof root.recipe, typeof testSupport.recipe>,
  Same<typeof root.slotRecipe, typeof testSupport.slotRecipe>,
  Same<typeof root.splitRecipeProps, typeof testSupport.splitRecipeProps>,
  Same<typeof root.splitSlotRecipeProps, typeof testSupport.splitSlotRecipeProps>,
  Same<typeof root.createRecipeStyleHandles, typeof testSupport.createRecipeStyleHandles>,
  Same<typeof root.createSlotRecipeStyleHandles, typeof testSupport.createSlotRecipeStyleHandles>,
  Same<typeof root.variantAttributes, typeof testSupport.variantAttributes>,
  Same<root.VariantAttributes<{ size: "sm" }>, testSupport.VariantAttributes<{ size: "sm" }>>,
] = [
  true, true, true, true, true, true, true, true, true, true, true,
  true, true, true, true, true, true, true, true, true,
  true, true, true, true, true, true, true, true, true,
  true, true, true, true, true, true, true, true, true,
  true, true, true, true, true, true, true, true, true,
];
`;

// A caller of `checkCascade()` whose default branch still compiles when a later minor adds a kind.
const CASCADE_CHECK = `import type { CascadeProblem, CascadeReport, CheckCascadeOptions } from "dx-styles";
import { checkCascade } from "dx-styles/diagnostics";
import type * as diagnostics from "dx-styles/diagnostics";
import type * as testSupport from "dx-styles/test-support";

${SAME}
export const same: [
  Same<CascadeProblem, diagnostics.CascadeProblem>,
  Same<CascadeReport, diagnostics.CascadeReport>,
  Same<CheckCascadeOptions, diagnostics.CheckCascadeOptions>,
  Same<CascadeProblem, testSupport.CascadeProblem>,
  Same<CascadeReport, testSupport.CascadeReport>,
  Same<CheckCascadeOptions, testSupport.CheckCascadeOptions>,
  Same<CheckCascadeOptions["root"], Document | ShadowRoot | undefined>,
] = [true, true, true, true, true, true, true];

const options: CheckCascadeOptions = {
  anchors: { after: ["theme", "base"], before: ["components", "utilities"] } as const,
  layer: "acme",
  output: "return",
};
const report: CascadeReport = checkCascade(options);
export const statements: (string | null)[] = [];
export const messages: string[] = [];

for (const problem of report.problems) {
  const { message } = problem;
  switch (problem.kind) {
    case "layer-order":
      statements.push(problem.statement);
      break;
    case "layer-missing":
    case "unlayered-reset":
      break;
    default:
      messages.push(message);
  }
}

// @ts-expect-error
report.problems.push(report.problems[0]);
// @ts-expect-error
checkCascade({ layer: "acme", sublayers: ["components"] });
// @ts-expect-error
checkCascade({ anchors: { afer: ["base"] }, layer: "acme" });
// @ts-expect-error
checkCascade({ layer: "acme", output: "warn" });
// @ts-expect-error
checkCascade({ layer: "acme", root: document.body });
`;

let consumerRoot = "";

beforeAll(async () => {
  expect(existsSync(join(projectRoot, "dist", "index.d.ts"))).toBe(true);

  const tempRootBase = join(projectRoot, ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  consumerRoot = await mkdtemp(join(tempRootBase, "declarations-consumer-"));

  await writeFile(
    join(consumerRoot, "package.json"),
    JSON.stringify({
      name: "dx-styles-declarations-consumer",
      private: true,
      type: "module",
    }),
  );
  await mkdir(join(consumerRoot, "node_modules"), { recursive: true });
  await symlink(
    projectRoot,
    join(consumerRoot, "node_modules", "dx-styles"),
    "junction",
  );
});

afterAll(async () => {
  if (consumerRoot !== "") {
    await rm(consumerRoot, { force: true, recursive: true });
  }
});

async function typeCheckConsumer(
  source: string,
  tsconfigOptions: Record<string, unknown>,
) {
  const fileName = join(consumerRoot, "index.ts");
  await writeFile(fileName, source);

  const { errors, options } = ts.convertCompilerOptionsFromJson(
    {
      lib: ["ES2022", "DOM"],
      noEmit: true,
      strict: true,
      types: [],
      ...tsconfigOptions,
    },
    consumerRoot,
  );
  expect(errors).toEqual([]);

  const program = ts.createProgram([fileName], options);

  return ts.formatDiagnostics(ts.getPreEmitDiagnostics(program), {
    getCanonicalFileName: (name) => name,
    getCurrentDirectory: () => consumerRoot,
    getNewLine: () => "\n",
  });
}

describe("published declarations", () => {
  it("keep StyleHandle a real type under nodenext with skipLibCheck", async () => {
    expect(
      await typeCheckConsumer(STYLE_HANDLE_PROBE, {
        module: "nodenext",
        skipLibCheck: true,
      }),
    ).toBe("");
  });

  it("keep StyleHandle a real type under node16 with skipLibCheck", async () => {
    expect(
      await typeCheckConsumer(STYLE_HANDLE_PROBE, {
        module: "node16",
        skipLibCheck: true,
      }),
    ).toBe("");
  });

  it("resolve every relative import of the public entries under nodenext", async () => {
    expect(
      await typeCheckConsumer(PUBLIC_ENTRIES, {
        module: "nodenext",
        skipLibCheck: false,
      }),
    ).toBe("");
  });

  // A build config or a Node script imports dx-styles and has no DOM types.
  it("resolve in a program without the DOM library", async () => {
    expect(
      await typeCheckConsumer(PUBLIC_ENTRIES, {
        lib: ["ES2022"],
        module: "nodenext",
        skipLibCheck: false,
      }),
    ).toBe("");
  });

  it("keep StyleHandle a real type under bundler resolution", async () => {
    expect(
      await typeCheckConsumer(STYLE_HANDLE_PROBE, {
        module: "esnext",
        moduleResolution: "bundler",
        skipLibCheck: true,
      }),
    ).toBe("");
  });

  it("type the call of the cascade check and its report", async () => {
    for (const options of [{ module: "nodenext" }, { module: "esnext", moduleResolution: "bundler" }]) {
      expect(await typeCheckConsumer(CASCADE_CHECK, { ...options, skipLibCheck: false })).toBe("");
    }
  });

  it("name the types of token contracts, parts and recipes alike in the root entry and in test-support", async () => {
    for (const lib of [["ES2022", "DOM"], ["ES2022"]]) {
      expect(
        await typeCheckConsumer(CONTRACT_TYPES, { lib, module: "nodenext", skipLibCheck: false }),
      ).toBe("");
    }
  });

  // WyW's own declarations may need types that a consumer does not have, such as `@types/node`.
  it("import no declaration of WyW from the public entries", async () => {
    const declarations = listPackedFiles(projectRoot).filter(
      (file) => file.endsWith(".d.ts") && file.startsWith("dist/"),
    );
    expect(declarations).toContain("dist/index.d.ts");

    const importing: string[] = [];
    for (const file of declarations) {
      const text = await readFile(join(projectRoot, file), "utf8");
      if (/(?:from\s*|import\s*\(?\s*)["']@wyw-in-js\//u.test(text)) {
        importing.push(file);
      }
    }

    expect(importing).toEqual([]);
  });

  it("ship no module or global augmentation in any packed declaration file", async () => {
    const declarations = listPackedFiles(projectRoot).filter(
      (file) =>
        file.endsWith(".d.ts") && (file.startsWith("dist/") || file.startsWith("processors/")),
    );
    expect(declarations.some((file) => file.startsWith("dist/"))).toBe(true);
    expect(declarations.some((file) => file.startsWith("processors/"))).toBe(true);

    const augmenting: string[] = [];
    for (const file of declarations) {
      const text = await readFile(join(projectRoot, file), "utf8");
      if (/^\s*(?:export\s+)?declare\s+(?:module|global)\b/mu.test(text)) {
        augmenting.push(file);
      }
    }

    expect(augmenting).toEqual([]);
  });
});

/**
 * A library with token contracts, parts and recipes emits its declarations with `tsc -b`, and an
 * application checks against them. The declarations of a library name types of
 * dx-styles, and a later version may not rename them.
 */
describe("the declarations of a library with token contracts, parts and recipes", () => {
  const workRoot = join(projectRoot, ".tmp", "library-declarations");
  const versions: readonly TypeScriptVersion[] = ["5.8", "6.0", "7.1"];
  const appOf = (version: TypeScriptVersion) => join(workRoot, version);
  // Outside `node_modules`: inside, TypeScript writes a path into `dx-styles/dist` for a type
  // that dx-styles does not export, and reports nothing.
  const kitOf = (version: TypeScriptVersion) => join(appOf(version), "acme-kit");

  beforeAll(async () => {
    await rm(workRoot, { force: true, recursive: true });
    const packed = await branchCopy(workRoot);
    const fixture = join(projectRoot, "test", "fixtures", "contract-library");

    for (const version of versions) {
      await mkdir(join(appOf(version), "node_modules"), { recursive: true });
      await cp(fixture, kitOf(version), { recursive: true });
      await cp(join(fixture, "app.ts"), join(appOf(version), "app.ts"));
      await symlink(packed, join(appOf(version), "node_modules", "dx-styles"), "junction");
      await symlink(kitOf(version), join(appOf(version), "node_modules", "acme-kit"), "junction");
      await writeFile(
        join(appOf(version), "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            lib: ["ES2022", "DOM"],
            module: "ESNext",
            moduleResolution: "Bundler",
            noEmit: true,
            skipLibCheck: false,
            strict: true,
            target: "ES2022",
            types: [],
          },
          files: ["app.ts"],
        }),
      );
    }
  }, 60_000);

  afterAll(async () => {
    await rm(workRoot, { force: true, recursive: true });
  });

  for (const version of versions) {
    it(
      `are emitted and read by TypeScript ${version}`,
      async () => {
        expect(runTypeScript(version, ["-b", "--pretty", "false"], kitOf(version)).output).toBe("");
        expectMarkedErrors(version, appOf(version), ["app.ts"]);

        const dist = join(kitOf(version), "dist");
        const names = new Set<string>();
        const packages = new Set<string>();
        let text = "";
        for (const file of listFiles(dist).filter((name) => name.endsWith(".d.ts"))) {
          const declarations = await readFile(join(dist, file), "utf8");
          text += declarations;
          for (const [, name, type] of declarations.matchAll(/import\("([^"]*)"\)\.(\w+)/gu)) {
            packages.add(name);
            names.add(type);
          }
          for (const [, list] of declarations.matchAll(/import \{([^}]*)\} from "dx-styles"/gu)) {
            list.split(",").forEach((name) => names.add(name.replace("type", "").trim()));
          }
        }

        expect([...names].sort()).toEqual([
          "Block",
          "BlockMeta",
          "ContractShape",
          "CssEmptyValue",
          "CssVar",
          "Extension",
          "ExtensionMeta",
          "Part",
          "PartialContractValues",
          "Recipe",
          "RecipeStyleHandles",
          "RecipeVariantProps",
          "SlotRecipe",
          "SlotRecipeStyleHandles",
          "SlotVariantDefinitions",
          "TokenContract",
          "VarAssignments",
          "VariantAttributes",
          "VariantDefinitions",
        ]);
        expect([...packages]).toEqual(["dx-styles"]);
        expect(text).toContain("/** The page's background. */");
        expect(text).toContain("by default. */");
      },
      60_000,
    );
  }
});
