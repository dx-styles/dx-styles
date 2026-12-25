import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import ts from "typescript";

import { branchCopy } from "./kit-builds.ts";
import { expectMarkedErrors } from "./marked-errors.ts";
import { readGuide } from "./read-guide.ts";
import { typeScriptVersionNames } from "./typescript-versions.ts";
import { projectRoot } from "./wyw-transform.ts";

/**
 * The types of contracts, references, assignments, parts, recipes and style handles, checked
 * against the packed declarations with every supported TypeScript and `skipLibCheck` off.
 *
 * Each program is an application with the packed dx-styles, one or two files of
 * `test/fixtures/contract-types`, and where they need it a kit that has the same
 * copy of dx-styles or a nested copy of another version. The files mark each line
 * that must fail with `// error` or `// error TS<code>`; the test compares the
 * marks with the compiler's errors, so a line that fails or passes unexpectedly
 * fails the test.
 *
 * The declarations of a published library name these types, and an application installs any
 * later 2.x beside it. So a line that compiles goes on compiling in 2.x: add lines, and
 * change none of these. What fails today, a minor may take. `every-type.d.ts` names each
 * exported type with its parameters, and the other files use the members.
 *
 * Run `bun run build:wyw`, `bun run build:js` and `bun run build:types` first.
 */

const workRoot = join(projectRoot, ".tmp/contract-types");
const sources = join(projectRoot, "test/fixtures/contract-types");

type KitCopy = "1.7.1" | "another version" | "the application's";

interface Program {
  /** More compiler options. */
  readonly compilerOptions?: Readonly<Record<string, boolean>>;
  readonly files: readonly string[];
  /** Modules that hold a code block of a guide. */
  readonly guides?: Readonly<Record<string, string>>;
  readonly kit?: { readonly copy: KitCopy; readonly declarations: string };
  /** Packages next to dx-styles, by the name the application imports. */
  readonly packages?: Readonly<Record<string, string>>;
}

const programs: Readonly<Record<string, Program>> = {
  "one copy": {
    files: [
      "contracts.ts",
      "parts.ts",
      "recipe-handles.ts",
      "recipe-parts.ts",
      "recipe-variants.ts",
      "themes.ts",
      "variant-attributes.ts",
    ],
    guides: {
      "walk-a-shape.ts": readGuide("migration/from-1.x.md", "### A walk over a contract shape"),
    },
  },
  "one copy, with exactOptionalPropertyTypes": {
    compilerOptions: { exactOptionalPropertyTypes: true },
    files: ["exact-optional.ts"],
  },
  "a kit that names every type": {
    files: ["every-type.ts"],
    kit: { copy: "the application's", declarations: "every-type.d.ts" },
  },
  "a kit with another version's types": {
    files: ["other-copy.ts"],
    kit: { copy: "another version", declarations: "kit.d.ts" },
  },
  "a kit with another version's parts": {
    files: ["other-copy-parts.ts"],
    kit: { copy: "another version", declarations: "parts-kit.d.ts" },
  },
  "a kit with another version's recipes": {
    files: ["other-copy-recipes.ts"],
    kit: { copy: "another version", declarations: "recipes-kit.d.ts" },
  },
  "a kit with another version's style handles": {
    files: ["other-copy-handles.ts"],
    kit: { copy: "another version", declarations: "handles-kit.d.ts" },
  },
  "a kit with the recipes of 1.7.1": {
    files: ["other-copy-recipes.ts", "handles-of-1x.ts"],
    kit: { copy: "1.7.1", declarations: "recipes-kit.d.ts" },
  },
  "a kit with the types of 1.7.1": {
    files: ["other-copy.ts"],
    kit: { copy: "1.7.1", declarations: "kit.d.ts" },
  },
  "a kit with another version's variant attributes": {
    files: ["other-copy-attributes.ts"],
    kit: { copy: "another version", declarations: "attributes-kit.d.ts" },
  },
  "a kit with variants of 1.7.1 as attributes": {
    files: ["other-copy-attributes.ts"],
    kit: { copy: "1.7.1", declarations: "attributes-kit.d.ts" },
  },
  "a kit with leaf keys of a later version": {
    files: ["later-leaf-keys.ts", "later-leaf-keys-themes.ts"],
    kit: { copy: "the application's", declarations: "later-kit.d.ts" },
  },
  "a kit with leaf keys of a later version and its types": {
    files: ["later-leaf-keys.ts"],
    kit: { copy: "another version", declarations: "later-kit.d.ts" },
  },
  "React 18's style": {
    files: ["react-style.tsx"],
    packages: { "@types/prop-types": "@types/prop-types", "@types/react": "types-react-18" },
  },
  "React 19's style": { files: ["react-style.tsx"], packages: { "@types/react": "@types/react" } },
  "Vue's style": {
    files: ["vue-style.ts"],
    packages: {
      "@vue/reactivity": "@vue/reactivity",
      "@vue/runtime-core": "@vue/runtime-core",
      "@vue/runtime-dom": "@vue/runtime-dom",
      "@vue/shared": "@vue/shared",
      vue: "vue",
    },
  },
};

const folderOf = (name: string) => join(workRoot, "programs", name.replaceAll(/\W+/gu, "-"));
const copyInto = (source: string, target: string) =>
  cp(source, target, { dereference: true, recursive: true });

async function setVersion(dir: string, version: string): Promise<void> {
  const file = join(dir, "package.json");
  const manifest = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;
  await writeFile(file, JSON.stringify({ ...manifest, version }));
}

async function writeProgram(name: string, program: Program): Promise<void> {
  const dir = folderOf(name);
  const modules = join(dir, "node_modules");
  const packed = await branchCopy(workRoot);
  await copyInto(packed, join(modules, "dx-styles"));
  await setVersion(join(modules, "dx-styles"), "2.0.0");
  await copyInto(join(projectRoot, "node_modules/csstype"), join(modules, "csstype"));

  if (program.kit !== undefined) {
    const kit = join(modules, "acme-kit");
    await mkdir(kit, { recursive: true });
    await writeFile(
      join(kit, "package.json"),
      JSON.stringify({ name: "acme-kit", types: "./index.d.ts", version: "1.0.0" }),
    );
    await cp(join(sources, program.kit.declarations), join(kit, "index.d.ts"));

    if (program.kit.copy === "1.7.1") {
      await copyInto(join(projectRoot, "node_modules/dx-styles-1x"), join(kit, "node_modules/dx-styles"));
      // 1.7.1 declares its options on WyW's types, so its own check needs them.
      await copyInto(join(projectRoot, "node_modules/@wyw-in-js/shared"), join(modules, "@wyw-in-js/shared"));
    } else if (program.kit.copy === "another version") {
      await copyInto(packed, join(kit, "node_modules/dx-styles"));
      await setVersion(join(kit, "node_modules/dx-styles"), "2.1.0");
    }
  }

  for (const [target, source] of Object.entries(program.packages ?? {})) {
    await copyInto(join(projectRoot, "node_modules", source), join(modules, target));
  }

  for (const file of program.files) {
    await cp(join(sources, file), join(dir, file));
  }

  for (const [file, code] of Object.entries(program.guides ?? {})) {
    await writeFile(join(dir, file), code);
  }

  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({ name: "acme-app", private: true, type: "module" }),
  );
  await writeFile(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        jsx: "react-jsx",
        lib: ["ES2022", "DOM", "DOM.Iterable"],
        module: "esnext",
        moduleResolution: "bundler",
        noEmit: true,
        skipLibCheck: false,
        strict: true,
        target: "es2022",
        types: [],
        ...program.compilerOptions,
      },
      files: [...program.files, ...Object.keys(program.guides ?? {})],
    }),
  );
}

beforeAll(async () => {
  await rm(workRoot, { force: true, recursive: true });

  for (const [name, program] of Object.entries(programs)) {
    await writeProgram(name, program);
  }
}, 120_000);

afterAll(async () => {
  await rm(workRoot, { force: true, recursive: true });
});

for (const version of typeScriptVersionNames) {
  describe(`TypeScript ${version}`, () => {
    for (const [name, program] of Object.entries(programs)) {
      it(
        `checks ${name}`,
        () => {
          expectMarkedErrors(version, folderOf(name), program.files);
        },
        60_000,
      );
    }
  });
}

/** The types that the entries of `exports` have, by their names. */
async function exportedTypes(): Promise<readonly string[]> {
  const { exports } = JSON.parse(await readFile(join(projectRoot, "package.json"), "utf8")) as {
    readonly exports: Readonly<Record<string, { readonly types: string }>>;
  };
  const files = Object.values(exports).map((entry) => join(projectRoot, entry.types));
  const program = ts.createProgram(files, {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    types: [],
  });
  const checker = program.getTypeChecker();
  const isType = (symbol: ts.Symbol) => {
    const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    return (target.flags & ts.SymbolFlags.Type) !== 0;
  };

  const names = files.flatMap((file) => {
    const source = program.getSourceFile(file);
    const entry = source && checker.getSymbolAtLocation(source);
    if (entry === undefined) throw new Error(`${file} is no module: run the builds first.`);
    return checker.getExportsOfModule(entry).filter(isType).map(({ name }) => name);
  });
  return [...new Set(names)];
}

it("names every type that dx-styles exports in every-type.d.ts", async () => {
  const names = await exportedTypes();
  expect(names).toContain("CheckCascadeOptions");
  expect(names).toContain("StylePart");

  const declarations = (await readFile(join(sources, "every-type.d.ts"), "utf8")).replace(
    /^import type \{[^}]*\}/gmu,
    "",
  );
  expect(names.filter((name) => !new RegExp(`\\b${name}\\b`, "u").test(declarations))).toEqual([]);
});
