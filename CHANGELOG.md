# dx-styles

## 2.0.0-next.0

### Major Changes

- [#67](https://github.com/dx-styles/dx-styles/pull/67) [`809974f`](https://github.com/dx-styles/dx-styles/commit/809974f245a108d318ef843c6842a10d3564396d) Thanks [@Anber](https://github.com/Anber)! - Start the 2.0 prerelease line. `npm install dx-styles@next` installs it. `latest` stays on 1.x, which gets patches from the `release/1.x` branch.

  Coming from 1.x, read [Migrating from dx-styles 1.x](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md). It lists the messages of the type check and the build, with what to write. These changes give no message:
  - Classes, `createVar()` properties and keyframes have new hashed names.
  - `$rtl: true` writes logical properties, in place of a second rule. With build targets for older browsers, left-to-right pages can change too.
  - A list or an object as the value of a variant selects nothing.
  - `css(base).concat(" is-open")` keeps `is-open`, which 1.x lost.
  - In a build without stylis, an `@media` key or another nested key wins over a declaration after it.
  - An application on 1.7.1 or older loses the values that it gives to tokens with a default in a library on 2.0. It needs 1.7.2 or 2.0.

  This version has every change of 1.7.2.

- [#75](https://github.com/dx-styles/dx-styles/pull/75) [`e93294e`](https://github.com/dx-styles/dx-styles/commit/e93294e47d22264eeea6ba516ef0a8efd3cb46d1) Thanks [@Anber](https://github.com/Anber)! - **Breaking:** the hashed names of classes, `createVar()` properties and keyframes differ from 1.x, with or without `cascade`. The hash now takes in the package name and the path of the module in the package, so two libraries with the same file layout share no name. The properties of token contracts keep their names.
  - Update the snapshots and the CSS that hold a hashed name. Some of the classes that start with `dxs_`, `dxt_` or `dxk_`, which the calls make without the build plugin, change too: they no longer depend on the locale of the process.
  - To keep the names of 1.x, set WyW's `classNameSlug` to `"[title]_[hash]"` in a build with `displayName: true`, or to `"[hash]"` in one without it. A build that already sets `classNameSlug` keeps its names.
  - A library whose versions may share a page puts its package name and major version into `classNameSlug`, for example `"acme-2_[title]_[hash]"`.
  - Atoms of the atomic output keep their names, unless they use such a name or hold a side of `$rtl`. So do the names of a module that belongs to no package.

- [#75](https://github.com/dx-styles/dx-styles/pull/75) [`089c111`](https://github.com/dx-styles/dx-styles/commit/089c11149147de29ef81f8069fbcf34aaedd5910) Thanks [@Anber](https://github.com/Anber)! - Add the `cascade` option, which puts the CSS of a library into a cascade layer of its own, in one order whatever module loads first.
  - `processors: dxStylesProcessors({ cascade: { layer: "acme" } })` in WyW's config writes themes to `acme.themes`, styles and recipes to `acme.components`, and `@layer reset { … }` inside a style to `acme.components.reset`. Every CSS module opens with `@layer acme { @layer tokens, themes, components; }`. `sublayers` adds names of your own to this list, and a kit built on other kits names their layers in `after`. See [The cascade option](https://github.com/dx-styles/dx-styles/blob/main/docs/wyw-integration.md#the-cascade-option).
  - `cascade` is for the semantic output. The option `layer` of 1.x still works, but not beside it. Under `cascade` a selector key with `:global(` other than a `":global()"` block, and an at-rule key that a build would turn into wrong CSS, are errors that name the fix.
  - **Breaking:** an unknown key under `processors.dxStyles` is a build error that lists the known keys. 1.x ignored it. Remove or correct the key.
  - **Breaking:** no layer may be named `revert-rule`, which is a CSS-wide keyword.
  - `dxStylesProcessors()` types the options. `import "dx-styles"` no longer adds them to WyW's types. A config of 1.x written as a plain literal still compiles.

- [#97](https://github.com/dx-styles/dx-styles/pull/97) [`db21e79`](https://github.com/dx-styles/dx-styles/commit/db21e7943b4f904667d6193245ef86708370212d) Thanks [@Anber](https://github.com/Anber)! - **Breaking:** an unknown key in the config of `recipe()` or `slotRecipe()` is an error that lists the known keys. 1.x ignored it, so a misspelled `defaultVariant` did nothing and said nothing. Remove or correct the key. If the config is an object that holds other data too, such as a module with a default export, pass only the keys of the config.

- [#105](https://github.com/dx-styles/dx-styles/pull/105) [`e61c224`](https://github.com/dx-styles/dx-styles/commit/e61c2245910d61aa3dda42bfd36c2cdaeef8f8c0) Thanks [@Anber](https://github.com/Anber)! - **Breaking:** `css()`, `recipe()`, `slotRecipe()` and `keyframes()` refuse a selector, an at-rule or a value that is not complete. 1.x built them with no message, and most of them took the declarations or the styles after them along. The error names the call, the property and the text, and in a build the constant of the style, as in `css() "card"`. These are errors now:
  - An open bracket, string or comment, or a bracket too many: `"calc(1px + 2px"`, `"&:is(.a"`, `"red }"`.
  - `//` outside strings and `url()`, which stylis reads as a comment: `"red // brand"`, `"https://acme.example"`.
  - An address in `url()` without quotes that holds a quote or a `(`, and `"url(var(--image))"`, which never worked in browsers.
  - A `;` between `{` and `}` in a custom property. Write a string, or a property for each declaration.
  - `/ *`, from which stylis drops the space.
  - A value that holds `[object Object]`, as a key already did, and a selector for the tag `undefined`.

  See [what to write](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md#build). Comments, `!important`, a closing `;`, braces and escapes build as before, with the same CSS.

  With `preprocessor: "none"`, a `//` and a `;` between braces worked. They are errors there too, since the calls do not know the preprocessor.

- [#92](https://github.com/dx-styles/dx-styles/pull/92) [`3d516c1`](https://github.com/dx-styles/dx-styles/commit/3d516c16f9cd074bde920b96a70bbae1b89a6b9b) Thanks [@Anber](https://github.com/Anber)! - **Breaking:** `createTheme()` takes only complete values. These are errors outside strings and `url()`: a bracket or string without its pair (`"calc(1px"`), `//` (`"https://acme.example"`), `/ *`, a comment, `{`, `}`, `@`, a `;` outside brackets, also a last one (`"red;"`), a `!` other than that of a last `!important`, and an unfinished escape. So is an address in `url()` without quotes that holds a quote or a `(`.

  1.x built them with no message. Some, such as `"calc(1px"`, lost the values or the styles after them. Others, such as `"red;"` and `"red /* brand */"`, worked. The error names the leaf. Put an address in quotes or in `url()`, and take out the `;` or the comment.

- [#85](https://github.com/dx-styles/dx-styles/pull/85) [`edd4826`](https://github.com/dx-styles/dx-styles/commit/edd4826f770e45a80edbea7de9e21ee2de7d1a36) Thanks [@Anber](https://github.com/Anber)! - **Breaking**, in types only: code that names a contract, or what `assignVars()`, `setVar()` and `varName()` return, may stop compiling. [The migration guide](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md#typescript) has what to write for each error.
  - `assignVars()` and `setVar()` return `VarAssignments`, a record with keys that start with `--`. Another key (`assignVars(tokens, values).color`, TS2339) and a key of the type `string` (TS7053) are errors.
  - `varName()` returns `` `--${string}` ``, not `string`. A variable, a list, a set or an `expect()` that takes its type from the result does not take any other string (TS2322, TS2345, TS2367, TS2769). Give it the type `string`.
  - A contract is read only (TS2540).
  - A value of `ContractShape` may be a leaf object, so a function that walks a shape and takes every object for a group is an error (TS2322, TS2345). Check for a leaf first.

  `ContractValues<T>` makes the leaves with a `$default` optional. New types: `ContractLeaf`, `TokenContractOptions`, `ContractObject`, `PartialValuesOf<C>`, `CssValue`, `CssEmptyValue` and `VarAssignments`. `dx-styles/test-support` exports them too, and `ContractShape`, `TokenContract`, `ContractValues` and `PartialContractValues`, which it lacked.

- [#85](https://github.com/dx-styles/dx-styles/pull/85) [`3038f8c`](https://github.com/dx-styles/dx-styles/commit/3038f8c2eddf626db61b516ba28e5841b2f4e638) Thanks [@Anber](https://github.com/Anber)! - Read every `var()` reference the same way, build fallbacks from code, and reject numbers without a unit on custom properties.
  - `parseVarRef(ref)` gives the name and the fallback of a string that is exactly one `var()` reference, and `null` for any other string. `fallbackVar(a, b, "4px")` builds `var(--a, var(--b, 4px))`. See [References](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#references).
  - `emptyValue` is the empty value of a custom property, in a form that stylis, Lightning CSS, esbuild and cssnano keep. See [Empty values](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#empty-values).
  - **Breaking:** `assignVars()`, `createTheme()`, `setVar()` and `varName()` throw for a leaf in which they find no name, such as `var(--a b)`. 1.x took `--a b` for the name, and `assignVars()` left out a leaf that it could not read, such as `"10"`. `createTheme()` also throws for every other leaf that is not one complete reference, such as `var(--a, b; c)`. Correct the reference that the message names. All four read a leaf with a fallback, as in 1.7.2; 1.7.1 did not.
  - **Breaking:** `setVar()` and `varName()` take only a string. Write `String(ref)` for an object with `toString()`.
  - **Breaking:** a number other than `0` on a custom property is an error in a theme, a style object and the frames of `keyframes()`, also when it comes from `setVar()` or `assignVars()`. 1.x added `px` to it, whatever the property was for. Write `"8px"` for a length, or `"8"` where the property is read as a number, such as a font weight or a factor in `calc()`. `assignVars()` and `setVar()` still take numbers for inline styles at run time.
  - **Breaking:** the name `--dx-styles-empty` is reserved. A contract, a style, a theme, `setVar()` or `createVar()` that declares it is an error.

- [#126](https://github.com/dx-styles/dx-styles/pull/126) [`69b0ca6`](https://github.com/dx-styles/dx-styles/commit/69b0ca6516065300c7ba21373135631ef6659f11) Thanks [@Anber](https://github.com/Anber)! - **Breaking** in the atomic output: a selector key with `:global(` builds only as a `":global()"` block, and the message names what to write. Versions of WyW read other such keys in different ways. The atomic output kept the reading of WyW before 2.9, so with WyW 2.9 `"&:global(.is-on)"` was every `.is-on` of the page there, and this element with `.is-on` in the semantic output, with no message. The semantic output has these errors only under `cascade`.
  - For a rule of the style's own element write the key without `:global()`: `".dark &"` for `"& :global(.dark)"` and `":global(.dark) &"`, and `"&.is-on"` for `"&:global(.is-on)"`. The class names in a key stay as you write them. A list has `&` in every item: `".dark &, .dim &"`.
  - For a rule of the whole page write the selector as a key of the block: `":global()": { body: { … } }` for `":global(body)"`. A key for both, such as `"&:hover, :global(.chip)"`, becomes two.
  - In a block these are errors too: `:global(` in a key, a declaration directly in the block, an `&`, an empty item or a combinator at the start or end in a key directly in the block, and below such a key an `&` that does not stand first.
  - `"@keyframes :global(<name>)"` builds as before.

  A build names one key at a time, so search your sources for `:global(`. [`:global()` keys](https://github.com/dx-styles/dx-styles/blob/main/docs/wyw-integration.md#global-keys).

- [#97](https://github.com/dx-styles/dx-styles/pull/97) [`af176cd`](https://github.com/dx-styles/dx-styles/commit/af176cd13371a5d3212001d87049e5c2be18c470) Thanks [@Anber](https://github.com/Anber)! - **Breaking:** a list or an object as the value of a variant selects nothing, no class and no default, as an undeclared string does. 1.x read it as text, so `button({ size: ["sm"] })` gave the class of `sm`, while `button({ size: ["sm", "lg"] })` gave none. The types refuse both, in 1.x too, so only code without type checks meets the change. Pass the value itself: `button({ size: "sm" })`.

- [#119](https://github.com/dx-styles/dx-styles/pull/119) [`0144bab`](https://github.com/dx-styles/dx-styles/commit/0144bab249815d42f20d106ed1ca675ca3dea429) Thanks [@Anber](https://github.com/Anber)! - **Breaking** in builds without stylis, that is with WyW's `preprocessor: "none"` or a function of your own: an `@media` key, or another nested key of the same specificity, wins over a declaration that stands after it in the same style, as it does with stylis. In 1.x the later declaration won, and no message says that it changed. The two often meet in a composed style, `css(base, { color: "red" })`, where `base` has an `@media` key with a `color`. The CSS of builds with stylis and of the atomic output is unchanged.

  If you want the later declaration to win, give the nested key the same value.

- [#119](https://github.com/dx-styles/dx-styles/pull/119) [`09edaa7`](https://github.com/dx-styles/dx-styles/commit/09edaa7335451d6bf652a5d03183b867437d2c3d) Thanks [@Anber](https://github.com/Anber)! - With `exactOptionalPropertyTypes` in the TypeScript config, a component may pass its optional props on. `button({ size })`, `variantAttributes(styles, { size })`, `splitRecipeProps(button, props)` and `assignVars(tokens, { bg })` were type errors (TS2375, TS2379, TS2769) where the prop may be `undefined`, and so were the values of partial and global themes, and a leaf with a default in a full theme. The types now take `undefined` there. It means what it did at run time: the axis has its default, and the leaf gets no value.

  **Breaking**, in types only and only with this option: `RecipeVariantProps<typeof button>` and the `variantProps` of `splitRecipeProps()` and `splitSlotRecipeProps()` hold `undefined` too. So a `Record` over `Required<RecipeVariantProps<typeof button>>["size"]` is an error (TS2344), and so is `variantProps` for a component with `size?: "sm"` (TS2375, TS2379). Write `NonNullable<RecipeVariantProps<typeof button>["size"]>`, and `size?: "sm" | undefined` in that component.

- [#117](https://github.com/dx-styles/dx-styles/pull/117) [`1bc0dfa`](https://github.com/dx-styles/dx-styles/commit/1bc0dfa693a9884e2d8d4c1a7dffb11b4f6271fe) Thanks [@Anber](https://github.com/Anber)! - **Breaking:** `$rtl: true` writes physical sides as logical properties, in the same rule: `left` as `inset-inline-start`, `marginRight` as `margin-inline-end`, `paddingLeft` as `padding-inline-start`, `textAlign: "left"` as `text-align: start`. 1.x kept the sides and wrote a second rule for right-to-left, `:dir(rtl) .x`.

  What wins in left-to-right now wins in right-to-left too: a shorthand, a state, an `@media` key or a later class. In 1.x the second rule often won over it. The sides follow the direction of the element itself, and a default build of Vite 8 or Next.js 16 needs no `lang` on the page for them.

  Snapshots of `$rtl` styles change. Most other differences give no message, and some show in left-to-right too, so read [Right-to-left](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md#right-to-left) in the migration guide. It has these and the rarer ones:
  - **`$rtl` in one place and not in another.** With two classes on one element, or a base and a variant of a recipe, right-to-left gets both sides. Set `$rtl: true` in both.
  - **Keys for right-to-left.** The sides in a `"&:dir(rtl)"` key stay as you wrote them, where 1.x mirrored them. Those in a `'[dir="rtl"] &'` key are swapped: add `$noflip: true` to it.
  - **Elements with a direction of their own**, such as `<input type="tel">` or one with a `dir`, have the sides of that direction. 1.x followed the page.
  - **`writingMode` and `direction`.** A style or recipe that sets a vertical `writingMode` or a `direction`, and a side under `$rtl`, is a build error. When they come from another class, there is no error, and the sides turn with them.
  - **Builds for older browsers** write the sides under a list of languages, in a rule that wins over a later class in left-to-right too. Raise [the build targets](https://github.com/dx-styles/dx-styles/blob/main/docs/rtl.md#browsers-and-build-targets).
  - **Packages built with 1.x** keep their second rule, which wins over your `$rtl` styles in right-to-left. Build them with 2.0, or put their CSS into a lower cascade layer.
  - **Tests** in jsdom before 31 and in happy-dom do not read `paddingLeft` from `padding-inline-start`. Read `paddingInlineStart`.

  The sides of a `":global()"` key are mirrored in right-to-left only. In 1.x the mirrored rule applied in left-to-right too, except in the semantic output with WyW 2.9.

  In the atomic output a side of `$rtl` is one atom instead of three, with a new name, and more styles build, such as a side and the other one in an `@media` key. A recipe that sets a pair of sides with `$rtl` in one place and without it in another is a build error.

- [#97](https://github.com/dx-styles/dx-styles/pull/97) [`92b71df`](https://github.com/dx-styles/dx-styles/commit/92b71dfb4f72373dcdd636fd19459db6deff50af) Thanks [@Anber](https://github.com/Anber)! - **Breaking:** `css()`, `recipe()` and `slotRecipe()` of `dx-styles/test-support` keep the classes of the style handles that they compose, as the package root and the build do. `css(createStyleHandle("acme-chip"), { color: "red" })` gives `acme-chip dxs_v5o77g`, where 1.x gave `dxs_v5o77g`, and a handle alone gives `acme-chip`. `resolveStyle()` of the result returns the styles of the handles too. No component changes. Update the tests and snapshots that hold these classes or styles.

  A class for which any code of the process made a handle counts as one, also when `css()` gets it in a string. So the class that `css()` gives there can depend on what ran before. In such a test compare `resolveStyle()` of the result, which gives the same styles either way.

- [#121](https://github.com/dx-styles/dx-styles/pull/121) [`f4c296b`](https://github.com/dx-styles/dx-styles/commit/f4c296bc118134c0126f76c5a45dfde8ea5c407c) Thanks [@Anber](https://github.com/Anber)! - **Breaking** in the atomic output: `WebkitTextStroke` and its longhands `WebkitTextStrokeWidth` and `WebkitTextStrokeColor` have an order. A longhand after the shorthand wins, and one before it is a build error: put the shorthand first. In 1.x both orders built, and a style of another module with the same shorthand could take the colour or the width away without a message.

  The atoms of the two longhands keep their names and repeat their class twice. So a rule of your own CSS with one class, such as `.title { -webkit-text-stroke-color: green; }`, no longer wins over them, without a message.

  The error for a wrong order, of any property, now names the property that each model applies.

- [#88](https://github.com/dx-styles/dx-styles/pull/88) [`6378734`](https://github.com/dx-styles/dx-styles/commit/63787349761610eefc838ff507bea7847ee2176d) Thanks [@Anber](https://github.com/Anber)! - Add options to `createTheme()`: a class name of its own, a partial theme, a sublayer and more declarations. See [Theme options](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#theme-options).
  - `name` is the class as written, never hashed or minified. `partial: true` lets the theme leave out any leaf. `sublayer` puts it into a sublayer that `cascade` declares between `themes` and `components`, such as `contrast`. `extra` holds CSS properties, custom properties, and `@media`, `@supports` and `@container` blocks of them: `extra: { colorScheme: "dark" }`. Any other option is an error.
  - A theme without options builds the CSS it built before, apart from the new hashed names.
  - A wrong call gives one error in the build, without the plugin and in `dx-styles/test-support`, with the path of the leaf: `Missing value for "color.bg"`. `NaN` and `Infinity`, which fail a build, now throw without the plugin too.
  - **Breaking:** `ContractValues<T>` and the values of `createTheme()` take a string or `0`, since any other number fails the build. A `0` in a constant has the type `number`: write `"0"`, or end the object with `as const`. Values that hold numbers for run time have the type `PartialContractValues<T>`.
  - TypeScript reports a missing leaf also in values with a type of their own, such as the `ContractValues<T>` of a smaller shape. Only the build did before.
  - New types: `ThemeOptions`, `ThemeExtra`, `ThemeProperties`, `ThemeAtRules`, `ThemeValuesOf<C>` and `PartialThemeValuesOf<C>`, in `dx-styles/test-support` too.

- [#123](https://github.com/dx-styles/dx-styles/pull/123) [`c84d514`](https://github.com/dx-styles/dx-styles/commit/c84d514031bae2bedd0b05b84efb49786f2df566) Thanks [@Anber](https://github.com/Anber)! - **Breaking:** a theme value that reads the property of its own leaf is an error in `createTheme()` and `createGlobalTheme()`, in the build and without the plugin: `{ accent: tokens.accent }`, or ``{ accent: `color-mix(in srgb, ${tokens.accent}, black 50%)` }``. 1.x built it with no message, and CSS gives such a property no value. The error names the leaf and the property.

  Write the value itself in place of the reference. If the theme does not change the leaf, as with `{ ...tokens, accent: "red" }`, leave it out, with the new option `partial: true` of `createTheme()`. A value may still read other leaves.

- [#85](https://github.com/dx-styles/dx-styles/pull/85) [`03be167`](https://github.com/dx-styles/dx-styles/commit/03be167a89168609c524a6125a5e1fd2b1f9e664) Thanks [@Anber](https://github.com/Anber)! - Let a token contract describe its custom properties for the [styling manifest](https://github.com/dx-styles/dx-styles/blob/main/docs/manifest.md), and reject options that `createTokenContract()` does not know.
  - The options `category`, `stability`, `deprecated` and `declaredOn` describe the properties of a contract. The keys `$category`, `$stability`, `$deprecated`, `$declaredOn` and `$description` of a leaf object describe one of them. `internal` marks a contract as private to its library. See [Describe the properties](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#describe-the-properties).
  - None of them changes the CSS, a name or the contract that the build writes. dx-styles checks the form of these values, and not what they say.
  - **Breaking:** an unknown key in the options of `createTokenContract()` is an error that lists the known keys. 1.x ignored it. Remove or correct the key.
  - New types: `Stability`, and `AnyPart` for the handle of any part.

- [#85](https://github.com/dx-styles/dx-styles/pull/85) [`9da358b`](https://github.com/dx-styles/dx-styles/commit/9da358b35f2305d2833da980ddc9ecbb018605dd) Thanks [@Anber](https://github.com/Anber)! - Give the leaves of a token contract defaults, names of their own and a choice of how names are made. See [Leaves](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#leaves).
  - A leaf of `createTokenContract()` may be an object: `{ $default: "4px" }` puts the default into every reference, `var(--acme-gap, 4px)`, and `{ $name: "gap" }` names the leaf as a plain string does. A theme may leave out a leaf with a default.
  - `case: "kebab"` writes the keys of a name in kebab case: `bgHover` gives `--acme-bg-hover`. `naming: "hash"` makes the names from a hash of the prefix and the keys: `bgHover` under the prefix `acme-button` gives `--acme-button-blpjn6`. Give each hashed contract a prefix of its own.
  - **Breaking:** a prefix, a key that goes into a name, and an explicit name may hold only letters, digits, `-`, `_` and most non-ASCII letters. A space or a `.` in one of them is an error, where 1.x wrote CSS that browsers drop. Rename the key, or give the leaf a `$name`.
  - **Breaking:** a key of a contract shape that starts with `$` is an error unless every key of its object does: such an object is now a leaf. Rename the key.

- [#104](https://github.com/dx-styles/dx-styles/pull/104) [`caf81c6`](https://github.com/dx-styles/dx-styles/commit/caf81c68e748d4f50980b7adc917142860fc3647) Thanks [@Anber](https://github.com/Anber)! - Style handles are typed by their recipe. A misspelled axis, value or slot is an error of TypeScript, and an editor offers the right ones, also for the recipes of a library with another copy of dx-styles.

  ```ts
  createSlotRecipeStyleHandles(card).slots.titel; // Property 'titel' does not exist … Did you mean 'title'?
  ```

  - A library names the type of its handles without repeating the styles: `RecipeStyleHandles<RecipeVariantProps<typeof button>>`, and `SlotRecipeStyleHandles<"root" | "title", RecipeVariantProps<typeof card>>`. Without type arguments both take any name, as in 1.x.
  - `splitRecipeProps()` and `splitSlotRecipeProps()` report a wrong value for a recipe of another copy too. For a recipe without variants, `otherProps` keeps the types of the props.
  - `grid({ columns: "2" })` compiles for `variants: { columns: { 2: … } }`.
  - **Breaking**, in types only: no class and no CSS changes. These may stop compiling: a handle read by a name of the type `string`, a function over the handles of any recipe, type arguments of `slotRecipe()`, `splitRecipeProps()` or `createRecipeStyleHandles()`, a type with `Recipe<infer V>`, and the type `StyleHandle` for a handle of a library on the other major version. [The migration guide](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md#typescript) has what to write for each error.

- [#119](https://github.com/dx-styles/dx-styles/pull/119) [`e55e30e`](https://github.com/dx-styles/dx-styles/commit/e55e30e2af284944f45f21b2d179756d4f0ac61a) Thanks [@Anber](https://github.com/Anber)! - **Breaking:** a variable in the place of a key is an error. In `css({ [gap]: "8px" })`, where `gap` comes from `createVar()` or is a leaf of a token contract, the key is the reference `var(--gap)` and not the name `--gap`. 1.x wrote the declaration `var(--gap):8px` without a message: browsers drop it, and a build that minifies the CSS may stop at it without naming the style. The same holds in recipes, slot recipes, `keyframes()` and the option `extra` of a theme, and without the build plugin. The error names the call and the key. Write `css({ ...setVar(gap, "8px") })`.

### Minor Changes

- [#81](https://github.com/dx-styles/dx-styles/pull/81) [`d40585e`](https://github.com/dx-styles/dx-styles/commit/d40585e97e41957de68069ac7dfe777c59345de1) Thanks [@Anber](https://github.com/Anber)! - Add `checkCascade()` in `dx-styles/diagnostics`, a check of the page's cascade layers in development. A library calls it in the browser with its layer and the application's layers that it belongs after and before. It reports a library layer in the wrong place, with the `@layer` statement to add, a library layer without rules, and unlayered resets that beat the library. It only reads stylesheets, and importing `dx-styles` does not load it. See [Diagnostics](https://github.com/dx-styles/dx-styles/blob/main/docs/diagnostics.md).

- [#98](https://github.com/dx-styles/dx-styles/pull/98) [`38e876d`](https://github.com/dx-styles/dx-styles/commit/38e876d61e86e120fa5a6d923e6f4ed0b4ab55b3) Thanks [@Anber](https://github.com/Anber)! - Add `extendParts()`, which adds parts and states to a block that another module or package declares with `defineParts()`. See [Add to a block of another module](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md#add-to-a-block-of-another-module).
  - `extendParts(select, { popup: { states: ["disabled", "northwindLoading"] }, northwindBadge: { className: "northwind-select__badge" } }, { states: { northwindLoading: { selector: '[aria-busy="true"]' } } })` gives a handle for each part that it lists. `popup` has the class of the block and the states of both, and `northwindBadge` is a new part. `{ ...select, ...northwindSelect }` holds the parts of both.
  - A state that the block defines in another way, a `className` on a part that it has already, and a class that it uses are errors.
  - New types: `Extension` and `ExtensionMeta`, in `dx-styles/test-support` too.

- [#91](https://github.com/dx-styles/dx-styles/pull/91) [`6cbe4de`](https://github.com/dx-styles/dx-styles/commit/6cbe4ded9ada079a0769289fb10f3806b16863c2) Thanks [@Anber](https://github.com/Anber)! - Add `createGlobalTheme()`, which writes the values of a contract on a selector: defaults on `:root`, and themes that an attribute or a media condition switches. See [Global themes](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#global-themes).
  - `createGlobalTheme(selector, contract, values, { sublayer, extra })` emits CSS and returns its contract, so a library exports the two together: `export const tokens = createGlobalTheme(":root", contract, values);`. Any leaf may be left out, and `extra` is that of `createTheme()`. New type: `GlobalThemeOptions`. Both are in `dx-styles/test-support` too.
  - With `cascade` the rule goes into the sublayer `tokens`, below every theme class. `sublayer` names any other sublayer declared before `components`, such as `themes`. With `layer` or neither option, write defaults on `:where(:root)`, so that a theme class on `<html>` wins.
  - The contract is a name or a chain of members. Any other expression, a selector or a value that is not complete, and any other option are errors.
  - A bundler keeps the CSS of a global theme only with its module. An import that only styles read does not bring it, so import the module bare, and in a library list it in `sideEffects`: see [The CSS of a theme](https://github.com/dx-styles/dx-styles/blob/main/docs/publishing-a-library.md#the-css-of-a-theme).

- [#93](https://github.com/dx-styles/dx-styles/pull/93) [`389c80e`](https://github.com/dx-styles/dx-styles/commit/389c80eb5ae6fd1d2a36303d2d90dbf036a9bb15) Thanks [@Anber](https://github.com/Anber)! - Add `defineParts()`, which declares the public classes of a component and the states that it shows in attributes. See [Parts and states](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md).
  - `defineParts("acme-select", { root: { states: ["disabled"] }, popup: { states: ["open", "side"] } }, { states: { disabled: true, open: true, side: ["top", "bottom"] } })` gives a handle for each part. `className` is `acme-select` for `root` and `acme-select__popup` for `popup`, or the `className` that the part declares. `is`, `not` and `when` hold a selector for each state, for use as keys in `css()` and recipes: `select.popup.is.side.top` is `&[data-side="top"]`.
  - A state is the presence of an attribute, one value of it, or one of a list of values. The components of a library may share one vocabulary, typed with `StateVocabulary`. TypeScript reports a state that a part does not list and a value that a state does not have.
  - A `/** */` comment on the line above a part or a state shows in the editor where its handle is read. See [Handles](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md#handles) for a library that keeps its vocabulary in a module of its own.
  - The build writes a plain object in place of the call, and no CSS. An application reads the parts of a published library without running it.
  - New types: `Block`, `BlockMeta`, `Part`, `PartSpec`, `PartSpecs`, `StateEntry`, `StateSelectors` and `StateVocabulary`, in `dx-styles/test-support` too.

- [#101](https://github.com/dx-styles/dx-styles/pull/101) [`c89ef79`](https://github.com/dx-styles/dx-styles/commit/c89ef790b4be87e36a473b3f9617e70e17b7a6fb) Thanks [@Anber](https://github.com/Anber)! - Recipes take the parts of a component, and put the public class of each part first in what they return. See [Recipes over parts](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md#recipes-over-parts).
  - `slotRecipe({ parts: select })` has a slot for each part of the block that `defineParts()` declares. A part without styles has its class too: `selectStyles().itemIndicator` is `"acme-select__item-indicator"`. `slots` beside `parts` lists private elements, with generated classes only.
  - `recipe({ part: select.trigger })` does the same for one part, also for one that `extendParts()` adds.
  - The class is written whole and first in the semantic and the atomic output, with `minifyClassNames`, without the plugin and in `dx-styles/test-support`. A recipe without parts keeps its CSS and its code, apart from the new hashed names.
  - A style handle of a recipe over parts brings the class of the part. After a library moves a recipe to parts, an element that an application styles with such a handle is found as that part.
  - A part in the place of a style, such as `css(select.trigger)` or `css({ "& > a": select.trigger })`, is an error.
  - The types `VariantDefinitions` and `SlotVariantDefinitions` are exported. A library that emits declarations can now export a recipe without variants, which TypeScript refused with TS2883 or TS2742.

- [#96](https://github.com/dx-styles/dx-styles/pull/96) [`752798e`](https://github.com/dx-styles/dx-styles/commit/752798e8a6b0a96eb32655df9bc1ce3ef2c6fa32) Thanks [@Anber](https://github.com/Anber)! - `defineParts()` takes states on selectors, for components that show a state in a class or a pseudo-class, and states of one part.
  - `{ selector: ":focus-visible" }` gives `&:focus-visible`, `&:not(:focus-visible)` and `.acme-select:focus-visible`. The selector is one compound; lists and combinators stand in brackets, as in `:is(:disabled, .is-disabled)`. A pseudo-class that some browser does not know, or that a build changes, is an error: see [States on selectors](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md#states-on-selectors).
  - `localStates` declares states of one part, so that two parts may have a state of one name with different selectors.

- [#102](https://github.com/dx-styles/dx-styles/pull/102) [`72039a2`](https://github.com/dx-styles/dx-styles/commit/72039a28a6c64f4eca3aadd4e5ec640f512ff4c6) Thanks [@Anber](https://github.com/Anber)! - Add `collectStylingManifest()` in `dx-styles/manifest`, which makes one JSON file of what a library lets others style. See [Styling manifest](https://github.com/dx-styles/dx-styles/blob/main/docs/manifest.md).
  - A library builds with WyW's `outputMetadata: true`, passes the parsed `.wyw-in-js.json` files to the function and writes the result. The file has the parts with the selectors of their states, the variants of recipes over parts, the custom properties of the contracts with their descriptions, and what each theme sets, with its conditions. Documentation pages, editors and tests read it without dx-styles. Its type is `StylingManifest`.
  - The text does not depend on the order of the files or on the tool that built them.
  - The format of the file is experimental: a minor release may rename or remove a field, and `version` then goes up. Within one version the file only gains fields. The function is stable.
  - An error lists the names that are declared twice, such as a block in two modules, with both modules.

- [#71](https://github.com/dx-styles/dx-styles/pull/71) [`1df5640`](https://github.com/dx-styles/dx-styles/commit/1df56403dd496f8ed8cfc2514ee3791739db2e8f) Thanks [@Anber](https://github.com/Anber)! - `dx-styles/test-support` now exports `createVar`, `setVar` and `varName`, so it replaces every value export of the root entry in tests. See [how to do it](https://github.com/dx-styles/dx-styles/blob/main/docs/wyw-integration.md#testing-without-the-plugin) under Bun, Vitest, Jest and Angular.

- [#122](https://github.com/dx-styles/dx-styles/pull/122) [`cb57ace`](https://github.com/dx-styles/dx-styles/commit/cb57acecba81380c988171d4854482ac2d01b197) Thanks [@Anber](https://github.com/Anber)! - In development, a call that the build plugin did not process warns in the console and names its place. Such a call returns a class that no CSS has, or a name that is not the one in the CSS, and nothing said so. `css()`, `keyframes()`, `recipe()`, `slotRecipe()`, `createVar()`, `createTheme()` and `createGlobalTheme()` warn once each, where `NODE_ENV` is `development`. Tests and `dx-styles/test-support` print nothing, and a production bundle does not hold the message. See [A class without CSS](https://github.com/dx-styles/dx-styles/blob/main/docs/getting-started.md#a-class-without-css).

- [#103](https://github.com/dx-styles/dx-styles/pull/103) [`1482a13`](https://github.com/dx-styles/dx-styles/commit/1482a1399d7dce5c9ff8c8beeaec479a2191cbd1) Thanks [@Anber](https://github.com/Anber)! - An application can select a variant of a component's part, with a public class and an attribute: `.acme-select__popup[data-size="md"]`. See [Variants as attributes](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md#variants-as-attributes).
  - `variantAttributes` in the config of a recipe over parts names the parts that carry the attributes: `slotRecipe({ parts: select, variantAttributes: ["root", "popup"], … })`, or `recipe({ part: select.trigger, variantAttributes: true, … })`.
  - The new function `variantAttributes(selectStyles, { size: "md" })` returns them for a choice, with the defaults: `{ "data-size": "md" }`. The component puts them on each of these parts, also in a portal. An axis of `true` and `false` is an attribute that is there or not. The type of the result is `VariantAttributes`.
  - Two axes with one attribute, and an axis with the attribute of a state of the part, are errors.
  - An attribute is public API, so list only the parts that applications style by variant.

### Patch Changes

- [#99](https://github.com/dx-styles/dx-styles/pull/99) [`69af41b`](https://github.com/dx-styles/dx-styles/commit/69af41b2f143e16b7aa87056b13b65956fe0363d) Thanks [@Anber](https://github.com/Anber)! - A build no longer loses what follows a dx-styles call in the same expression. In 1.x `css(base).concat(" is-open")` became the class alone, and `recipe(config)()` the recipe. The element now gets `is-open`, which it did not have before, and no message says so.

  At the top level of a module most such builds stop instead, with "base is not a function", or "Unexpected token" for an object written in the call (`@wyw-in-js/transform` 2.9.0 and older). `css(base).concat(" is-open")` builds there only where `base` is the result of a `css()` call in the same module.

  Add a class with `cx()`, and call a recipe where the component renders:

  ```tsx
  export const rootOpen = cx(css(base), "is-open");

  const button = recipe(config);

  export const Button = () => <button className={button()} />;
  ```

- [#93](https://github.com/dx-styles/dx-styles/pull/93) [`d6e37a8`](https://github.com/dx-styles/dx-styles/commit/d6e37a8ddfef17488462b8b7e131716168020ecf) Thanks [@Anber](https://github.com/Anber)! - Build a style in the atomic output that sets one property under a condition and under a `:not(:is(…))` which lists that condition, such as `&[data-side="top"]` and `&:not(:is([data-side="top"], [data-side="bottom"]))`. No element matches both, but the build took them for conditions that can meet, and stopped.

- [#106](https://github.com/dx-styles/dx-styles/pull/106) [`3563a8f`](https://github.com/dx-styles/dx-styles/commit/3563a8f5a8dd512ceb7ec66b69eb35493779badc) Thanks [@Anber](https://github.com/Anber)! - The build error for a style that needs the classes of a recipe of the same package, such as `css(createRecipeStyleHandles(button).root)`, says what is wrong and what to write. It said that the call "requires a dx-styles recipe", which `button` is. `variantAttributes(button, …)` at the top level of a module gives the same error when the build runs it.

- [#87](https://github.com/dx-styles/dx-styles/pull/87) [`ccf77fa`](https://github.com/dx-styles/dx-styles/commit/ccf77faaaf262398abd77218f9cf9e779228ab2e) Thanks [@Anber](https://github.com/Anber)! - A page no longer loads code of `css()` that it does not call. In 1.x a style handle brought the registry of styles that `css()` reads, and with Vite 8 so did `cx()`, `varName()` or a compiled recipe alone.

  The size of a page that imports one of these, minified and gzipped with Vite 8, in bytes:

  | The page imports                                   | 1.7.2 | 2.0  |
  | -------------------------------------------------- | ----- | ---- |
  | `cx`                                               | 1149  | 404  |
  | `varName`                                          | 987   | 451  |
  | `setVar`                                           | 999   | 543  |
  | `assignVars`                                       | 1128  | 869  |
  | `createStyleHandle`                                | 1590  | 301  |
  | `dx-styles/runtime`, which compiled recipes import | 1691  | 1014 |

  Without the build plugin the calls check their arguments as the build does, and recipes carry the code for parts, so such a page is larger: 2.1 → 3.7 kB with `css()`, 2.8 → 7.6 kB with `recipe()`, 3.1 → 8.3 kB with `slotRecipe()`.

- [#123](https://github.com/dx-styles/dx-styles/pull/123) [`c0b2dbc`](https://github.com/dx-styles/dx-styles/commit/c0b2dbcd292af08b991be821a9987591a6f73efe) Thanks [@Anber](https://github.com/Anber)! - `resolveStyle()` of `dx-styles/test-support` names itself and the class that it does not know, such as that of a theme or of your own CSS. It said that `css()` got a wrong argument.

- [#122](https://github.com/dx-styles/dx-styles/pull/122) [`6e6508c`](https://github.com/dx-styles/dx-styles/commit/6e6508c6a55c8d2619b1878ade68b37d80cd7b1f) Thanks [@Anber](https://github.com/Anber)! - `dx-styles/test-support` exports every type of the root entry. It lacked 18 of them, `RecipeVariantProps`, `StyleHandle` and `StyleObject` among them, so with a TypeScript `paths` alias from `dx-styles` to it, as the guide gives for Angular, an import of such a type was an error.

- [#94](https://github.com/dx-styles/dx-styles/pull/94) [`309118d`](https://github.com/dx-styles/dx-styles/commit/309118d48dafefa7bf0626b99e83c77c1bf0303a) Thanks [@Anber](https://github.com/Anber)! - An error that is thrown while a build computes the argument of `keyframes()` is the message of the build error, as for the other calls. 1.x said that the argument has the wrong form.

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
