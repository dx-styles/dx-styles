# WyW Integration

`dx-styles` ships WyW processors through package metadata. Consumers configure the WyW plugin and
import extracted APIs from the package root.

```ts
import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    wyw({
      displayName: true,
      prefixer: false,
      processors: {
        dxStyles: {
          minifyClassNames: false,
        },
      },
    }),
  ],
});
```

The processor option namespace is `dxStyles`. `prefixer: false` disables WyW's built-in stylis
prefixer, which targets legacy IE-era browsers (see [Getting Started](./getting-started.md)).

The `dxStyles` options are:

- `layer` (default none): the name of a cascade layer, such as `"dx"` or `"dx.components"`, for
  every style rule that `css()`, `recipe()`, `slotRecipe()` and `createTheme()` emit. See
  [Cascade layer](#cascade-layer).
- `minifyClassNames` (default `false`): collapse recipe and slot recipe class names to short
  hashes, and drop the style label of the atomic output.
- `output` (default `"semantic"`): the output model. `output: "atomic"` emits one shared class per
  declaration instead of one class per style, and fails the build when a style's result would
  depend on declaration order. It is tested with WyW's stylis preprocessor (the `preprocessor`
  option unset or `"stylis"`). See [Atomic output](./atomic-output.md).

## Cascade layer

Without a layer, an extracted rule and an application rule compete by specificity and then by
stylesheet order. A single application class has the specificity of a style class, so it wins only
when its stylesheet comes later, which the bundler decides (a lazy-loaded chunk adds its CSS last).
It never wins over a state selector such as `&[data-disabled]`, which has a higher specificity.

With `layer: "dx"` each rule is emitted inside `@layer dx { ... }`. Styles outside any layer win
over styles in a layer, whatever their specificity and order, so a class that an application passes
to a component overrides the component's styles:

```css
/* extracted */
@layer dx {
  .button_b1abc__base { color: navy; }
  .button_b1abc__base[data-disabled] { color: gray; }
}

/* application, in any order */
.danger-button { color: crimson; }
```

Within the layer the rules keep their order and specificity, so styles of a library keep their
relative priority. Build every package of the library, and its themes, with the same layer:
themes outside the layer would win over every component rule. An application that uses layers of
its own sets their order with a statement such as `@layer dx, app;`.

Notes:

- `@keyframes`, from `keyframes()` and inline in a style, stay outside the layer. They take no part
  in the cascade of element styles, and WyW scopes inline keyframes only outside it.
- In layers the priority of `!important` inverts: an `!important` declaration in the layer wins over
  an `!important` one outside it.
- Cascade layers need Chrome 99, Edge 99, Firefox 97 or Safari 15.4. Older browsers drop the rules
  inside `@layer` altogether.

The public entrypoints are:

- `dx-styles`
- `dx-styles/runtime`
- `dx-styles/preeval-runtime`

Extracted class names come from WyW's slug generation: with `displayName: true` they read as
`{displayName}_{slug}` (for example `button_bhhycyd`), and recipe/slot recipe entries append
readable scoped suffixes such as `button_bhhycyd__appearance-primary` (collapsed to short hashes
with `minifyClassNames: true`). For an unchanged source tree the names are deterministic across
rebuilds and machines.

The `dxs_` prefix never appears in extracted CSS. It marks class names composed outside
extraction: build-internal preeval references (visible in explain manifests) and the
`dx-styles/test-support` runtime mocks.
