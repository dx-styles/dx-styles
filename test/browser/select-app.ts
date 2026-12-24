// A kit whose select carries the chosen variants of its recipe on the trigger and on a popup in a
// portal, and an application that selects them with the selectors of the kit's styling manifest.
import { mkdir, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import wyw from "@wyw-in-js/vite";
import { build, type InlineConfig } from "vite";

import { collectStylingManifest, type StylingManifest } from "../../src/manifest";
import { checkoutRoot, cssFiles } from "../pipeline/builds";

export interface SelectApp {
  /** The CSS of the kit and then that of the application. */
  readonly css: string;
  readonly recipe: StylingManifest["recipes"][number];
  /** A classic script that gives the page `renderSelect(selection)`. */
  readonly script: string;
}

// Each variant of the kit sets `--acme-<axis>` to its value, on both parts.
const kitSource = `import { defineParts, slotRecipe, variantAttributes } from "dx-styles";
import { createElement, Fragment } from "react";
import { createPortal } from "react-dom";

const select = defineParts("acme-select", { root: {}, trigger: {}, popup: {} });
const sets = (style) => ({ popup: style, trigger: style });

export const styles = slotRecipe({
  parts: select,
  slots: ["icon"],
  base: { trigger: { color: "rgb(0, 0, 0)" } },
  variants: {
    size: {
      sm: sets({ "--acme-size": "sm" }),
      md: sets({ "--acme-size": "md", color: "rgb(0, 0, 255)" }),
    },
    // The two forms of a boolean axis, with a default.
    modal: { true: sets({ "--acme-modal": "true" }), false: sets({ "--acme-modal": "false" }) },
    checked: {
      true: sets({ "--acme-checked": "true" }),
      false: sets({ "--acme-checked": "false" }),
      mixed: sets({ "--acme-checked": "mixed" }),
    },
    // No default: nothing may be chosen.
    fullWidth: { true: sets({ "--acme-fullWidth": "true" }) },
    raised: { true: sets({ "--acme-raised": "true" }), false: sets({ "--acme-raised": "false" }) },
    tone: { quiet: sets({ "--acme-tone": "quiet" }), loud: sets({ "--acme-tone": "loud" }) },
  },
  defaultVariants: { size: "md", modal: false, checked: "mixed" },
  variantAttributes: ["trigger", "popup"],
});

export function Select(selection) {
  const classes = styles(selection);
  const attributes = variantAttributes(styles, selection);
  return createElement(
    Fragment,
    null,
    createElement("button", { ...attributes, className: classes.trigger }, "Size"),
    createPortal(createElement("div", { ...attributes, className: classes.popup }), document.body),
  );
}
`;

const appSource = `import "./app.css";
import { Select } from "acme";
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

const root = createRoot(document.querySelector("main"));
globalThis.renderSelect = (selection) => {
  flushSync(() => root.render(createElement(Select, selection)));
};
`;

/** One rule for each selector of the manifest: it sets `--app-<axis>` to the value. */
const selectorRules = ({ parts, variants }: SelectApp["recipe"]) =>
  parts
    .filter(({ variantAttributes }) => variantAttributes)
    .flatMap(({ className }) =>
      variants.flatMap(({ axis, values }) =>
        values
          .filter(({ selector }) => selector !== undefined)
          .map(({ selector, value }) => `.${className}${selector} { --app-${axis}: ${value}; }`),
      ),
    );

/** The files of a folder and of the folders in it that end with `extension`, as texts. */
const readAll = async (dir: string, extension: string) =>
  Promise.all(
    (await readdir(dir, { recursive: true }))
      .filter((file) => file.endsWith(extension))
      .map((file) => readFile(join(dir, file), "utf8")),
  );

export async function buildSelectApp(
  dir: string,
  dxStyles: Readonly<Record<string, unknown>>,
): Promise<SelectApp> {
  const kit = join(dir, "kit");
  const shared: InlineConfig = { configFile: false, logLevel: "silent" };
  await rm(dir, { force: true, recursive: true });
  await mkdir(join(kit, "src"), { recursive: true });
  await mkdir(join(dir, "node_modules"));
  await symlink(kit, join(dir, "node_modules/acme"), "junction");
  await symlink(checkoutRoot, join(dir, "node_modules/dx-styles"), "junction");
  await writeFile(
    join(kit, "package.json"),
    JSON.stringify({ exports: "./dist/index.js", name: "acme", sideEffects: ["**/*.css"], type: "module" }),
  );
  await writeFile(join(kit, "src/index.js"), kitSource);
  await build({
    ...shared,
    build: {
      cssCodeSplit: true,
      cssMinify: false,
      lib: { cssFileName: "index", entry: join(kit, "src/index.js"), fileName: "index", formats: ["es"] },
      minify: false,
      rolldownOptions: { external: [/^dx-styles/u, /^react/u] },
    },
    plugins: [
      wyw({
        configFile: false,
        displayName: dxStyles.minifyClassNames !== true,
        outputMetadata: true,
        processors: { dxStyles },
      }),
    ],
    root: kit,
  });
  const [recipe] = collectStylingManifest(
    (await readAll(join(kit, "dist"), ".wyw-in-js.json")).map((text) => JSON.parse(text) as unknown),
  ).recipes;

  await writeFile(join(dir, "package.json"), JSON.stringify({ name: "acme-app", type: "module" }));
  await writeFile(join(dir, "main.js"), appSource);
  await writeFile(
    join(dir, "app.css"),
    [
      ...selectorRules(recipe),
      '.acme-select__trigger[data-size="md"] { color: rgb(255, 0, 0); }',
      ".acme-select__popup:not([data-modal]) { opacity: 0.5; }",
    ].join("\n"),
  );
  await build({
    ...shared,
    build: {
      cssMinify: false,
      lib: { cssFileName: "app", entry: join(dir, "main.js"), fileName: "app", formats: ["iife"], name: "app" },
    },
    define: { "process.env.NODE_ENV": '"production"' },
    root: dir,
  });

  const out = join(dir, "dist");
  const css = await Promise.all((await cssFiles(out)).map((file) => readFile(join(out, file), "utf8")));
  return { css: `${(await readAll(join(kit, "dist"), ".css")).join("\n")}\n${css.join("\n")}`, recipe, script: (await readAll(out, ".js")).join("\n") };
}
