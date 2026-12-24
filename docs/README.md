# dx-styles Docs

`dx-styles` is a compiler-backed CSS-in-TS package for deterministic static CSS extraction.

The authoring API is small:

- `css(...)` for static style objects and composition.
- `keyframes(...)` for shareable animation names.
- `recipe(...)` for one-element variant selectors.
- `slotRecipe(...)` for multipart variant selectors.
- `splitRecipeProps(...)` and `splitSlotRecipeProps(...)` for variant-driven component props.
- `createTokenContract(...)`, `createTheme(...)`, `createGlobalTheme(...)`, and `assignVars(...)` for
  CSS variable contracts.
- `createVar(...)` and `setVar(...)` for single CSS variables, and `varName(...)`, `parseVarRef(...)`,
  `fallbackVar(...)` and `emptyValue` for the references that they and contracts hold.
- `defineParts(...)` for the public classes and the states of a component, and `extendParts(...)` to
  add to those of another module.
- `variantAttributes(...)` for the chosen variants as attributes, which an application can select.
- `cx(...)` for runtime class name joining without creating CSS.

## Guides

- [Getting started](./getting-started.md)
- [Authoring styles](./authoring.md)
- [Keyframes](./keyframes.md)
- [Recipes](./recipes.md)
- [Slot recipes](./slot-recipes.md)
- [Tokens and themes](./tokens-and-themes.md)
- [Parts and states](./parts.md)
- [Runtime values](./runtime-values.md)
- [RTL authoring](./rtl.md)
- [WyW integration](./wyw-integration.md)
- [Styling manifest](./manifest.md)
- [Diagnostics](./diagnostics.md)
- [Atomic output](./atomic-output.md)
- [Explain tooling](./explain.md)
- [Release process](./release-process.md)

## Migration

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
