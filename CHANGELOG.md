# dx-styles

## 2.0.0

### Major Changes

- [#131](https://github.com/dx-styles/dx-styles/pull/131) [`55ccad1`](https://github.com/dx-styles/dx-styles/commit/55ccad1920c7ae0266c7fc66608d1c5df288f2cf) Thanks [@Anber](https://github.com/Anber)! - A component library can now declare what applications may restyle: public parts and their states, custom properties with defaults, and themes. One cascade layer can hold all of its styles.

  **Coming from 1.x.** Most projects should need few of the changes below, or none. Update dx-styles, run the type check, the build and the tests, and look their messages up in [Migrating from dx-styles 1.x](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md). For six months, 1.x gets fixes for regressions and security problems.

  **Breaking: changes that give no message.** Read these in any case.
  - Classes, `createVar()` properties and keyframes have new hashed names. Update the CSS and the snapshots that hold one. The properties of token contracts and most atomic classes keep theirs, and a build that already sets WyW's `classNameSlug` keeps all but the atomic classes that `$rtl` mirrors. Some `dxs_` classes of tests without the build plugin change too.
  - `$rtl: true` writes logical properties, such as `padding-inline-start` for `paddingLeft`, in place of a second rule for `:dir(rtl)`. If you or a library of yours use it, read [Right-to-left](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md#right-to-left): where one class of an element sets a side with `$rtl` and another sets it without, a right-to-left page now gets both sides, and some left-to-right pages change too.
  - An application on 1.7.1 or older loses the values that it gives to tokens with a default in a library on 2.0. It needs 1.7.2 or 2.0.
  - `button({ size: ["sm"] })`, a call with a list or an object for a variant, selects nothing. 1.x took it for `"sm"`.
  - `css(base).concat(" is-open")` keeps `is-open`, which 1.x lost, or stops the build with a message such as `base is not a function`. Write `cx(css(base), "is-open")`.
  - With WyW's `preprocessor: "none"` or a function of your own, an `@media` key or another nested key wins over a declaration after it, as in other builds.
  - In the atomic output, `WebkitTextStrokeWidth` and `WebkitTextStrokeColor` win over a rule of your own with one class.
  - In `dx-styles/test-support`, `css()`, `recipe()` and `slotRecipe()` keep the classes of the style handles that they compose, so snapshots change.

  **Breaking: errors where 1.x built.** Each one says what is wrong, and the migration guide has what to write for most of them.
  - An unknown key in the config of a recipe, in the options of `createTokenContract()`, or under `processors.dxStyles`, and a value of a wrong type there, such as `minifyClassNames: "true"`.
  - A selector, an at-rule or a value with an open bracket or string, or with `//`, such as `"calc(1px"` or `"red // brand"`, in a style, keyframes or a theme. Text with an object or `undefined` in it, such as `"& undefined"`. In a theme also a comment and a last `;`.
  - A number other than `0` on a custom property or in a theme. 1.x added `px`. Write `"8px"`, or `"8"` for a number without a unit.
  - A variable in the place of a key: `css({ [gap]: "8px" })`. Write `css({ ...setVar(gap, "8px") })`.
  - A theme value that reads its own property: `{ bg: tokens.bg }`.
  - In a contract, a name with a character other than letters, digits, `-` and `_`, such as `"0.5"` or `"1/2"`, and a group with a key that starts with `$`.
  - In `assignVars()`, `createTheme()`, `setVar()` and `varName()`, a leaf in which they find no name, such as `"10"` or `"var(--a b)"`. In a component the build does not see it, and the call throws in the browser. `setVar()` and `varName()` take only a string.
  - `paddingLeft` or another side under `$rtl`, in a style or recipe that also sets `direction` or a vertical `writingMode`.
  - In the atomic output, a selector key with `:global(` that is no `":global()"` block, a longhand of `WebkitTextStroke` before the shorthand, and a side with `$rtl` in one place of a recipe and without it in another.
  - The layer name `revert-rule` in the options, and the property `--dx-styles-empty`.

  **Breaking: types.** Contracts are read only, `ContractValues<T>` takes strings or `0`, `assignVars()`, `setVar()` and `varName()` return narrower types, and style handles are typed by their recipe, so a misspelled axis, value or slot is an error. `import "dx-styles"` no longer types its options in WyW's config: `dxStylesProcessors()` does. With `exactOptionalPropertyTypes`, `RecipeVariantProps` holds `undefined`.

  **New.** You can move without any of it.
  - [The `cascade` option](https://github.com/dx-styles/dx-styles/blob/main/docs/wyw-integration.md#the-cascade-option) puts a library's tokens, themes and components into one cascade layer, in one order whatever module loads first. A library built on another names the layer of that one in `after`.
  - [Parts and states](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md): `defineParts()` declares the public classes of a component and the states that it shows, `extendParts()` adds parts and states to a component of another package, and recipes over parts give each element its public class. `variantAttributes()` returns the variants as attributes, for selectors such as `.acme-select__popup[data-size="md"]`.
  - [Token contracts](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#leaves) with defaults, names of their own, kebab-case or hashed names, and descriptions.
  - [Global themes](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#global-themes) on a selector with `createGlobalTheme()`, and [options of `createTheme()`](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#theme-options): a class name of its own, a partial theme, a sublayer, and more declarations.
  - [References](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#references) from code: `parseVarRef()`, `fallbackVar()` and `emptyValue`.
  - [`checkCascade()`](https://github.com/dx-styles/dx-styles/blob/main/docs/diagnostics.md) in `dx-styles/diagnostics` reports in development when the page puts the library's layer in a wrong place.
  - [`collectStylingManifest()`](https://github.com/dx-styles/dx-styles/blob/main/docs/manifest.md) in `dx-styles/manifest` returns what a library lets others style, for one JSON file. The function is stable. The format of the file is experimental: a minor release may change it.
  - In development, a call that the build plugin did not process [warns in the console](https://github.com/dx-styles/dx-styles/blob/main/docs/getting-started.md#a-class-without-css).
  - `dx-styles/test-support` has every value and type of the package root.

  **Page size.** Style handles no longer load the code of `css()`: `createRecipeStyleHandles()` is 454 bytes in place of 1712, minified and gzipped with Vite 8.4. `cx` and compiled recipes stay about the same, or get about 700 bytes smaller with Vite 8.0 and 8.1. `setVar()` and `assignVars()` check more and are about 300 bytes larger with Vite 8.4. Without the build plugin, as in tests, the calls carry more checks and are larger.

  This version has every change of 1.7.2. The guides are rewritten, with pages on [using a library](https://github.com/dx-styles/dx-styles/blob/main/docs/using-a-library.md) and on [publishing one](https://github.com/dx-styles/dx-styles/blob/main/docs/publishing-a-library.md).

## 1.7.2

### Patch Changes

- [#82](https://github.com/dx-styles/dx-styles/pull/82) [`36b9571`](https://github.com/dx-styles/dx-styles/commit/36b95717bdd0a555e147f22ee2c3cf5056d84c47) Thanks [@Anber](https://github.com/Anber)! - `assignVars()` and `createTheme()` accept a token contract with groups that another version of dx-styles typed, such as the contract of a library built with a newer one, and check its values. Before, TypeScript rejected the call. Both functions have two signatures now, and TypeScript asks for a type in three rare places where it did not before: for the parameters of a function declared as `typeof assignVars`; for an exported constant such as `export const setAcme = assignVars<AcmeShape>` in a project that emits declarations; and for `assignVars` passed to a generic wrapper and then called with a contract that has groups, where `wrap(assignVars<AcmeShape>)` works. The same holds for `createTheme`.

- [#64](https://github.com/dx-styles/dx-styles/pull/64) [`9a8fb83`](https://github.com/dx-styles/dx-styles/commit/9a8fb83e081872e8508b6c5284be6a5387cc9a33) Thanks [@Anber](https://github.com/Anber)! - Document build settings and limits that 1.7 users can hit. Builds that target browsers without `:dir()` (Vite 8's default build, Next.js with Turbopack, Rsbuild, Parcel with some browserslists) rewrite `$rtl`'s selector into `:lang()`, so it follows the page's language instead of its direction: the RTL guide now gives the setting that keeps `:dir()` for each tool, and how to write right-to-left values in rules inside `:global()`, where `$rtl` does not work. The WyW integration guide now explains how to salt the hashed names of a library so that two libraries with the same file layout do not share names, where the application's layer statement goes, and how two libraries in a chain are ordered. The keyframes guide now says where an inline `@keyframes` block works. No code or output changes.

- [#82](https://github.com/dx-styles/dx-styles/pull/82) [`c77c8af`](https://github.com/dx-styles/dx-styles/commit/c77c8af473bdab100dac2f2392a1b9ad1a9c431b) Thanks [@Anber](https://github.com/Anber)! - `assignVars()`, `createTheme()`, `setVar()` and `varName()` read a token contract whose leaves carry a fallback, such as `var(--acme-radius, 4px)` or `var(--acme-button-bg, var(--acme-color-primary))`: the contract of a library built with a newer dx-styles. They take the property name from the leaf and do not check its fallback, which the build of the library has checked. Before, `assignVars()` skipped such a leaf without an error or set a property with a broken name, `createTheme()` failed or wrote the broken name, and `setVar()` and `varName()` failed. Plain `var(--name)` leaves give the same output as before. A name that ends in whitespace, as in `var(--acme-gap )`, is now read without it.

- [#82](https://github.com/dx-styles/dx-styles/pull/82) [`facd2d5`](https://github.com/dx-styles/dx-styles/commit/facd2d54954819f3610d8b11e3ffd36e0e10809b) Thanks [@Anber](https://github.com/Anber)! - `dx-styles/runtime` has a `default` condition next to `import`, so Node's `require` and Jest in CommonJS mode resolve it from the published modules of a kit built with recipes.

## 1.7.1

### Patch Changes

- [#62](https://github.com/dx-styles/dx-styles/pull/62) [`617bb6f`](https://github.com/dx-styles/dx-styles/commit/617bb6f38388510aec9d371096a317670301e67b) Thanks [@Anber](https://github.com/Anber)! - Stop installing `@wyw-in-js/transform` with dx-styles. No published file of the package imports it: the build runs the copy that your WyW integration (`@wyw-in-js/vite`, `@wyw-in-js/nextjs` and the like) installs. As a dependency of dx-styles it added about 40 packages, some of them under licenses other than MIT, to the production dependencies of every project that depends on dx-styles. Keep the integration at 2.7.2 or newer, as before.

## 1.7.0

### Minor Changes

- [#50](https://github.com/dx-styles/dx-styles/pull/50) [`e420b53`](https://github.com/dx-styles/dx-styles/commit/e420b536eee4e220ceabf6ab4ffe0c567f479230) Thanks [@BarkovskiyMaxim](https://github.com/BarkovskiyMaxim)! - Add a cascade layer option. With `processors.dxStyles.layer: "dx"`, the rules of `css()`, `recipe()`, `slotRecipe()` and `createTheme()` are emitted inside `@layer dx`, so unlayered application styles override them whatever their specificity and the order of the stylesheets, state selectors such as `&[data-disabled]` included. `keyframes()` and `@keyframes` at the top level of a style stay outside the layer. The option is for the semantic output model: with `output: "atomic"` it fails the build, and so does a value that is not a CSS layer name.

### Patch Changes

- [#51](https://github.com/dx-styles/dx-styles/pull/51) [`8fde590`](https://github.com/dx-styles/dx-styles/commit/8fde590584fb0604ca1ba70fb6f0111fab2f5514) Thanks [@Anber](https://github.com/Anber)! - Join class names with less work at render time. `cx` now reads the atom key of each class once instead of twice, and runtime recipes and slot recipes parse each of their class strings once and reuse the result on later calls. The joined class names are the same as before.

- [#53](https://github.com/dx-styles/dx-styles/pull/53) [`900f902`](https://github.com/dx-styles/dx-styles/commit/900f902a672be91475d060c588acb830b8382b44) Thanks [@Anber](https://github.com/Anber)! - Fix the published type declarations for projects that resolve modules with `node16` or `nodenext`. The relative imports in `dist/*.d.ts` had no file extension, which TypeScript cannot resolve in an ES module under those settings, so with `skipLibCheck` the exported types such as `StyleHandle`, `cx` and `createVar` became `any`. The imports now end in `.js`. Projects that use `moduleResolution: "bundler"` see no change.

## 1.6.0

### Minor Changes

- [#44](https://github.com/dx-styles/dx-styles/pull/44) [`084f0be`](https://github.com/dx-styles/dx-styles/commit/084f0be7b41c366b21a88ceb7aec2c959566d171) Thanks [@Anber](https://github.com/Anber)! - Add an atomic output model. With `processors.dxStyles.output: "atomic"`, `css()`, `recipe()` and `slotRecipe()` emit one shared class per declaration, ranked by fixed rules instead of CSS order, and the build fails when a style's result would depend on declaration order or differ from the default model. `cx` now keeps only the last atom of each property and condition. A WyW `classNameSlug` that produces class names of the atom shape (`dx-<key>_<value>`) is now a build error in either model.

### Patch Changes

- [#47](https://github.com/dx-styles/dx-styles/pull/47) [`3d0545f`](https://github.com/dx-styles/dx-styles/commit/3d0545f8e1236f17f2174ba51572350a9801352b) Thanks [@Anber](https://github.com/Anber)! - Require WyW 2.7.2 or newer. This moves `minimatch` from the 9.x line, which has no fix for a denial-of-service advisory, to 11.0.5. Update your bundler integration (`@wyw-in-js/vite`, `@wyw-in-js/nextjs` and the like) to 2.7.2 as well: it pins the exact version of `@wyw-in-js/transform`.

## 1.5.0

### Minor Changes

- [#42](https://github.com/dx-styles/dx-styles/pull/42) [`4c4301b`](https://github.com/dx-styles/dx-styles/commit/4c4301b1a262ac9f1d1cdaabe78f774d3a6f0f9c) Thanks [@Anber](https://github.com/Anber)! - Require WyW 2.7.1 or newer

  The `@wyw-in-js/processor-utils`, `@wyw-in-js/shared` and `@wyw-in-js/transform` dependencies move
  from `^2.4.x` to `^2.7.1`, across the 2.5, 2.6 and 2.7 releases of WyW. Each bundler integration
  depends on an exact version of `@wyw-in-js/transform`, so update `@wyw-in-js/vite`,
  `@wyw-in-js/nextjs` or the integration you use to 2.7.1 as well: the build runs the transform that
  the integration installs.

  Changes from these releases that reach dx-styles builds:
  - A fresh install no longer resolves `minimatch` below 9.0.7 or `happy-dom` below 20.8.9, releases
    with known security advisories.
  - A destructuring declaration that the output still uses is kept, together with the helpers its
    default values and computed keys call. Before, the emitted module could throw a `ReferenceError`
    or read `undefined` bindings.
  - A module that re-exports a value with `export { … } from` and also uses it in its own styles no
    longer loses its CSS when a module that imports it is built first.
  - A namespace import stored in an object, such as `export const theme = { colors: tokens }`, keeps
    the exports of the imported module during build-time evaluation instead of reading `undefined`.
  - Build-time evaluation handles `.js` dependencies that contain JSX, `.cts` dependencies with
    TypeScript syntax, and browser globals behind TypeScript wrappers such as
    `(window as any).innerWidth`.
  - Builds where a loader changes a module before WyW, such as Storybook's `react-docgen-loader`, and
    builds that share one cache across concurrent transforms no longer fail with
    `AbortError: superseded`.
  - Watch builds (`vite build --watch`, Rollup and esbuild watch) rebuild a file when a module its
    styles are evaluated from changes, directly or through other modules.
  - CSS extraction and the search for processor usages no longer slow down quadratically with the
    number of styles in a file, and the loop check of large module graphs no longer takes
    exponential time.
  - In Vite dev, the generated CSS of a module requested with `?direct` is served as a stylesheet.

### Patch Changes

- [#34](https://github.com/dx-styles/dx-styles/pull/34) [`9d498c0`](https://github.com/dx-styles/dx-styles/commit/9d498c033c09b1d854dde94cc39ae9e3e8fca60e) Thanks [@Anber](https://github.com/Anber)! - Preserve declaration files for existing sources when pruning JavaScript build artifacts, including sources excluded from standalone entry points.

## 1.4.1

### Patch Changes

- [#32](https://github.com/dx-styles/dx-styles/pull/32) [`40ae587`](https://github.com/dx-styles/dx-styles/commit/40ae587eff8e05c8e4302d3f68b6fafb6dbf94d2) Thanks [@Anber](https://github.com/Anber)! - Allow boolean selections for `recipe()` and `slotRecipe()` variant axes that declare `true` or `false`. Existing string-based selections remain supported; boolean defaults and compound variants are normalized consistently in runtime and static extraction.

## 1.4.0

### Minor Changes

- [#29](https://github.com/dx-styles/dx-styles/pull/29) [`1c966dd`](https://github.com/dx-styles/dx-styles/commit/1c966dd197600f33f6af48de63fe32ab2e94579b) Thanks [@BarkovskiyMaxim](https://github.com/BarkovskiyMaxim)! - Add `keyframes()` — deterministic animation names extracted at build time

  `keyframes(frames)` declares a shareable animation and returns its name as a plain string: use it
  as `animationName`, inside an `animation` shorthand, across files, in `recipe()` variants, and in
  theme values. The frames are extracted into a static `@keyframes` rule at build time; the name
  follows the same deterministic generation as `css()` class names. Frames accept declarations only
  (token contract references included); nested selectors and `$rtl`/`$noflip` markers fail the build
  with pointed errors.

  The previously undocumented inline form — a `"@keyframes name"` block nested in `css()` — is now
  documented and covered by tests: the compiler scopes the name per rule and rewrites same-rule
  `animation` references, with `:global(...)` on the declaration key as the unscoped escape hatch.
  Cross-rule references to inline names dangle silently, which is exactly what `keyframes()` is for.
  See `docs/keyframes.md`, including the eval-strategy note for forced-`execute` setups.

  Also fixed in passing: primitive fallback arrays (`opacity: [0, "0%"]`) now serialize as repeated
  declarations in both `css()` rules and keyframes frames — previously they were silently dropped
  from the emitted CSS. Class and animation names are unchanged.

- [#27](https://github.com/dx-styles/dx-styles/pull/27) [`ad66d89`](https://github.com/dx-styles/dx-styles/commit/ad66d89c648c3128a5b7abcf1e8545553381a35d) Thanks [@Anber](https://github.com/Anber)! - Type style objects with `csstype` so editors complete CSS properties and values

  Inside `css({ ... })` editors offered the 49 members of `String` — `charAt`,
  `toLowerCase`, even `blink` and `fontcolor` — and not a single CSS property
  ([#26](https://github.com/dx-styles/dx-styles/issues/26)). Two causes:
  `StyleObject` was a bare string index signature with no known keys, and
  `CssClassName` was a `string & { brand }` intersection. An intersection is an
  object type, so TypeScript pulled in the whole `String` apparent type wherever
  `StylePart` contextually typed an object literal — `css()`, `recipe()` base and
  variant values, and `slotRecipe()` slots alike.

  `StyleObject` now builds on `csstype`'s `PropertiesFallback`, and `CssClassName`
  is a `` `dxs_${string}` `` template literal — a plain string subtype that
  contributes no completions while still rejecting arbitrary class-name strings,
  which `resolveStylePart` throws on at runtime.

  Style objects stay just as open as before: custom properties, nested selectors,
  at-rules, fallback value arrays, and properties `csstype` does not know yet all
  still typecheck through the index signature. The `$rtl` and `$noflip` markers
  are now declared, so editors complete them too.

  Three type-level changes can surface code that already failed at runtime, or
  that leaned on the previous looseness:
  - `$rtl`/`$noflip` set to anything but `true` (the runtime threw on this).
  - A boolean value on a real CSS property (the runtime threw on this too).
  - Assigning a plain `string` to `CssClassName`; it now needs a value that a
    `css()`, `recipe()`, or `slotRecipe()` call produced.

  One more consequence is worth knowing about. `StyleObject` used to declare no
  properties at all, which exempted it from TypeScript's weak-type check. Now that
  it has the CSS properties, passing a `StyleObject` where a slot map
  (`Partial<Record<TSlot, StylePart>>`) is expected reports "no properties in
  common" instead of silently passing. That shows up in helpers typed to return
  `StyleObject` while actually returning a slot map; making such a helper generic
  over its value type both fixes the error and keeps the real shape:

  ```ts
  function createVariants<
    const T extends readonly string[],
    TStyle = StyleObject,
  >(
    options: T,
    styles: (option: T[number]) => TStyle,
  ): Record<T[number], TStyle>;
  ```

### Patch Changes

- [#31](https://github.com/dx-styles/dx-styles/pull/31) [`7e2ff15`](https://github.com/dx-styles/dx-styles/commit/7e2ff15b44867ce79aa65c83b8c7664e6dc937c8) Thanks [@Anber](https://github.com/Anber)! - Update WyW dependencies to the latest 2.4.x releases and refresh starter example locks so their npm audits pass.

  The newer WyW transform also removes a few recently documented engine workarounds: inline
  `:global(...)` animation values now emit valid global animation references, forced `execute`
  transforms keep the side-effect import that carries cross-file `@keyframes` CSS, and explain
  metadata now carries rule records directly.

## 1.3.0

### Minor Changes

- [#23](https://github.com/dx-styles/dx-styles/pull/23) [`b7d94d3`](https://github.com/dx-styles/dx-styles/commit/b7d94d3ba78b7fa463a352cc0ef1a75787020efc) Thanks [@Anber](https://github.com/Anber)! - `createVar()` now resolves statically at build time. The processor ships a
  wyw-in-js manifest with `css-var-call` semantics: a private var's value form
  is a pure function of its hashed slug (`var(--<hash>)`) with zero call
  inputs, so files that declare or import private vars no longer drag their
  modules into build-time evaluation. Output is unchanged.

- [#24](https://github.com/dx-styles/dx-styles/pull/24) [`ef3e9e3`](https://github.com/dx-styles/dx-styles/commit/ef3e9e378447cf64bd9237158b1b5db6e2e62963) Thanks [@Anber](https://github.com/Anber)! - `css()` and `createTheme()` now resolve statically at build time through
  wyw-in-js `preeval-call` manifests backed by this package's own preeval
  runtime. Files that define or import css results — including css-in-css
  composition chains, same-file and cross-file — no longer execute modules
  during evaluation, while eval-domain semantics (descriptor values,
  composition, diagnostics) stay byte-identical because the engine calls the
  same preeval functions the eval path uses. Requires `@wyw-in-js/transform`
  ^2.3.0.

- [#21](https://github.com/dx-styles/dx-styles/pull/21) [`0868003`](https://github.com/dx-styles/dx-styles/commit/0868003f37263e97393848a733f187c1bf3c6098) Thanks [@Anber](https://github.com/Anber)! - `createTokenContract()` now resolves statically at build time. The processor
  ships a wyw-in-js manifest with `token-contract-call` semantics, so files
  that import a token contract read its value without executing the contract
  module (or its dependency graph) during evaluation — consumers like `css()`
  and `createTheme()` receive the contract as a static input. Leaf naming is
  unchanged, and non-static shapes or prefixes keep falling back to the eval
  path with identical output. Requires `@wyw-in-js/transform` ^2.2.0; the
  `@wyw-in-js/*` dependency floors are bumped accordingly.

## 1.2.0

### Minor Changes

- [#15](https://github.com/dx-styles/dx-styles/pull/15) [`87e87f8`](https://github.com/dx-styles/dx-styles/commit/87e87f8aabe79147dc36e03f8c9b050e95da75a8) Thanks [@Anber](https://github.com/Anber)! - Add `splitRecipeProps` and `splitSlotRecipeProps` for separating variant selections from component
  props, plus `RecipeVariantProps` for deriving the accepted variant prop type from a recipe.

### Patch Changes

- [#17](https://github.com/dx-styles/dx-styles/pull/17) [`9c6644f`](https://github.com/dx-styles/dx-styles/commit/9c6644fb1266fb7b4fe329658b25cf4a4b742cb7) Thanks [@Anber](https://github.com/Anber)! - Update WyW dependencies to their latest compatible versions and allow compatible minor updates.

## 1.1.0

### Minor Changes

- [#1](https://github.com/dx-styles/dx-styles/pull/1) [`c3879d5`](https://github.com/dx-styles/dx-styles/commit/c3879d52611baeed239321d2d28070a8b0c4d11b) Thanks [@Anber](https://github.com/Anber)! - Readable non-minified recipe class names, modern prefixer guidance, and accurate class-naming docs.
  - `recipe()`/`slotRecipe()` scoped class names are now human-readable when `minifyClassNames` is
    off: `button_bhhycyd__appearance-primary`, `button_bhhycyd__compound-0`,
    `field_x1__root-size-md` instead of length-prefixed hex segments
    (`button_bhhycyd__7_76617269616e74__…`). Names stay deterministic across builds and machines;
    labels that sanitize to the same string (or to nothing) deterministically fall back to the tuple
    hash, so collision resistance is unchanged. **Minified class names are byte-identical to
    1.0.0** — production output does not change. If tests snapshot non-minified CSS or select by the
    old hex class names, regenerate those snapshots/selectors.
  - Docs now configure `wyw({ prefixer: false })`: WyW's built-in stylis prefixer is on by default
    and emits IE-era `-ms-`/`-webkit-` expansions (for example `display: -ms-grid`) that modern
    targets never read. Consumers who support older browsers should generate prefixes from their
    browserslist config (for example lightningcss) instead.
  - `docs/wyw-integration.md` no longer claims a `dxs_` class prefix in package output: extracted
    names come from WyW's slug generation (`{displayName}_{slug}`), while `dxs_` only marks
    build-internal preeval references (visible in explain manifests) and the
    `dx-styles/test-support` runtime mocks.

### Patch Changes

- [#8](https://github.com/dx-styles/dx-styles/pull/8) [`d9eb5e4`](https://github.com/dx-styles/dx-styles/commit/d9eb5e4f277c219a1ec992d95758c9c3b2cc5881) Thanks [@Anber](https://github.com/Anber)! - Fail the build when a `css()`/`recipe()` result leaks into a style object instead of silently
  emitting garbage CSS.

  Interpolating a class value into a selector key (``css({ [`.${parent} &`]: … })``), nesting a
  `css()` result as a style value (`css({ "&:hover": parent })`), or passing a
  `recipe()`/`slotRecipe()`/`createTheme()` result as a `css()` part previously serialized the
  build-time descriptor straight into the stylesheet (`.[object Object] .child_x1a2b3c{…}`,
  `.child_x1a2b3c:hover __dxStyles{…}`) — surfacing, at best, as a downstream minifier syntax error.
  All three shapes now fail static extraction and the runtime fallback with a clear diagnostic:
  class values cannot be interpolated into selector keys. Group coordinated elements with
  `slotRecipe()`, or target a literal class or data-attribute selector you own.

## 1.0.0

### Major Changes

- Initial public release of dx-styles with zero-runtime CSS extraction, typed recipes, slot recipes, token contracts, themes, runtime CSS variable assignment, WyW processors, documentation, and a site.
