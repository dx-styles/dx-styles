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
  every style rule that `css()`, `recipe()`, `slotRecipe()` and `createTheme()` emit. Only the
  semantic output model supports it. See [Cascade layer](#cascade-layer).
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

Every unlayered rule of the application wins, element selectors and resets included: an unlayered
`button { padding: 0; background: none; }` removes the padding and the background of every button
of the library. Put such rules in a layer declared before the library's one:

```css
@layer reset, dx;

@layer reset {
  button { padding: 0; background: none; }
}
```

Notes:

- `keyframes()` and `@keyframes` at the top level of a style stay outside the layer. They take no
  part in the cascade of element styles, and WyW scopes the keyframes of a style, and the references
  to them, only at its top level. Other at-rules inside a style go into the layer with it:
  `@keyframes` nested in `@media`, `@supports` or `@container`, and `@font-face`, `@property` or
  `@counter-style`. For a name defined in the layer and outside it, the unlayered definition wins.
- A `@layer` rule inside a style becomes a sublayer of the option's one: `@layer overrides` emits
  `dx.overrides`, which ranks below the rules of `dx` itself, not with the `overrides` layer of the
  application.
- In layers the priority of `!important` inverts: an `!important` declaration in the layer wins over
  an `!important` one outside it.
- The layer name is one or more CSS identifiers separated by dots, without escapes. A CSS-wide
  keyword (`inherit`, `initial`, `revert`, `revert-layer`, `unset`) is not a valid part. Any other
  value fails the build of every file that calls dx-styles.
- The atomic output model does not support the option: atom class names are shared between builds,
  so an atom in the layer and the same atom of a build without it would apply to one element at
  once.
- Cascade layers need Chrome 99, Edge 99, Firefox 97 or Safari 15.4, with WyW's stylis
  preprocessor. With `preprocessor: "none"` or a custom one, WyW emits the layer nested in the rule
  (`.button_b1abc{@layer dx{…}}`), which also needs CSS nesting: Chrome 112, Firefox 117 or
  Safari 16.5. Older browsers drop the rules inside `@layer` altogether.

The public entrypoints are:

- `dx-styles`
- `dx-styles/runtime`
- `dx-styles/preeval-runtime`
- `dx-styles/test-support`, a replacement of the whole root entry for tests (see
  [Testing without the plugin](#testing-without-the-plugin))

Extracted class names come from WyW's slug generation: with `displayName: true` they read as
`{displayName}_{slug}` (for example `button_bhhycyd`), and recipe/slot recipe entries append
readable scoped suffixes such as `button_bhhycyd__appearance-primary` (collapsed to short hashes
with `minifyClassNames: true`). For an unchanged source tree the names are deterministic across
rebuilds and machines.

The `dxs_` prefix never appears in extracted CSS. It marks class names composed outside
extraction: build-internal preeval references (visible in explain manifests) and the
`dx-styles/test-support` runtime mocks.

## Testing without the plugin

Tests often run without WyW. `dx-styles/test-support` replaces the whole `dx-styles` module there:
it exports every value of the root entry under the same name, and adds `cxTest` and
`resolveStyle(classNames)`, which returns the style object behind the class names its functions
gave. Replace the whole module rather than some of its exports:

- Bun 1.4 or later: `mock.module("dx-styles", () => testSupport)` before any module imports
  `dx-styles` (in a test preload, for example), with
  `import * as testSupport from "dx-styles/test-support"`.
- Vitest: `vi.mock("dx-styles", () => import("dx-styles/test-support"))`.
- Jest: `moduleNameMapper: { "^dx-styles$": "dx-styles/test-support" }`. dx-styles ships ES modules
  only, so let Babel transform it: `transformIgnorePatterns: ["/node_modules/(?!dx-styles/)"]`.
- Angular: a `paths` alias in `tsconfig.spec.json` that points `dx-styles` to the package's
  `dist/test-support` module.

Components of a kit built with dx-styles import `dx-styles/runtime` from their published modules.
Every subpath of the package has a `default` condition, so Jest in CommonJS mode resolves it
without a mapper. Such a kit ships ES modules that import their CSS files: under Jest, add the kit
to the `transformIgnorePatterns` exception and map `\.css$` to a stub module; under Vitest, list the
kit in `test.server.deps.inline`.
