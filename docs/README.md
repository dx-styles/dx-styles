# dx-styles Docs

Styles are written in TypeScript, and the build extracts them into static CSS.

## Use a library built with dx-styles

The library is all you install.

- [The application's statement](./wyw-integration.md#the-applications-statement): the `@layer` line
  that puts its CSS and yours in order
- [Style a part](./parts.md#style-a-part-from-an-application): CSS for the elements of its components,
  by class and state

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

## Style a UI kit

What a component library promises to applications that restyle it, in plain CSS and with `dx-styles`.

- [Decide what is public before the first release](./ui-kit/public-names.md)
- [One layer for the kit, placed by the application](./ui-kit/one-layer.md)
- [Show a state as an attribute](./ui-kit/states.md)
- [Give people a variable, not just a property](./ui-kit/variables.md)
- [Let a component work without a theme](./ui-kit/defaults.md)
- [Let a theme set text and background, and reach the popup](./ui-kit/themes.md)
- [Export the public names as code](./ui-kit/exported-names.md)
- [Review public names like any other API](./ui-kit/review-names.md)

## Publish a library

- [Tokens and themes](./tokens-and-themes.md): `createTokenContract()`, `createTheme()` and
  `createGlobalTheme()`
- [Parts and states](./parts.md): `defineParts()`, `extendParts()` and `variantAttributes()`
- [WyW integration](./wyw-integration.md): the options of the build, cascade layers, and tests
  without the plugin
- [Styling manifest](./manifest.md): `collectStylingManifest()`, one file that lists what others may
  style
- [Diagnostics](./diagnostics.md): `checkCascade()`, a check of the page's layers in development

## Migrate

- [From dx-styles 1.x](./migration/from-1.x.md): what changes in 2.0, and what to write
- [From styled-components](./migration/from-styled-components.md)
- [From Linaria](./migration/from-linaria.md)
- [From Pigment CSS](./migration/from-pigment-css.md)

## Runtime Model

`dx-styles` does not insert CSS rules at runtime. Build tooling extracts authored style objects into
CSS artifacts, and runtime code only selects classes, splits component props, or assigns CSS custom
properties.

These calls emit CSS: `css`, `recipe`, `slotRecipe`, `keyframes`, `createTheme` and
`createGlobalTheme`. An application gets the CSS of a library only from the modules that its bundler
keeps (see [Publish global themes](./tokens-and-themes.md#publish-global-themes)).

Use direct package imports for extracted APIs:

```ts
import { css, recipe, slotRecipe } from "dx-styles";
```

Runtime helpers are also available from the package root. The low-level runtime entrypoint is
`dx-styles/runtime`, and static evaluation code uses `dx-styles/preeval-runtime`. Development checks
that a library calls in the browser are in `dx-styles/diagnostics` (see
[Diagnostics](./diagnostics.md)), and the function that describes a library in one file after its
build is in `dx-styles/manifest` (see [Styling manifest](./manifest.md)).
