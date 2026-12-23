import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import ts from "typescript";

import { installTarball, packPackage } from "./packed-package";
import { projectRoot } from "./wyw-transform";

/**
 * An application on this checkout type-checks against a library whose
 * declarations were emitted with the published 1.7.1.
 *
 * The library brings its own copy of dx-styles. TypeScript merges two copies of
 * one version, but not of two versions: the library's `TokenContract` is then
 * another type than the application's.
 *
 * Run `bun run build:wyw`, `bun run build:js` and `bun run build:types` first:
 * the test packs the built files.
 */

const KIT = `import { createTokenContract } from "dx-styles";

export const button = createTokenContract(
  { color: { background: null, text: null }, gap: null },
  { prefix: "acme-button" },
);

/** A contract without groups. */
export const space = createTokenContract({ large: null, small: null }, { prefix: "acme-space" });
`;

// `<entry>` stands for the entry of dx-styles that the application imports.
const ACCEPTED = `import { button, space } from "acme-kit";
import { assignVars, createTheme } from "<entry>";

export const vars: Record<string, number | string> = assignVars(button, {
  color: { background: "navy" },
  gap: 8,
});
export const theme: string = createTheme(button, {
  color: { background: "navy", text: "white" },
  gap: 8,
});
export const spaceVars = assignVars(space, { small: 4 });
export const spaceTheme = createTheme(space, { large: 16, small: 4 });
`;

// Each statement is an error of its own.
const REJECTED = `import { button } from "acme-kit";
import { assignVars, createTheme } from "<entry>";

assignVars(button, { gapp: 8 });
assignVars(button, { color: { tex: "white" } });
assignVars(button, { colour: { text: "white" } });
assignVars(button, { gap: true });
createTheme(button, { color: { background: "navy" }, gap: 8 });
createTheme(button, { gap: 8 });
createTheme(button, { color: { background: "navy", text: "white" }, gap: 8, radius: 4 });
`;

// TypeScript reads the shape of a contract without groups from another copy as
// any set of keys, as it did with 1.7.1's types, so nothing here is an error.
const UNCHECKED_FLAT_CONTRACT = `import { space } from "acme-kit";
import { assignVars, createTheme } from "<entry>";

assignVars(space, { smal: 4 });
createTheme(space, { small: 4 });
`;

const compilerOptions: ts.CompilerOptions = {
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  noEmit: true,
  skipLibCheck: true,
  strict: true,
  target: ts.ScriptTarget.ES2022,
  types: [],
};

let workRoot = "";
let appRoot = "";

beforeAll(async () => {
  const tempRootBase = join(projectRoot, ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  workRoot = await mkdtemp(join(tempRootBase, "cross-copy-contracts-"));
  appRoot = join(workRoot, "app");
  const appModules = join(appRoot, "node_modules");
  const kitRoot = join(appModules, "acme-kit");
  await mkdir(join(kitRoot, "node_modules"), { recursive: true });

  // The application's own package.json: without it, the package.json of this
  // checkout above would make "dx-styles" a reference to the checkout itself.
  await writeFile(
    join(appRoot, "package.json"),
    JSON.stringify({ name: "acme-app", private: true, type: "module" }),
  );
  await writeFile(
    join(kitRoot, "package.json"),
    JSON.stringify({ name: "acme-kit", type: "module", types: "./index.d.ts", version: "1.0.0" }),
  );

  await cp(
    join(projectRoot, "node_modules", "dx-styles-1x"),
    join(kitRoot, "node_modules", "dx-styles"),
    { dereference: true, recursive: true },
  );
  const copy = await installTarball(packPackage(projectRoot, workRoot), appModules, "dx-styles");
  // Until the next release this checkout has the version of the published copy.
  const manifestPath = join(copy, "package.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as { readonly version: string };
  await writeFile(
    manifestPath,
    JSON.stringify({ ...manifest, version: `${manifest.version}-checkout` }),
  );

  await writeFile(join(kitRoot, "index.ts"), KIT);
  const program = ts.createProgram([join(kitRoot, "index.ts")], {
    ...compilerOptions,
    declaration: true,
    emitDeclarationOnly: true,
    noEmit: false,
  });
  expect(messagesOf(ts.getPreEmitDiagnostics(program))).toEqual([]);
  program.emit();
  // The application sees the emitted declarations only.
  await rm(join(kitRoot, "index.ts"));
  expect(await readFile(join(kitRoot, "index.d.ts"), "utf8")).toContain(
    'import("dx-styles").TokenContract<',
  );
}, 120_000);

afterAll(async () => {
  if (workRoot !== "") {
    await rm(workRoot, { force: true, recursive: true });
  }
});

function messagesOf(diagnostics: readonly ts.Diagnostic[]): string[] {
  return diagnostics.map((diagnostic) =>
    ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
  );
}

async function typeCheckApp(source: string): Promise<readonly ts.Diagnostic[]> {
  const fileName = join(appRoot, "app.ts");
  await writeFile(fileName, source);
  const program = ts.createProgram([fileName], compilerOptions);

  // Both copies take part, or the test shows nothing.
  const copies = program
    .getSourceFiles()
    .filter((file) => file.fileName.endsWith("/node_modules/dx-styles/dist/internal.d.ts"));
  expect(copies.length).toBe(2);

  return ts.getPreEmitDiagnostics(program);
}

describe("contracts typed by another version of dx-styles", () => {
  for (const entry of ["dx-styles", "dx-styles/test-support"]) {
    it(`are accepted by assignVars and createTheme of ${entry}`, async () => {
      expect(messagesOf(await typeCheckApp(ACCEPTED.replace("<entry>", entry)))).toEqual([]);
    });

    it(`keep their checks of keys, groups and missing leaves in ${entry}`, async () => {
      const source = REJECTED.replace("<entry>", entry);
      const lines = (await typeCheckApp(source)).map(
        ({ file, start }) => file?.getLineAndCharacterOfPosition(start ?? 0).line,
      );

      expect([...new Set(lines)]).toEqual(
        source
          .split("\n")
          .flatMap((line, index) => (/^(assignVars|createTheme)/u.test(line) ? [index] : [])),
      );
    });

    it(`are not checked for unknown keys and missing leaves in ${entry} when they have no groups`, async () => {
      expect(
        messagesOf(await typeCheckApp(UNCHECKED_FLAT_CONTRACT.replace("<entry>", entry))),
      ).toEqual([]);
    });
  }
});
