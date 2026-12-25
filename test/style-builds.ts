// Builds of small libraries of style modules with Vite 8 and WyW, for the pipeline and browser
// cases: each library is a folder with its own package.json and dx-styles linked to this
// checkout.
import { mkdir, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import wyw from "@wyw-in-js/vite";
import { build, type InlineConfig } from "vite";

import { checkoutRoot, cssFiles } from "./pipeline/builds";

/** A style module that imports every call it may use. */
export const module = (body: string) =>
  `import { createGlobalTheme, createTheme, createTokenContract, css, defineParts, extendParts, keyframes, recipe, slotRecipe } from "dx-styles";\n${body}\n`;

export interface StyleBuild {
  readonly cascade?: Readonly<Record<string, unknown>>;
  readonly layer?: string;
  readonly output?: "atomic";
  /** WyW's own preprocessor setting. */
  readonly wywPreprocessor?: "none" | NonNullable<Parameters<typeof wyw>[0]>["preprocessor"];
  readonly cssMinify?: "esbuild" | "lightningcss" | false;
  readonly cssTarget?: readonly string[];
  readonly modules?: boolean;
  /** More options of the WyW plugin. */
  readonly pluginOptions?: Readonly<Record<string, unknown>>;
}

export interface BuiltLibrary {
  /** The CSS files of the build, in path order. */
  readonly css: string[];
  /** The class name of each exported style, by binding, read from the built JavaScript. */
  readonly classes: Record<string, string>;
}

/** Builds a library of the given modules (the first is the entry) and returns its CSS files. */
export async function buildStyles(
  root: string,
  name: string,
  files: Readonly<Record<string, string>>,
  options: StyleBuild = {},
): Promise<string[]> {
  return (await buildLibrary(root, name, files, options)).css;
}

/** Builds a library of the given modules and returns its CSS files and its class names. */
export async function buildLibrary(
  root: string,
  name: string,
  files: Readonly<Record<string, string>>,
  options: StyleBuild = {},
): Promise<BuiltLibrary> {
  const dir = join(root, name);
  await rm(dir, { force: true, recursive: true });
  await mkdir(join(dir, "node_modules"), { recursive: true });
  await symlink(checkoutRoot, join(dir, "node_modules/dx-styles"), "junction");
  await writeFile(join(dir, "package.json"), `${JSON.stringify({ name: "acme", type: "module" })}\n`);
  for (const [file, text] of Object.entries(files)) {
    await mkdir(join(dir, "src", file, ".."), { recursive: true });
    await writeFile(join(dir, "src", file), text);
  }

  const entry = join(dir, "src", Object.keys(files)[0]);
  const dxStyles = {
    ...(options.cascade === undefined ? {} : { cascade: options.cascade }),
    ...(options.layer === undefined ? {} : { layer: options.layer }),
    ...(options.output === undefined ? {} : { output: options.output }),
  };
  const config: InlineConfig = {
    build: {
      cssCodeSplit: options.modules === true,
      cssMinify: options.cssMinify ?? "lightningcss",
      minify: false,
      ...(options.cssTarget === undefined ? {} : { cssTarget: [...options.cssTarget] }),
      emptyOutDir: true,
      outDir: join(dir, "dist"),
      ...(options.modules === true
        ? {
            rolldownOptions: {
              external: /^dx-styles/u,
              input: entry,
              output: { assetFileNames: "[name][extname]", entryFileNames: "[name].js", format: "es", preserveModules: true, preserveModulesRoot: join(dir, "src") },
              preserveEntrySignatures: "strict",
            },
          }
        : {
            lib: { cssFileName: "index", entry, fileName: "index", formats: ["es"] },
            rolldownOptions: { external: /^dx-styles/u },
          }),
    },
    configFile: false,
    logLevel: "silent",
    plugins: [
      wyw({
        configFile: false,
        displayName: true,
        ...options.pluginOptions,
        ...(options.wywPreprocessor === undefined ? {} : { preprocessor: options.wywPreprocessor }),
        processors: { dxStyles },
      }),
    ],
    root: dir,
  };
  await build(config);

  const out = join(dir, "dist");
  const css = await Promise.all((await cssFiles(out)).map((file) => readFile(join(out, file), "utf8")));
  const js = (await readdir(out, { recursive: true }))
    .map(String)
    .filter((file) => file.endsWith(".js"));
  const classes: Record<string, string> = {};
  for (const file of js) {
    for (const [, binding, value] of (await readFile(join(out, file), "utf8")).matchAll(/(?:const|var|let) (\w+) = "([^"]+)"/gu)) {
      classes[binding] = value;
    }
  }
  return { classes, css };
}

export async function buildError(root: string, name: string, files: Readonly<Record<string, string>>, options: StyleBuild): Promise<string> {
  try {
    await buildStyles(root, name, files, options);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return "(no error)";
}

