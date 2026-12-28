---
"dx-styles": major
---

A component library can now say what applications may restyle, and the build holds it to that: public parts and their states, custom properties with defaults, themes, and one cascade layer for all of its CSS.

**Coming from 1.x.** Most projects should need few of the changes below, or none. Update dx-styles, run the type check, the build and the tests, and look their messages up in [Migrating from dx-styles 1.x](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md). For six months, 1.x gets fixes for regressions and security problems.

**Breaking: changes that give no message.** Read these in any case.

- Classes, `createVar()` properties and keyframes have new hashed names, which take in the name of the package. The properties of token contracts and most atomic classes keep theirs. A build that sets WyW's `classNameSlug` keeps all of its names.
- `$rtl: true` writes logical properties, such as `padding-inline-start` for `paddingLeft`, in place of a second rule for `:dir(rtl)`. What wins in left-to-right now wins in right-to-left too. With build targets for older browsers, left-to-right pages can change as well: see [Right-to-left](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md#right-to-left).
- An application on 1.7.1 or older loses the values that it gives to tokens with a default in a library on 2.0. It needs 1.7.2 or 2.0.
- A list or an object as the value of a variant selects nothing. 1.x took `["sm"]` for `"sm"`.
- `css(base).concat(" is-open")` keeps `is-open`, which 1.x lost.
- In a build without stylis, an `@media` key or another nested key wins over a declaration after it, as it does with stylis.
- In the atomic output, `WebkitTextStrokeWidth` and `WebkitTextStrokeColor` win over a rule of your own with one class.
- In `dx-styles/test-support`, `css()`, `recipe()` and `slotRecipe()` keep the classes of the style handles that they compose, so snapshots change.

**Breaking: errors where 1.x built.** Each one names the place and the text, and the migration guide has what to write.

- An unknown key in the config of a recipe, in the options of `createTokenContract()`, or under `processors.dxStyles`.
- A selector, an at-rule or a value that is not complete, such as `"calc(1px"` or `"red // brand"`, in a style, keyframes or a theme. In a theme also a comment and a last `;`.
- A number other than `0` on a custom property or in a theme. 1.x added `px`. Write `"8px"`, or `"8"` for a number without a unit.
- A variable in the place of a key: `css({ [gap]: "8px" })`. Write `css({ ...setVar(gap, "8px") })`.
- A theme value that reads its own property: `{ bg: tokens.bg }`.
- In a contract, a name with a space or a `.`, and a group with a key that starts with `$`. In `assignVars()`, `createTheme()`, `setVar()` and `varName()`, a leaf in which they find no name. `setVar()` and `varName()` take only a string.
- A side under `$rtl` beside a `direction` or a vertical `writingMode`.
- In the atomic output, a selector key with `:global(` that is no `":global()"` block, a longhand of `WebkitTextStroke` before the shorthand, and a side with `$rtl` in one place of a recipe and without it in another.
- The layer name `revert-rule` and the property `--dx-styles-empty`.

**Breaking: types.** Contracts are read only, `ContractValues<T>` takes strings or `0`, `assignVars()`, `setVar()` and `varName()` return narrower types, and style handles are typed by their recipe, so a misspelled axis, value or slot is an error. `import "dx-styles"` no longer types its options in WyW's config: `dxStylesProcessors()` does. With `exactOptionalPropertyTypes`, `RecipeVariantProps` holds `undefined`.

**New.** You can move without any of it.

- [The `cascade` option](https://github.com/dx-styles/dx-styles/blob/main/docs/wyw-integration.md#the-cascade-option) puts a library's tokens, themes and components into one cascade layer, in one order whatever module loads first. A library built on another names the layer of that one in `after`.
- [Parts and states](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md): `defineParts()` declares the public classes of a component and the states that it shows, `extendParts()` adds to a block of another package, and recipes over parts put the public class first. `variantAttributes()` shows the variants of a part in attributes, for selectors such as `.acme-select__popup[data-size="md"]`.
- [Token contracts](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#leaves) with defaults, names of their own, kebab-case or hashed names, and descriptions.
- [Global themes](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#global-themes) on a selector with `createGlobalTheme()`, and [options of `createTheme()`](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#theme-options): a class name of its own, a partial theme, a sublayer, and more declarations.
- [References](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#references) from code: `parseVarRef()`, `fallbackVar()` and `emptyValue`.
- [`checkCascade()`](https://github.com/dx-styles/dx-styles/blob/main/docs/diagnostics.md) in `dx-styles/diagnostics` reports in development when the page puts the library's layer in a wrong place.
- [`collectStylingManifest()`](https://github.com/dx-styles/dx-styles/blob/main/docs/manifest.md) in `dx-styles/manifest` writes one JSON file of what a library lets others style. The function is stable. The format of the file is experimental: a minor release may change it.
- In development, a call that the build plugin did not process [warns in the console](https://github.com/dx-styles/dx-styles/blob/main/docs/getting-started.md#a-class-without-css).
- `dx-styles/test-support` has every value and type of the package root.

**Smaller pages.** A page no longer loads code of `css()` that it does not call. Minified and gzipped with Vite 8, `cx` is 404 bytes in place of 1149, and `dx-styles/runtime`, which compiled recipes import, 1014 in place of 1691. Without the build plugin, as in tests, the calls carry more checks and are larger.

This version has every change of 1.7.2. The guides are rewritten, with pages on [using a library](https://github.com/dx-styles/dx-styles/blob/main/docs/using-a-library.md) and on [publishing one](https://github.com/dx-styles/dx-styles/blob/main/docs/publishing-a-library.md).
