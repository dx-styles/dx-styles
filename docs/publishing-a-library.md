# Publish a library

Publish JavaScript in which the build has replaced the calls of dx-styles, with its CSS beside it.
Applications then need no plugin to use your components.

## Build with Vite

```ts
// vite.config.ts
import wyw from "@wyw-in-js/vite";
import { dxStylesProcessors } from "dx-styles";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    wyw({
      displayName: true,
      outputMetadata: true, // for the styling manifest
      prefixer: false,
      processors: dxStylesProcessors({ cascade: { layer: "acme" } }),
    }),
  ],
  build: {
    cssCodeSplit: true,
    lib: {
      // Every module of `exports` in package.json.
      entry: { index: "src/index.ts", tokens: "src/tokens.ts", theme: "src/theme.ts" },
      formats: ["es"],
    },
    minify: false,
    rolldownOptions: {
      external: [/^dx-styles(\/|$)/, /^react(-dom)?(\/|$)/],
      output: {
        preserveModules: true,
        preserveModulesRoot: "src",
        topLevelVar: false,
      },
    },
  },
});
```

- **`cssCodeSplit` and `preserveModules`** together make each module of `dist` import its own CSS file.
  If one is missing, no module imports the CSS: applications show your components without styles, and
  nothing reports it. To publish one stylesheet, leave both out, set `cssFileName: "styles"` in `lib`,
  export `"./styles.css"` and tell applications to import it.
- **`"use client"`** works only at the top of a module, and the build puts the import of the CSS above it.
  Keep the styles of such a component in a module of their own.
- **`topLevelVar: false`** keeps `const`, which Vite 8 writes as `var`. An application with WyW's
  `eval: { strategy: "static" }` reads your contracts and parts only from an exported `const` with a
  plain object. For it, do not freeze them, and export them by name: WyW before 2.8 does not follow
  `export *`.
- **`minify: false`** leaves the CSS as you wrote it. The application's build minifies it.

Write the declarations with `tsc` after `vite build`, which empties `dist`.

## Build without Vite

Compile with `tsc`, or the compiler of your framework, and let WyW's CLI, `@wyw-in-js/cli`, rewrite the
result in place:

```js
// wyw.config.mjs
import { dxStylesProcessors } from "dx-styles";

export default {
  displayName: true,
  processors: dxStylesProcessors({ cascade: { layer: "acme" } }),
};
```

```sh
wyw-in-js -c wyw.config.mjs -r dist -o dist -i dist -t -m esnext --no-prefixer --output-metadata 'dist/**/*.js'
```

- Write relative imports with the extension, `./tokens.js`: `tsc` leaves them as they are, and webpack
  needs it.
- Do not run the CLI over `src`: it then writes TypeScript into `.js` files.
- Compile to ES modules, into one folder. The CLI writes `import` into CommonJS files too, and the path of a
  module is part of its hashed names, so two folders have different classes. To publish CommonJS as well,
  build with Vite and `formats: ["es", "cjs"]`.
- The CLI rewrites only modules that emit CSS. Keep every call, `defineParts()` and
  `createTokenContract()` too, in a module with a `css()`, a recipe or a theme. In another module the call
  stays and runs in the application, where a `createVar()` gives another name than the CSS has.

## `package.json`

```json
{
  "name": "acme",
  "version": "1.0.0",
  "type": "module",
  "files": ["dist", "!dist/**/*.wyw-in-js.json", "styling-manifest.json"],
  "exports": {
    ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" },
    "./tokens": { "types": "./dist/tokens.d.ts", "default": "./dist/tokens.js" },
    "./theme": { "types": "./dist/theme.d.ts", "default": "./dist/theme.js" },
    "./styling-manifest.json": "./styling-manifest.json"
  },
  "sideEffects": [
    "**/*.css",
    "./src/tokens.ts",
    "./dist/tokens.js",
    "./src/theme.ts",
    "./dist/theme.js"
  ],
  "dx-styles": { "layers": ["acme"] },
  "dependencies": { "dx-styles": "^2.0.0" },
  "peerDependencies": { "react": "^19.0.0" }
}
```

- **`sideEffects`.** A bundler drops a module that runs nothing, and its CSS with it, unless this list
  has the module. Your own build reads the list too, so name the source and the built file of:
  - a module that calls `createGlobalTheme()`;
  - a module whose `keyframes()` other modules use, and each barrel through which they import it. If
    applications use the animation too, export the module: [they import it bare](./keyframes.md#an-animation-of-a-library);
  - a module that only writes [rules with `:global()`](#other-frameworks);
  - a component whose [style handles](./authoring.md#style-handles) you publish. A handle is only a class
    name: an application that uses it without the component writes `import "acme/button";` for the CSS, so
    export that module too.
- **`dependencies`.** The built modules import `dx-styles/runtime`. An application may have another
  version of dx-styles; [on 1.x it needs 1.7.2 or later](./migration/from-1.x.md#install).
- **`"dx-styles".layers`** is for libraries built on yours. The build checks it. If your library has several
  packages, each has this field and builds with
  [the same `layer` and `sublayers`](./wyw-integration.md#extra-sublayers), from one shared constant.
- **`files`** leaves out WyW's metadata. Only the [styling manifest](./manifest.md) is made of it.

## The CSS of a theme

A component that reads `tokens` in its styles does not load the theme that sets them: the build puts the
references into the CSS and drops the import. Three ways load it:

- **An entry of its own**, for a theme that applications choose: they write `import "acme/theme";` once.
  New values for a theme of your base library, `createGlobalTheme(".acme-dark", …)`, need one too.
- **A bare import**, for defaults that every component needs: `import "./tokens.js";` in each component
  module. An `index.ts` that only exports runs nothing, so there the import is dropped.
- **A read in code that runs**, such as `fill={tokens.color.fg}`. It needs no entry in `sideEffects`.

A theme may be made of two classes, a mode and an accent. Do not export every pair from one module: a
bundler keeps a call such as `cx(dark, mint)` at the top of a module, so an application that uses one
pair loads the CSS of all of them. Give each pair a module of its own, or export the single classes and
let the application join them. esbuild loads the CSS of every module that the imported entry reaches;
for it, give each theme its own entry in `exports`.

## Fonts

Put these into a folder without any code, because the whole folder goes into the package:

- the font;
- `icon-font.css` with its `@font-face`, [inside your layer](./wyw-integration.md#extra-sublayers);
- `icon-font.css.d.ts` with `export {};`. Without it TypeScript 6 and later stop with TS2882 in projects
  that use yours, unless `skipLibCheck` is on.

Import the CSS where the font is used: `import "./icon-font/icon-font.css";`. Vite drops that import from
the library, so add `/icon-font\.css$/` to `external`, and copy the folder after the build:
`cp -R src/icon-font dist`.

## A library built on another

- [`cascade.after`](./wyw-integration.md#a-kit-built-on-another-kit-cascadeafter) puts your layer after
  that of the base, which goes into `peerDependencies` and `external`.
- [`extendParts()`](./parts.md#add-to-a-block-of-another-module) adds parts and states to its components.
- [Write your brand for each mode](./tokens-and-themes.md#which-theme-wins) of the base.

## What to tell applications

- **The order of layers.** Link to [The application's statement](./using-a-library.md#the-applications-statement)
  and give yours:

  | Your library | Statement |
  | --- | --- |
  | One layer | `@layer reset, acme, app;` |
  | Built on another | every base first: `@layer reset, acme, northwind, app;` |
  | With [layers written by hand](./wyw-integration.md#one-top-level-layer-per-build) | their places: `@layer acme-base, acme, acme-final;`, also for applications without layers |
  | Inside Tailwind's `components`, as `components.acme` | none if Tailwind's CSS is first, else `@layer properties, theme, base, components, utilities;` |

- **The entries**, and the class or attribute that switches a theme.
- **The public names**: classes of parts, attributes of states and variants, custom properties. An
  application breaks when one changes. The [styling manifest](./manifest.md) lists them, so that you can
  [review a change of them](./ui-kit/review-names.md).

Call [`checkCascade()`](./diagnostics.md) in development: it reports a wrong order of layers.

## Other frameworks

- **Angular CLI.** It does not run WyW. Build the styles with Vite as a package of their own, with one
  stylesheet that applications list in `angular.json`. An application that writes `css()` itself builds
  with Analog.
- **Svelte, Solid.** Keep the calls in `.ts` modules, and run WyW's CLI over the JavaScript that
  `svelte-package` or `tsc` writes.
- **Custom elements.** The CSS is global and reaches the light DOM. There are no rules for `:host` and no
  names for `::part()`.
- **Markup without your JavaScript**, such as server templates. Write rules on the public classes, in a
  module with an entry of its own:

  ```ts
  import { css } from "dx-styles";
  import { select } from "./parts.js";

  export const selectCss = css({
    ":global()": { [select.root.selector]: { display: "flex" } },
  });
  // .acme-select { display: flex; }
  ```
