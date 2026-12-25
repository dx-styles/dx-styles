# WyW Integration

`dx-styles` ships WyW processors through package metadata. Consumers configure the WyW plugin and
import extracted APIs from the package root.

```ts
import wyw from "@wyw-in-js/vite";
import { dxStylesProcessors } from "dx-styles";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    wyw({
      displayName: true,
      prefixer: false,
      processors: dxStylesProcessors({ cascade: { layer: "acme" } }),
    }),
  ],
});
```

`dxStylesProcessors()` returns its options under the key `dxStyles`, where the processors read them.
`prefixer: false` disables WyW's built-in stylis prefixer, which targets legacy IE-era browsers (see
[Getting Started](./getting-started.md)).

The `dxStyles` options are:

- `cascade` (default none): the library's layer, with the sublayers of its roles, the order
  statement and the kits it is built on. Only the semantic output model supports it. See
  [The cascade option](#the-cascade-option).
- `layer` (default none): the name of a cascade layer, such as `"dx"` or `"dx.components"`, for
  every style rule that `css()`, `recipe()`, `slotRecipe()`, `createTheme()` and
  `createGlobalTheme()` emit. Only the semantic output model supports it, and not together with
  `cascade`. See
  [Cascade layer](#cascade-layer).
- `minifyClassNames` (default `false`): collapse recipe and slot recipe class names to short
  hashes, and drop the style label of the atomic output.
- `output` (default `"semantic"`): the output model. `output: "atomic"` emits one shared class per
  declaration instead of one class per style, and fails the build when a style's result would
  depend on declaration order. It is tested with WyW's stylis preprocessor (the `preprocessor`
  option unset or `"stylis"`). See [Atomic output](./atomic-output.md).

Any other key under `processors.dxStyles` is a build error that lists the known keys: remove or
correct the key. The other keys of WyW's options are WyW's and are not checked.

## The config's types

dx-styles adds no key to WyW's `WywInJsProcessorOptions`, so `import "dx-styles"` no longer types
`processors.dxStyles`. A config written as a plain literal still compiles, with its `dxStyles`
value unchecked. `dxStylesProcessors(options)`, exported from the root entry and from
`dx-styles/test-support`, returns `{ dxStyles: options }` and types the options through its
parameter, so a misspelled key fails there:

```ts
import wyw from "@wyw-in-js/vite";
import { dxStylesProcessors } from "dx-styles";

wyw({ processors: dxStylesProcessors({ cascade: { layer: "acme" } }) });

// Next to another processor's options:
wyw({ processors: { ...dxStylesProcessors({ cascade: { layer: "acme" } }), other: { enabled: true } } });
```

## The cascade option

`cascade` gives a UI library one model of the cascade:

```ts
wyw({
  processors: dxStylesProcessors({
    cascade: {
      layer: "acme",
      sublayers: ["tokens", "themes", "contrast", "components"],
    },
  }),
});
```

- `layer`: the library's layer, the one name applications write in their statement. It takes the
  names of the 1.x `layer` option: CSS identifiers joined by dots, none a CSS-wide keyword.
- `sublayers` (default `["tokens", "themes", "components"]`): the sublayers in ascending
  priority. The three role names come in that order; extra names may go anywhere around them. Each
  name is one CSS identifier without dots, listed once.
- `after` (default `[]`): the layers of the
  [kits this build is built on](#a-kit-built-on-another-kit-cascadeafter).
- `preprocessor` (default `"stylis"`): what WyW's `preprocessor` is, for
  [builds without stylis](#builds-without-stylis-cascadepreprocessor).

`anchors` and `placement` are build errors: the library's CSS never names the application's layers.
Applications write [the statement](./using-a-library.md#the-applications-statement) that orders their
layers and the library's. Any other unknown key in `cascade` is a build error that lists the known keys.

### Roles and how calls reach them

dx-styles fixes three roles, routed by name, never by position:

- `tokens`: the defaults; a [`createGlobalTheme()`](./tokens-and-themes.md#global-themes) rule lands
  in `<layer>.tokens`, unless its option `sublayer` names another one.
- `themes`: the switchable themes; a `createTheme()` class lands in `<layer>.themes`, unless its
  option [`sublayer`](./tokens-and-themes.md#theme-options) names an extra sublayer.
- `components`: the component styles; every rule of `css()`, `recipe()` and `slotRecipe()` lands in
  `<layer>.components`.

`components.reset` is the one nested layer a style may open, `@layer reset { … }`, at any depth of
the style (inside `&:hover`, `& > a` and so on). It ranks below every rule of `components` itself,
for the rules a library scopes to its own parts. Write an at-rule such as `@media` or `@supports`
inside the layer, `"@layer reset": { "@media …": { … } }`, and not around it: Lightning CSS, which
minifies the CSS in Vite 8, moves a later `@layer reset` rule in front of the second form, which then
wins over it, and nothing reports it. Write the selectors inside the layer with `&` (`& > *`):
CSS nesting reads a selector without `&` there as a descendant of the style. Such a rule also
reaches elements that the application, or a base kit's component, puts inside the part. A kit built
on another kit ranks above it, so its reset takes those styles from the base's component: put what
only the part needs on `&` in the part's own style.

`keyframes()` and `@keyframes` at the top level of a style stay outside layers. Any other nested
layer in a style is a build error: another name, a dotted name or a name list, an anonymous
`@layer { … }`, a `@layer` inside `reset`, or a `@layer a, b;` statement. Rename such a layer
`reset` if it normalizes the library's own parts, or keep the 1.x `layer` option for free nested
names.

### Extra sublayers

- A second theme axis that must win, such as a high-contrast theme over the colour scheme, goes in
  a sublayer between `themes` and `components`: `["tokens", "themes", "contrast", "components"]`.
  `createTheme(tokens, values, { sublayer: "contrast" })` writes there. Its range is `themes` and the
  sublayers between `themes` and `components`; any other name is a build error. The range of
  `createGlobalTheme()` is every sublayer before `components`.
- Every package of one library builds with the same `layer` and the same `sublayers`, from one shared
  constant, and publishes the same [`"dx-styles".layers`](#a-kit-built-on-another-kit-cascadeafter). The
  list that loads first sets the order: after a list without `contrast`, the `contrast` of another package
  ranks above `components`, and nothing reports it.
- CSS that a library writes by hand and that ranks below its components goes in a sublayer before
  `components`, such as `base` in `["tokens", "base", "themes", "components"]`, as
  `@layer acme.base { … }` in a file that opens with the library's statement (below). It then keeps
  its place whatever loads first, applications write nothing for it, and a kit built on the library
  with `cascade.after` ranks above it.
- Names after `components`, such as `utilities`, take no call. A library fills them with CSS it
  writes, in dotted names (`@layer acme.utilities { … }`), never in nested syntax, which Lightning
  CSS reorders under an application statement that names the bare layer.
- A library's own CSS opens with the statement its build writes, its chain included, so that a file
  loaded before any dx-styles module declares the sublayers in their order. Generate that line from
  the constant that feeds `cascade.sublayers`:

  ```ts
  export const sublayers = ["tokens", "themes", "components", "utilities"] as const;
  export const statement = `@layer acme { @layer ${sublayers.join(", ")}; }`;
  ```

  A kit with `cascade.after` puts every layer below it first, base first: the entries of its
  `"dx-styles".layers` field without the last one, for example
  `@layer acme, northwind; @layer contoso { @layer tokens, themes, components; }`.

  A file with an `@import` keeps that line in a file of its own and imports it first, as in
  `@import "./layers.css"; @import "./text.css";`: browsers ignore an `@import` that follows a block.
  Lightning CSS's own bundler keeps only the last import of a file that is imported twice. If two
  files that it bundles need the line, import them from JavaScript, each opening with the line.

The rules that a style cannot carry in every build go into a hand-written CSS file inside the
library's layer: `@position-try`, `@font-face`, `@property`, `@counter-style`, `@page`,
`@font-feature-values` and `@font-palette-values` inside `@layer acme.components { … }`, and
`@keyframes` at the top level.

### The order statement

Every CSS module that dx-styles emits with `cascade` opens with the statement of its sublayers,
before its first layered rule:

```css
@layer acme { @layer tokens, themes, components; }
```

The order of the library's sublayers then does not depend on which module loads first, if
[all its packages have one list](#extra-sublayers). The statement stands once in a module. A minifier
that understands layers may merge or rewrite the statements; the order they declare stays, with
Lightning CSS, esbuild, and cssnano from 7.0.5. Minify the library's CSS, and that of an application
that uses it, with one of these. clean-css 5 drops the statement with a warning, and the order with it.
An older cssnano keeps only the last of the equal statements in a file, with no warning, so a file of
several modules can lose the order.

A dotted layer keeps its dots: `cascade: { layer: "vendor.acme" }` gives
`@layer vendor.acme { @layer tokens, themes, components; }` and blocks such as
`@layer vendor.acme.components { … }`. A user of a dotted 1.x `layer` keeps `layer`, which writes
the same layer blocks as in 1.7, or moves to `cascade` with the same name and gets the roles and the
statement.

### A kit built on another kit: `cascade.after`

A kit built on another kit has a layer of its own after its base's. It lists the base's layer in
`cascade.after`, and every library layer below it comes first in its statement, base first:

```ts
// northwind, built on acme
dxStylesProcessors({ cascade: { layer: "northwind", after: ["acme"] } });
// @layer acme; @layer northwind { @layer tokens, themes, components; }
```

Each entry is a layer that a package in this package's `dependencies` or `peerDependencies`
publishes in its `package.json`:

```json
{
  "name": "northwind",
  "peerDependencies": { "acme": "^2.0.0" },
  "dx-styles": { "layers": ["acme", "northwind"] }
}
```

The `"dx-styles"` field lists the layers the kit's CSS declares, base first, each a full
`cascade.layer` name with its dots, ending with the kit's own. When the field is present, the build
checks that it equals what the build declares, and its message gives the value to write. So the
field cannot name a top-level layer that the kit only writes by hand (`acme-base`, `acme-final`),
and `after` gives no order between that layer and the kits built on this one (see
[One top-level layer per build](#one-top-level-layer-per-build)). A kit that no one builds on needs
no field. contoso, built on northwind, writes `after: ["northwind"]` and gets
`@layer acme, northwind; @layer contoso { @layer tokens, themes, components; }`: the build reads acme
from northwind's field, and acme's own list from acme's folder.

The field's reading rule holds for all of 2.x:

1. `"dx-styles"` is an object. A reader ignores the keys it does not know.
2. `layers` keeps its meaning: the layers the kit's CSS declares, base first, ending with its own.
3. A `"dx-styles"` value that is not an object, a `layers` value that is not a non-empty list of
   CSS layer names, and a `layers` list that names a layer twice are build errors that name the
   package. An object without `layers` publishes no layers.

`cascade.after` names only layers that a dependency publishes, never an application layer, this
build's own layer, a name inside it or around it, or a sublayer of a published layer
(`acme.components`). A cycle among the published lists, a published chain that holds this build's
own layer, and a compiled file that belongs to no package are build errors, each with the fix. A
dependency built with dx-styles 1.x or another tool publishes no field: a layered one is ordered by
the application's statement, and over an unlayered one this build stays unlayered until that kit's
CSS is in a layer. A base listed only in `devDependencies` belongs in `peerDependencies`.

A kit further down a chain may list the whole chain, with each base in `peerDependencies`, which
needs no transitive read: `after: ["acme", "northwind"]` gives the same statement as
`["northwind"]` while each base's field is current. Under Yarn PnP, a kit provides its bases' peers.
Kits that do not build on each other keep the order in which they are listed, and on a page they
rank in the order the page first loads them.

The build finds the package of a compiled file as the nearest `package.json` above it that has a
`name`, and each dependency's `package.json` in `node_modules` upward from the package, never
through `exports`. The walk passes a `package.json` that has neither a name nor dependencies. It
stops with no package at one without a name that declares dependencies or workspaces, and at a
`node_modules` folder; the build then fails and names the file where it stopped. It reads them once
per build process: an edit of a kit's `"dx-styles"` field reaches a running dev server after a
restart. In Next.js, also delete `.next`, which keeps compiled modules between runs.

dx-styles 2.0 has no build route for utilities: write them by hand in `@layer acme.utilities { … }`,
in a file that opens with the library's statement (see [Extra sublayers](#extra-sublayers)). A
second build of the package whose `cascade.layer` lies inside the last entry of the package's field,
such as `"acme.utilities"`, is checked against that entry's chain. Its modules do not import the
library's statement: an application that loads such a module first ranks `acme.utilities` below
the main sublayers.

A base's `!important` declarations, in a component rule or a theme value, beat every declaration
of the kits built on it, their own `!important` included. A base that wants a downstream to
override such a value reads it from a token (`background-color: var(--acme-chip-bg, …) !important`)
that the downstream sets with a normal declaration in its own layer.

### At-rule keys that stylis breaks

With stylis, two at-rule keys are build errors under `cascade`:

- a `@keyframes` key whose name is not `:global(…)` inside a nested key of a style: WyW renames the
  rule there but not the animations that use it. Write it at the top level of the style, or use
  `keyframes()`. A `:global(…)` name is not renamed and runs at any depth.
- a `@font-feature-values` key: stylis drops its `@styleset`, `@stylistic` and `@swash` blocks.

A `@scope (.acme-root)` key under stylis gives `@scope (.acme-root) { .x { … } }`: it styles the
style's element inside a `.acme-root`.

### One top-level layer per build

Every style rule of a build sits in `cascade.layer`; keyframes stay outside layers. Against each
application layer the library's rules all lose or all win, and unlayered application CSS always
wins. Applications override a library from their own layers or from unlayered CSS, never by writing
into the library's sublayers. For a trailing layer of the library (`acme-final`), hand-written CSS
in its own top-level layer, ordered by the application's statement.

Hand-written CSS below the components belongs in [a sublayer](#extra-sublayers). It needs a lower
top-level layer, such as `acme-base`, only when an application's layer must rank between it and the
components. Such an application writes a statement that names all three,
`@layer acme-base, app-base, acme;`: a layer that its statement leaves out ranks above those it
names.

The build's CSS does not name `acme-base`: when a component's CSS loads first, `acme-base` ranks
above the components. In an application without layers of its own, one of these keeps the order:

- One stylesheet for the whole library, which opens with `acme-base`: the library's entry imports
  the hand-written file before everything else. When a kit built on the library loads before that
  stylesheet, `acme-base` ranks above the components of both.
- A package of its own for that CSS, which publishes `"dx-styles": { "layers": ["acme-base"] }`. The
  library depends on it and builds with `after: ["acme-base"]`. Kits built on the library then keep
  the order too.
- A documented statement that the application writes, `@layer acme-base, acme;`.

Name the top-level layer after whose CSS it is (`acme`, `acme-ui`), avoid the usual layer words of
applications (`properties`, `theme`, `base`, `components`, `utilities`, `reset`, `app`), and dot it
to sit inside a vendor layer (`vendor.acme`). It need not equal the class prefix.

### The host matters twice

For a kit author the host matters twice: in the kit's own build, and in every application that
imports the kit's CSS. The default builds of Vite 8, Rsbuild 2 and Rspack 2, and those of Next.js with
Turbopack for the stylesheets that the application imports, rewrite an authored `:dir(rtl)` to
`:is(:lang(…))`, which follows the page's language.
[RTL authoring](./rtl.md#browsers-and-build-targets) says which builds rewrite the sides of `$rtl`.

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
relative priority. Build [every package of the library](#extra-sublayers), and its themes, with the same
layer: themes outside the layer would win over every component rule. An application that uses layers of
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
  `@counter-style`. For a name defined in the layer and outside it, the unlayered definition wins,
  with two exceptions. An `@font-face` rule replaces another of its family only when `font-weight`,
  `font-style` and `font-stretch` are equal: beside a library's rule for `400`, an unlayered one for
  `100 900` does not change text at 400. Of `@font-palette-values` rules with one name and family,
  the last in the document wins.
- A `@layer` rule inside a style becomes a sublayer of the option's one: `@layer overrides` emits
  `dx.overrides`, which ranks below the rules of `dx` itself, not with the `overrides` layer of the
  application. Write an at-rule inside such a layer and not around it, for
  [the same reason as in `reset`](#roles-and-how-calls-reach-them).
- In layers the priority of `!important` inverts: an `!important` declaration in the layer wins over
  an `!important` one outside it.
- The layer name is one or more CSS identifiers separated by dots, without escapes. A CSS-wide
  keyword (`inherit`, `initial`, `revert`, `revert-layer`, `revert-rule`, `unset`) is not a valid part. Any other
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
- `dx-styles/diagnostics`, development checks that a library calls in the browser (see
  [Diagnostics](./diagnostics.md))
- `dx-styles/manifest`, which makes a library's [styling manifest](./manifest.md) after its build
- `dx-styles/test-support`, a replacement of the whole root entry for tests (see
  [Testing without the plugin](#testing-without-the-plugin))

Extracted class names come from WyW's slug generation: with `displayName: true` they read as
`{displayName}_{slug}` (for example `button_bhhycyd`), and recipe/slot recipe entries append
readable scoped suffixes such as `button_bhhycyd__appearance-primary` (collapsed to short hashes
with `minifyClassNames: true`). For an unchanged source tree the names are deterministic across
rebuilds and machines.

When WyW's `classNameSlug` is unset, dx-styles mixes the `name` of the nearest `package.json` above
the style module that has one, and the module's path within that package, into the hash of every
name that WyW's slug makes: classes, `createVar()` properties and keyframes names. Two kits with one
file layout then share no hashed name, and the names do not depend on which folder a build takes as
its WyW root. The walk passes a `package.json` that has neither a name nor dependencies, and stops
with no package at one without a name that declares dependencies or workspaces, and at a
`node_modules` folder. A module with no package keeps WyW's name; give the package a name to salt
it. A set `classNameSlug` decides alone: `"[title]_[hash]"` with `displayName: true` and `"[hash]"`
without it give WyW's unsalted names. A kit whose versions may share a page sets `classNameSlug`
with its package name and major version, for example `"acme-2_[title]_[hash]"`. The build reads
each `package.json` once per process: a renamed package reaches a running dev server after a
restart. In Next.js, also delete `.next`, which keeps compiled modules between runs.

The `dxs_` prefix never appears in extracted CSS. It marks class names composed outside
extraction: those of [a file that the plugin did not see](./getting-started.md#a-class-without-css),
build-internal preeval references (visible in explain manifests) and the `dx-styles/test-support`
runtime mocks.

## Testing with the plugin

Vitest takes the plugin from the Vite config, and tests then get the classes and the CSS of the build.
Vitest 5 keeps transformed modules between runs, but not the CSS that the plugin made from them, so the
second run stops at `Cannot find module '/button.wyw-in-js.css'`. Turn that cache off:

```ts
// vitest.config.ts
import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [wyw({ displayName: true, prefixer: false })],
  test: { css: true, environment: "jsdom", fsModuleCache: false },
});
```

Vitest 4 needs no `fsModuleCache`. `css: true` and jsdom 31 or later are for tests that read computed
styles.

## Testing without the plugin

Tests often run without WyW. `dx-styles/test-support` replaces the whole `dx-styles` module there:
it exports every value and type of the root entry under the same name, and adds `cxTest` and
`resolveStyle(classNames)`, which returns the style object behind the classes that its `css()`,
`recipe()` and `slotRecipe()` gave. Any other class, such as that of a theme, is an error. It never
prints the [warning about a call without CSS](./getting-started.md#a-class-without-css).
Replace the whole module rather than some of its exports:

- Bun 1.4 or later: `mock.module("dx-styles", () => testSupport)` before any module imports
  `dx-styles` (in a test preload, for example), with
  `import * as testSupport from "dx-styles/test-support"`.
- Vitest: `vi.mock("dx-styles", () => import("dx-styles/test-support"))`.
- Jest: `moduleNameMapper: { "^dx-styles$": "dx-styles/test-support" }`. dx-styles ships ES modules
  only, so let Babel transform it: `transformIgnorePatterns: ["/node_modules/(?!dx-styles/)"]`.
- Angular: a `paths` alias in `tsconfig.spec.json` that points `dx-styles` to the package's
  `dist/test-support` module.

No CSS is loaded there, so test the attributes and the classes that the styles need:

```ts
expect(popup.matches(select.popup.when.open)).toBe(true); // the component writes data-state="open"
expect(popup.className).toContain(selectStyles({ size: "sm" }).popup); // the component got size="sm"
```

Components of a kit built with dx-styles import `dx-styles/runtime` from their published modules.
Every subpath of the package has a `default` condition, so Jest in CommonJS mode resolves it
without a mapper. What such a kit needs in the config of a test runner:
[Tests](./using-a-library.md#tests).

## `:global()` keys

WyW's `:global()` handling keeps only the selector inside `:global(…)`. With stylis and `cascade`,
a style key is a build error when an item of its selector list holds `:global(<selector>)` followed
by more text (a pseudo-class, a pseudo-element, a combinator, `&`, a second `:global()`), text
before it other than `&`, a nested selector key inside it, or when it sits
below a selector key. Write such selectors as keys of a `":global()"` block at the top level of the
style or inside an at-rule key. The keys of a block are already global selectors: a `:global()` in
either spelling below a block is a build error.

These forms are build errors as well, since WyW turns each into a rule for the whole page, for the
wrong element or with no selector, turns it into CSS that breaks the rules after it, or drops the
whole style:

- `&:global(<selector>)` with no space after `&`: write `&.acme-on`;
- `& :global(.acme-a, .acme-b)`: write `& :global(.acme-a), & :global(.acme-b)`;
- a list with both `:global(…)` and `& :global(…)`, also with `:global() .acme-a` for the first: write
  two keys;
- `:global()` with something before it, inside its brackets or right after it, or as one item of a
  list, and a second `:global(…)` after it: the key of a block is `":global()"` alone, and with one
  selector after a space, `":global() .acme-chip"`, it is that selector;
- a declaration directly in a block, also inside an at-rule key there: write it under a selector;
- `&` in a key that stands directly in a block, and below such a key any `&` but one at the start of
  a selector (`.acme-b &`, `& + &`): write the whole selector as a key of the block. In a style with
  `$rtl`, `:dir(rtl) &` below a key of the block stays allowed;
- below a `":global() .acme-chip"` key, any `&` but one at the start of a selector: write the whole
  selector as a key of a `":global()"` block, or, if it needs `&` for the style's element, as a key
  without `:global()` (`.acme-page .acme-dark &`). For `:dir(rtl) &` write `&:dir(rtl)`;
- `&` inside `:global(…)`: write it outside the brackets, `.acme-dark &` for a condition on an
  ancestor or `&.acme-on` for a state of the element;
- a `:global(` whose bracket never closes: close it;
- a quote or a round bracket without its pair in a comment inside `:global(…)`, which WyW reads as
  part of the selector: remove the comment, or that character from it.

```ts
export const base = css({
  "@layer reset": {
    ":global()": {
      ".acme-chip": { margin: 0, "&:hover": { margin: 1 } },
    },
  },
});
```

One `:global(<selector>)` key with only declarations and at-rule keys inside, a list of globals,
`& :global(<selector>)` without nested selector keys, `":global() .acme-chip"` with `&` only at the
start of the keys below it, `@keyframes :global(<name>)` and `:global(…)` names in `animation` values
stay allowed. The 1.x `layer` option and builds without `cascade` still compile the failing forms as
before, except a `:global(` whose bracket never closes, which is [an error in every
build](./authoring.md).

## Builds without stylis: `cascade.preprocessor`

The processors cannot see WyW's own `preprocessor` setting, so `cascade.preprocessor` says what it
is. With `"none"` (WyW's `preprocessor: "none"`, or a custom preprocessor that leaves nested
statements in place), WyW nests each layer in its style rule, which needs CSS nesting in the browser
or a minifier that lowers it, and dx-styles checks the keys of each style for it.

Nothing reports a build that runs WyW's `none` with `cascade.preprocessor` left at `"stylis"`: the
keys below are then not refused.

Under `"none"`, an at-rule key in a style, at any depth, is a build error unless it is `@media`,
`@supports`, `@container`, `@layer` or `@starting-style`: other at-rules are not allowed inside a
style rule, and browsers drop them there. `@scope` is refused too, since nested in the style rule it
styles matching elements inside the styled element. Use `keyframes()` for animations, and a
[hand-written file](#extra-sublayers) for the rest. `:global()` rules need stylis: under `none` their text reaches
the browser, which drops them.

Two nested keys that each ask for an element around the styled one, such as `.a &` in `.b &`, match in
either order under `"none"`, and with stylis only where the inner one is further out. [One key for
both](./parts.md#handles) means the same in every build.

## Two dx-styles configurations in one build

Two WyW plugin instances, each with its own `cascade`, work in one Vite build when every module is
matched by exactly one instance (an unfiltered instance placed before the kit's moves the kit's
rules into its own layer, with no error), when the instances agree on every option that shapes a
name (`displayName`, `classNameSlug`, `minifyClassNames`), and when the application's statement
orders both top-level layers. The Next.js integration gives one set of loader options to every
module outside `node_modules`, so a kit compiled from its sources in a Next.js application gets the
application's `cascade`. A copied Svelte kit keeps its styles in `.ts` modules.

## What is tested

The tests of dx-styles build with WyW's integrations for Vite, Rollup and Next.js, with Turbopack and
webpack, and with its CLI. For 2.0 one application was also built by hand with Rsbuild, Rspack, Parcel,
esbuild and webpack outside Next.js, and its page compared in Chromium with that of Vite 8. The tests do not
repeat that. Packagers such as tsup never ran.

Some of these need a setting:

- Parcel does not read the `exports` of a package by default, so it does not find `dx-styles/runtime`. Turn
  that on in `package.json`: `"@parcel/resolver-default": { "packageExports": true }`.
- Rspack, and webpack outside Next.js, write no CSS for the styles of a `.js` file in a package with
  `"type": "module"`, and the page fails with `require is not defined`. Give `@wyw-in-js/webpack-loader` the
  option `cssImport: "import"`.
