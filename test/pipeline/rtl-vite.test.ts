import { join } from "node:path";

import { Features } from "lightningcss";
import { build, createServer, type InlineConfig } from "vite";
import { beforeAll, describe, expect, test } from "vitest";

import {
  buildConfig,
  directionTarget,
  fixtureCascade,
  pipelineRoot,
  prepareFixtureLibrary,
  readCssFiles,
  wywPlugins,
  type BuildKind,
} from "./builds";
import { directionForm, readRules, sideForm, type CssRule } from "./css-rows";

// Expected forms: Vite 8.1.6 builds of a `$rtl` style and of an authored `&:dir(rtl)` key at the
// default target, at old ones (a `build.target` counts for the CSS too), and with each fix below: a
// raised `build.cssTarget`, `css.lightningcss.exclude: Features.DirSelector`, and esbuild as the CSS
// minifier. Lightning CSS lowers `:dir()` to `:is(:lang(…))` below Chrome and Edge 120 and Safari
// 16.4, `left` and `right` of `$rtl` below Chrome 87 and Safari 14.1, and its paddings below Chrome
// 69 and Safari 12.1.
type Variant =
  | "default"
  | "old-target"
  | "old-script-target"
  | "old-script-target-raised"
  | "raised-target"
  | "dir-selector-excluded"
  | "esbuild-minifier";

const variants: Record<Variant, Pick<InlineConfig, "build" | "css">> = {
  default: {},
  "old-target": { build: { cssTarget: ["chrome64", "safari12"] } },
  "old-script-target": { build: { target: "es2019" } },
  "old-script-target-raised": {
    build: { target: "es2019", cssTarget: ["chrome111", "edge111", "firefox114", "safari16.4"] },
  },
  "raised-target": { build: { cssTarget: directionTarget } },
  "dir-selector-excluded": {
    css: { lightningcss: { exclude: Features.DirSelector } },
  },
  "esbuild-minifier": { build: { cssMinify: "esbuild" } },
};

const builds = new Map<string, CssRule[]>();
let library = "";

// Each build once without cascade and once with the fixture's cascade.
const cascades = { "": undefined, ", with cascade": fixtureCascade } as const;

beforeAll(async () => {
  library = await prepareFixtureLibrary("acme-rtl");
  for (const kind of [
    "application",
    "library-one-file",
  ] as const satisfies readonly BuildKind[]) {
    for (const [label, cascade] of Object.entries(cascades)) {
      for (const [variant, overrides] of Object.entries(variants)) {
        const outDir = join(pipelineRoot, "rtl", `${kind}--${variant}${cascade ? "--cascade" : ""}`);
        await build(buildConfig(library, kind, outDir, { ...overrides, cascade }));
        builds.set(`${kind}/${variant}${label}`, readRules(await readCssFiles(outDir)));
      }
    }
  }
});

describe.each(
  (["application", "library-one-file"] as const).flatMap((kind) =>
    Object.keys(cascades).map((label) => [kind, label] as const),
  ),
)(
  "$rtl in a Vite 8 %s build%s",
  (kind, label) => {
    const rules = (variant: Variant) => {
      const found = builds.get(`${kind}/${variant}${label}`);
      if (!found) throw new Error(`No build ${kind}/${variant}`);
      return found;
    };

    test.each([
      "default",
      "old-script-target-raised",
      "raised-target",
      "dir-selector-excluded",
      "esbuild-minifier",
    ] as const)(
      "the side of a $rtl style keeps its logical name, %s",
      (variant) => {
        expect(sideForm(rules(variant), "inlineStart_")).toBe("logical");
      },
    );

    test.each(["old-target", "old-script-target"] as const)(
      "the side of a $rtl style follows the language of the page, %s",
      (variant) => {
        expect(sideForm(rules(variant), "inlineStart_")).toBe("language");
      },
    );

    test("at the default build.cssTarget, :dir(rtl) is rewritten to :is(:lang(…))", () => {
      expect(directionForm(rules("default"), "rightToLeft_")).toBe("rewritten");
    });

    test("a build.cssTarget at Chrome and Edge 120 and Safari 16.4 keeps :dir(rtl)", () => {
      expect(directionForm(rules("raised-target"), "rightToLeft_")).toBe(
        "kept",
      );
    });

    test("css.lightningcss.exclude: Features.DirSelector keeps :dir(rtl)", () => {
      expect(
        directionForm(rules("dir-selector-excluded"), "rightToLeft_"),
      ).toBe("kept");
    });

    test('build.cssMinify: "esbuild" keeps :dir(rtl)', () => {
      expect(directionForm(rules("esbuild-minifier"), "rightToLeft_")).toBe(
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

/** Fetches `url` with the `accept` header and checks that the response has the `type` it asked for. */
async function fetchText(
  url: URL,
  accept: string,
  type: string,
): Promise<string> {
  const response = await fetch(url, { headers: { accept } });
  const received = response.headers.get("content-type") ?? "";
  if (!response.ok || !received.startsWith(type)) {
    throw new Error(`GET ${url.href}: ${response.status} ${received}`);
  }
  return response.text();
}

/** The CSS that the dev server sends for the stylesheets a module imports, as a browser asks for it. */
async function devServerCss(
  css: InlineConfig["css"],
  cascade?: typeof fixtureCascade,
): Promise<CssRule[]> {
  const server = await createServer({
    root: library,
    configFile: false,
    logLevel: "silent",
    css,
    appType: "custom",
    server: { host: "127.0.0.1", ws: false, hmr: false },
    plugins: wywPlugins({ cascade }),
  });
  try {
    await server.listen();
    const address = server.httpServer?.address();
    if (!address || typeof address === "string") {
      throw new Error("The dev server has no TCP address");
    }
    const origin = `http://127.0.0.1:${address.port}`;
    const module = await fetchText(
      new URL("/src/direction.styles.ts", origin),
      "*/*",
      "text/javascript",
    );
    const stylesheets = [
      ...module.matchAll(/import\s+["']([^"']+\.css[^"']*)["']/g),
    ].map((match) => match[1]);
    if (stylesheets.length === 0) {
      throw new Error("The module imports no stylesheet");
    }
    const texts: string[] = [];
    for (const path of stylesheets) {
      texts.push(
        await fetchText(new URL(path, origin), "text/css", "text/css"),
      );
    }
    return readRules(texts);
  } finally {
    await server.close();
  }
}

describe.each(Object.entries(cascades))("$rtl through the Vite 8 dev server%s", (_label, cascade) => {
  test.each(["postcss", "lightningcss"] as const)(
    'the side of a $rtl style keeps its logical name with css.transformer: "%s"',
    async (transformer) => {
      expect(sideForm(await devServerCss({ transformer }, cascade), "inlineStart_")).toBe("logical");
    },
  );

  test("the CSS of a module keeps :dir(rtl)", async () => {
    expect(directionForm(await devServerCss(undefined, cascade), "rightToLeft_")).toBe(
      "kept",
    );
  });

  test('css.transformer: "lightningcss" rewrites :dir(rtl)', async () => {
    expect(
      directionForm(
        await devServerCss({ transformer: "lightningcss" }, cascade),
        "rightToLeft_",
      ),
    ).toBe("rewritten");
  });
});
