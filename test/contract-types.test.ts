import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { branchCopy } from "./kit-builds.ts";
import {
  runTypeScript,
  typeScriptVersionNames,
  type TypeScriptVersion,
} from "./typescript-versions.ts";
import { projectRoot } from "./wyw-transform.ts";

/**
 * The types of contracts, references and assignments, checked against the packed
 * declarations with every supported TypeScript and `skipLibCheck` off.
 *
 * Each program is an application with the packed dx-styles, one or two files of
 * `test/fixtures/contract-types`, and where they need it a kit that has the same
 * copy of dx-styles or a nested copy of another version. The files mark each line
 * that must fail with `// error` or `// error TS<code>`; the test compares the
 * marks with the compiler's errors, so a line that fails or passes unexpectedly
 * fails the test.
 *
 * Run `bun run build:wyw`, `bun run build:js` and `bun run build:types` first.
 */

const workRoot = join(projectRoot, ".tmp/contract-types");
const sources = join(projectRoot, "test/fixtures/contract-types");

type KitCopy = "1.7.1" | "another version" | "the application's";

interface Program {
  readonly files: readonly string[];
  readonly kit?: { readonly copy: KitCopy; readonly declarations: string };
  /** Packages next to dx-styles, by the name the application imports. */
  readonly packages?: Readonly<Record<string, string>>;
}

const programs: Readonly<Record<string, Program>> = {
  "one copy": { files: ["contracts.ts"] },
  "a kit with another version's types": {
    files: ["other-copy.ts"],
    kit: { copy: "another version", declarations: "kit.d.ts" },
  },
  "a kit with the types of 1.7.1": {
    files: ["other-copy.ts"],
    kit: { copy: "1.7.1", declarations: "kit.d.ts" },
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

const copyInto = (source: string, target: string) =>
  cp(source, target, { dereference: true, recursive: true });

async function setVersion(dir: string, version: string): Promise<void> {
  const file = join(dir, "package.json");
  const manifest = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;
  await writeFile(file, JSON.stringify({ ...manifest, version }));
}

async function writeProgram(name: string, program: Program): Promise<string> {
  const dir = join(workRoot, "programs", name.replaceAll(/\W+/gu, "-"));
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
      },
      files: program.files,
    }),
  );

  return dir;
}

/** The lines marked as errors, as `<file>:<line>` with the code where the mark names one. */
async function readMarks(files: readonly string[]): Promise<Map<string, string | undefined>> {
  const marks = new Map<string, string | undefined>();

  for (const file of files) {
    const lines = (await readFile(join(sources, file), "utf8")).split("\n");
    lines.forEach((line, index) => {
      const mark = /\/\/ error(?: (?<code>TS\d+))?$/u.exec(line);
      if (mark !== null) {
        marks.set(`${file}:${index + 1}`, mark.groups?.code);
      }
    });
  }

  return marks;
}

async function check(name: string, version: TypeScriptVersion, program: Program): Promise<void> {
  const dir = join(workRoot, "programs", name.replaceAll(/\W+/gu, "-"));
  const marks = await readMarks(program.files);
  const run = runTypeScript(version, ["--pretty", "false", "-p", "tsconfig.json"], dir);
  const failed = new Map<string, string[]>();
  const elsewhere: string[] = [];

  for (const error of run.errors) {
    const place = /^(?<file>[^(]+)\((?<line>\d+),\d+\): error (?<code>TS\d+):/u.exec(error)?.groups;
    const line = place === undefined ? "" : `${place.file}:${place.line}`;

    if (place !== undefined && marks.has(line)) {
      failed.set(line, [...(failed.get(line) ?? []), place.code]);
    } else {
      elsewhere.push(error);
    }
  }

  expect(elsewhere).toEqual([]);
  expect([...failed.keys()].sort()).toEqual([...marks.keys()].sort());

  for (const [line, code] of marks) {
    if (code !== undefined) {
      expect(failed.get(line), line).toEqual([code]);
    }
  }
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
      it(`checks ${name}`, () => check(name, version, program), 60_000);
    }
  });
}
