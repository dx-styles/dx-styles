import { join } from "node:path";

import { Features } from "lightningcss";
import { createServer, type InlineConfig } from "vite";
import { beforeAll, describe, expect, test } from "vitest";

import {
  buildConfig,
  directionTarget,
  pipelineRoot,
  prepareFixtureLibrary,
  readCssFiles,
  viteBuild,
  wywPlugins,
  type BuildKind,
} from "./builds";
import { directionForm, readRules, type CssRule } from "./css-rows";

// Expected forms: Vite 8.1.6 builds of a `$rtl` style with each documented fix, kept with the 2.0
// design. Lightning CSS lowers `:dir()` to `:is(:lang(…))` below Chrome and Edge 120 and Safari 16.4.
type Variant =
  | "default"
  | "raised-target"
  | "dir-selector-excluded"
  | "esbuild-minifier";

const variants: Record<Variant, Pick<InlineConfig, "build" | "css">> = {
  default: {},
  "raised-target": { build: { cssTarget: directionTarget } },
  "dir-selector-excluded": {
    css: { lightningcss: { exclude: Features.DirSelector } },
  },
  "esbuild-minifier": { build: { cssMinify: "esbuild" } },
};

const builds = new Map<string, CssRule[]>();
let library = "";

beforeAll(async () => {
  library = await prepareFixtureLibrary("acme-rtl");
  for (const kind of [
    "application",
    "library-one-file",
  ] as const satisfies readonly BuildKind[]) {
    for (const [variant, overrides] of Object.entries(variants)) {
      const outDir = join(pipelineRoot, "rtl", `${kind}--${variant}`);
      await viteBuild(buildConfig(library, kind, outDir, overrides));
      builds.set(`${kind}/${variant}`, readRules(await readCssFiles(outDir)));
    }
  }
});

describe.each(["application", "library-one-file"] as const)(
  "$rtl in a Vite 8 %s build",
  (kind) => {
    const rules = (variant: Variant) => {
      const found = builds.get(`${kind}/${variant}`);
      if (!found) throw new Error(`No build ${kind}/${variant}`);
      return found;
    };

    test("at the default build.cssTarget, :dir(rtl) is rewritten to :is(:lang(…))", () => {
      expect(directionForm(rules("default"), "inlineStart_")).toBe("rewritten");
    });

    test("a build.cssTarget at Chrome and Edge 120 and Safari 16.4 keeps :dir(rtl)", () => {
      expect(directionForm(rules("raised-target"), "inlineStart_")).toBe(
        "kept",
      );
    });

    test("css.lightningcss.exclude: Features.DirSelector keeps :dir(rtl)", () => {
      expect(
        directionForm(rules("dir-selector-excluded"), "inlineStart_"),
      ).toBe("kept");
    });

    test('build.cssMinify: "esbuild" keeps :dir(rtl)', () => {
      expect(directionForm(rules("esbuild-minifier"), "inlineStart_")).toBe(
        "kept",
      );
    });

    test.each([
      "hostDirection_",
      "hostContextDirection_",
      "slottedDirection_",
      "nthChildDirection_",
    ])(
      ":dir(rtl) inside the selector of %s is kept at the default build.cssTarget",
      (classPrefix) => {
        expect(directionForm(rules("default"), classPrefix)).toBe("kept");
      },
    );
  },
);

async function devServerCss(css: InlineConfig["css"]): Promise<CssRule[]> {
  const server = await createServer({
    root: library,
    configFile: false,
    logLevel: "silent",
    css,
    appType: "custom",
    server: { middlewareMode: true, ws: false, hmr: false },
    plugins: wywPlugins(),
  });
  try {
    const module = await server.transformRequest("/src/direction.styles.ts");
    const imports = [
      ...(module?.code ?? "").matchAll(/import\s+["']([^"']+\.css[^"']*)["']/g),
    ].map((match) => match[1]);
    const texts: string[] = [];
    for (const id of imports) {
      const cssModule = await server.transformRequest(id);
      const literal = /const __vite__css = ("(?:[^"\\]|\\.)*")/.exec(
        cssModule?.code ?? "",
      )?.[1];
      if (literal) texts.push(JSON.parse(literal) as string);
    }
    return readRules(texts);
  } finally {
    await server.close();
  }
}

describe("$rtl through the Vite 8 dev server", () => {
  test("the CSS of a module keeps :dir(rtl)", async () => {
    expect(directionForm(await devServerCss(undefined), "inlineStart_")).toBe(
      "kept",
    );
  });

  test('css.transformer: "lightningcss" rewrites :dir(rtl)', async () => {
    expect(
      directionForm(
        await devServerCss({ transformer: "lightningcss" }),
        "inlineStart_",
      ),
    ).toBe("rewritten");
  });
});
