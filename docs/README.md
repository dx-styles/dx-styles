# dx-styles Docs

Styles are written in TypeScript, and the build extracts them into static CSS.

## Use a library built with dx-styles

- [Use a library](./using-a-library.md): the `@layer` statement that puts its CSS and yours in order, how to
  restyle its components, and tests

## Write styles

- [Getting started](./getting-started.md): install, with Vite or Next.js
- [Authoring styles](./authoring.md): `css()`, `cx()` and style handles
- [Recipes](./recipes.md): `recipe()` and `splitRecipeProps()`, the variants of one element
- [Slot recipes](./slot-recipes.md): `slotRecipe()`, the variants of several elements
- [Keyframes](./keyframes.md): `keyframes()`
- [Runtime values](./runtime-values.md): `assignVars()`, `setVar()`, and `createVar()` for a single
  variable
- [RTL authoring](./rtl.md): right-to-left styles
- [Atomic output](./atomic-output.md): one class for each declaration

## Publish a library

- [Publish a library](./publishing-a-library.md): the build, `package.json`, and what to tell applications
- [Tokens and themes](./tokens-and-themes.md): `createTokenContract()`, `createTheme()` and
  `createGlobalTheme()`
- [Parts and states](./parts.md): `defineParts()`, `extendParts()` and `variantAttributes()`
- [WyW integration](./wyw-integration.md): the options of the build, cascade layers, and tests
  without the plugin
- [Styling manifest](./manifest.md): `collectStylingManifest()`, one file that lists what others may
  style
- [Diagnostics](./diagnostics.md): `checkCascade()`, a check of the page's layers in development

## Migrate from another library

- [From styled-components](./migration/from-styled-components.md)
- [From Linaria](./migration/from-linaria.md)
- [From Pigment CSS](./migration/from-pigment-css.md)

## Runtime Model

`dx-styles` does not insert CSS rules at runtime. Build tooling extracts authored style objects into
CSS artifacts, and runtime code only selects classes, splits component props, or assigns CSS custom
properties.

These calls emit CSS: `css`, `recipe`, `slotRecipe`, `keyframes`, `createTheme` and
`createGlobalTheme`. An application gets the CSS of a library only from the modules that its bundler
keeps (see [`sideEffects`](./publishing-a-library.md#packagejson)).

Use direct package imports for extracted APIs:

```ts
import { css, recipe, slotRecipe } from "dx-styles";
```

Runtime helpers are also available from the package root. The low-level runtime entrypoint is
`dx-styles/runtime`, and static evaluation code uses `dx-styles/preeval-runtime`. Development checks
that a library calls in the browser are in `dx-styles/diagnostics` (see
[Diagnostics](./diagnostics.md)), and the function that describes a library in one file after its
build is in `dx-styles/manifest` (see [Styling manifest](./manifest.md)).
