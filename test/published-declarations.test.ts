import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";

import { listPackedFiles } from "./packed-package.ts";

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
export { createRuntimeRecipe } from "dx-styles/runtime";
export { css } from "dx-styles/test-support";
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

  it("keep StyleHandle a real type under bundler resolution", async () => {
    expect(
      await typeCheckConsumer(STYLE_HANDLE_PROBE, {
        module: "esnext",
        moduleResolution: "bundler",
        skipLibCheck: true,
      }),
    ).toBe("");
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
