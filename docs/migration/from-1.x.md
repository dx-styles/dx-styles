# Migrating from dx-styles 1.x

Most projects should need few of the changes below, or none. Update dx-styles, then run the type check,
the build and the tests, and look their messages up here. Read the first table in any case: its changes
give no message.

For six months after 2.0.0, 1.x gets fixes for regressions and security problems, and nothing new.

## Changes without an error

| Change | Write |
| --- | --- |
| An application on 1.7.1 or older with a library on 2.0 loses the values that `createTheme()` and `assignVars()` give to tokens with a [default](../tokens-and-themes.md#defaults) | 1.7.2 or 2.0 in the application |
| Classes, `createVar()` and `keyframes()` have new hashed names, so CSS and tests that hold an old one miss. The properties of a contract and most atomic classes keep theirs | A selector on a [part](../parts.md#style-a-part-from-an-application). To keep the names of 1.x, set WyW's `classNameSlug` to `"[title]_[hash]"`, or to `"[hash]"` without `displayName` |
| A list or an object as the value of a variant selects nothing. 1.x took `["sm"]` for `"sm"` | `button({ size: "sm" })` |
| `css(base).concat(" is-open")` has both classes. 1.x lost `is-open` | `cx(css(base), "is-open")` |
| With WyW's `preprocessor: "none"` or a function of your own, an `@media` key or another nested key wins over a declaration after it, as with stylis. In 1.x the later one won | The value of the declaration in the nested key too |
| In the atomic output, `WebkitTextStrokeWidth` and `WebkitTextStrokeColor` win over a rule of your own with one class | One more class in the selector of your rule |
| `$rtl: true` writes the sides of a style as logical properties | See [Right-to-left](#right-to-left). Read it also if only a library of yours has `$rtl`: some build targets change its sides in left-to-right |

## Install

A library can move before its application or after it. An application that stays on 1.x needs 1.7.2
for a library on 2.0. With 1.7.1, TypeScript also reports TS2345 for the library's tokens.

If npm stops with `ERESOLVE` or warns of it, the library has dx-styles in its `peerDependencies`:

- **Application on 2.0, library on 1.x.** Add an override to the application's `package.json`:

  ```json
  {
    "overrides": { "@acme/ui": { "dx-styles": "$dx-styles" } }
  }
  ```

- **Application on 1.x, library on 2.0.** Update the application. An override would give the library
  a dx-styles without the new functions, such as `defineParts()`.

If you publish the library, list dx-styles in its `dependencies`. npm then installs both versions.

## TypeScript

| Error | Code | Write |
| --- | --- | --- |
| TS2769 | A number in `createTheme()` | `"8px"`, or `"8"` for a number without a unit. For a `0` in a constant, `"0"` |
| TS2322 | A number in an object of the type `ContractValues<T>` | Strings, for a theme. The type `PartialContractValues<T>`, for `assignVars()` |
| TS2339 | `style.color`, where `style` is the result of `assignVars()` or `setVar()` | `{ ...assignVars(tokens, values), color: "red" }` |
| TS7053 | `style[name]`, where `name` is a `string` | `const style: Record<string, string \| number> = …` |
| TS2540 | A write into a contract | A new object: a contract is read only |
| TS2322, TS2345, TS2367, TS2769 | The result of `varName()` beside any other string: `let name = varName(ref)` that is set again, `names.includes(name)` for `const names = [varName(ref)]`, `expect(varName(ref)).toBe(name)` | The type `string`: `let name: string = varName(ref)`, `const names: string[] = [varName(ref)]`, `expect<string>(varName(ref)).toBe(name)` |
| TS2322, TS2345 | A function that walks a `ContractShape` down to its strings | [A walk over a contract shape](#a-walk-over-a-contract-shape) |
| TS2339, TS2551 | A variant, value or slot that the recipe does not have, in its handles or in `variantProps` | The right name. If the recipe has no variants, remove that code |
| TS7053 | `handles.variants.size[name]`, where `name` is a `string`. Also `handles.variants.columns[2]` of a library on 1.x | [Handles of any recipe](#handles-of-any-recipe) |
| TS2322, TS2339, TS2345 | `typeof buttonHandles` for another recipe, `ReturnType<typeof createRecipeStyleHandles>`, a function over `Recipe<V>` | [Handles of any recipe](#handles-of-any-recipe) |
| TS2322, TS2339, TS2353 | Variants of `slotRecipe<"root">({ … })`, also as props of a component | `slotRecipe({ … })` |
| TS2322, TS2345, TS2558 | `splitRecipeProps<…>()`, `createRecipeStyleHandles<…>()`, and the same for slots | No type arguments |
| TS2344 | `T extends Recipe<infer V> ? RecipeConfig<V> : never` | `infer V extends VariantDefinitions`. For a `SlotRecipe`, `infer V extends SlotVariantDefinitions<string>` |
| TS2339 | `splitRecipeProps(value, props).variantProps.size`, where `value` is `any` | `value as typeof button` |
| TS2375, TS2379 | `handles.slots` for a type with optional slots, under `exactOptionalPropertyTypes` | `root?: StyleHandle \| undefined` |
| TS2322, TS2344, TS2375, TS2379 | `Required<RecipeVariantProps<typeof button>>["size"]`, or `variantProps` for a component with `size?: "sm"`, under `exactOptionalPropertyTypes` | `NonNullable<RecipeVariantProps<typeof button>["size"]>`, and `size?: "sm" \| undefined` in that component |
| TS2322, TS2741 | The type `StyleHandle` for a handle of a library on the other major version | No annotation. `css()` takes the handle |

### Handles of any recipe

```ts
import { createRecipeStyleHandles, type RecipeStyleHandles } from "dx-styles";

const handles: RecipeStyleHandles = createRecipeStyleHandles(button);
export const sizeHandle = (name: string) => handles.variants.size[name];
```

For slot recipes the type is `SlotRecipeStyleHandles`. Without type arguments both take any name, as
in 1.x.

### A walk over a contract shape

A leaf of a shape may now be an [object whose keys all start with `$`](../tokens-and-themes.md#leaves).
Tell it from a group before you go down:

```ts
import type { ContractLeaf, ContractShape } from "dx-styles";

const isGroup = (value: ContractLeaf | ContractShape): value is ContractShape =>
  typeof value === "object" &&
  value !== null &&
  // "$root" is reserved for the value of a group itself.
  Object.keys(value).every((key) => !key.startsWith("$") || key === "$root");

export const countLeaves = (shape: ContractShape): number =>
  Object.values(shape)
    .map((value) => (isGroup(value) ? countLeaves(value) : 1))
    .reduce((sum, count) => sum + count, 0);
```

## Build

| Message | Code | Write |
| --- | --- | --- |
| `which 1.x wrote as 4px` | A number in a theme, or on a custom property in `css()` or `keyframes()` | `"4px"`, or `"4"` where the property is read as a number, such as a font weight |
| `is not one complete value` | In a theme: `"calc(1px"`, `"https://acme.example"`, `"4px /* gap */"`, `"4px;"` | The missing bracket. Quotes or `url()` around the address. The value without the comment or the `;` |
| `the property of the leaf itself` | In a theme: `{ bg: tokens.bg }`, or `` `color-mix(in srgb, ${tokens.bg}, black)` `` for `bg` | The value itself in place of the reference. To keep the value from outside the theme, leave `bg` out, with `{ partial: true }` |
| `is not complete` | In a style: `"calc(1px"`, `"red // brand"`, `"url(data:image/svg+xml,<svg fill='red'/>)"` | The missing bracket. `/* brand */`. Quotes around the address in `url()` |
| `is not complete` | In a style: `"url(var(--image))"` | `"var(--image)"`, with the whole `url("…")` in `--image` |
| `holds an object or undefined` | `` `url(${image})` ``, `` `& ${missing}` `` | `` `url(${image.src})` ``. A selector that exists |
| `is a reference to a custom property` | In a style: `{ [gap]: "8px" }`, where `gap` is a `createVar()` or a leaf of a contract | `{ ...setVar(gap, "8px") }` |
| `has an unknown key`, `has an unknown option` | `defaultVariant` in a recipe | `defaultVariants`: the message lists the known names |
| `holds "."` | `{ space: { "0.5": null } }` in a contract | `{ space: { "0.5": { $name: "space-half" } } }`, or another key |
| `Keys that start with "$"` | `{ $gap: null }` in a contract | `{ gap: null }` |
| `is not one var() reference` | `"var(--acme gap)"` in a contract that you wrote by hand | `"var(--acme-gap)"` |
| `is not a function`, `Unexpected token` | `css(red).concat(" is-open")` at the top level of a module, where `red` is a style object or an imported `css()` result | `cx(css(red), "is-open")` |
| `is not a function`, `Unexpected token` | `recipe(config)()`, or `css(button())` with a recipe, at the top level of a module | `const button = recipe(config)`, and `button()` in the component |
| `and $rtl writes` | A side or `textAlign` under `$rtl`, with a vertical `writingMode` or a `direction` in the same style or recipe | To keep the side: `$noflip: true`, and under `"&:dir(rtl)"` the other side, with `0` or `auto` for this one. To follow the text: `paddingInlineStart` |
| `and $rtl writes` | A padding of `&::first-letter` under `$rtl` | `$noflip: true`, and under `"&:dir(rtl)::first-letter"` the other padding, with `0` for this one |
| `set $rtl: true` | In the atomic output: a recipe that sets a side with `$rtl` in one place and without it in another | `$rtl: true` in both |
| `Versions of WyW read :global() keys`, `the selector around a :global() rule` | In the atomic output: a selector key with `:global(` that is no `":global()"` block, such as `":global(body)"`, `"& :global(.dark)"` or `":global(.dark) &"`, or such a block below `"&:hover"` | `":global()": { body: { … } }`, and `".dark &"` for the other two. Below `"&:hover"`: `"&:hover .chip"`. A list for this element has `&` in every item, `".dark &, .dim &"`, and a list for the page is one key of the block, `"html, body"`. A build names one key at a time, so search your sources for `:global(`; `"@keyframes :global(wave)"` stays. [What to write](../wyw-integration.md#global-keys) |
| `a ":global()" block` | In the atomic output: in such a block, `":global(.chip)"`, a declaration of its own, `"&:hover"` or `"> .chip"` as its key, or `".dark &"` below `".chip"` | For this element, the key outside the block. For the page, the whole selector as a key of the block: `".dark .chip"` |
| `a longhand wins over its shorthand` | In the atomic output: `WebkitTextStrokeColor` or `WebkitTextStrokeWidth` before `WebkitTextStroke`, or in the base of a recipe with `WebkitTextStroke` in a variant | `WebkitTextStroke` first. In the variant, the two longhands in its place |

## Right-to-left

`$rtl: true` writes `left` as `inset-inline-start`, `paddingRight` as `padding-inline-end` and
`textAlign: "left"` as `start`, in the same rule. 1.x wrote a second rule for right-to-left, which often won
over an `@media` key or a later class, and no longer does. These changes give no message, and some of them
show in left-to-right too:

| Code | In 2.0 | Write |
| --- | --- | --- |
| A side with `$rtl` in one place and without it in another, in either order: `cx(css({ paddingLeft: 4 }), css({ $rtl: true, paddingLeft: 8 }))`, or the base and a variant of a recipe | Right-to-left has a padding on both sides | `$rtl: true` in both |
| `{ $rtl: true, paddingLeft: 0 }` on a list, under a reset with `ul { padding-left: 2rem }` | Right-to-left keeps 2rem on the left | `padding: 0`, before the side if you set one |
| A `'[dir="rtl"] &'` or `".rtl &"` key in a style with `$rtl` | Its sides are swapped | `$noflip: true` in the key |
| A `"&:dir(rtl)"` key in a style with `$rtl` | Its sides stay as you wrote them. 1.x mirrored them | The sides for right-to-left, and a reset of the other ones: `auto` for `left` and `right`, `0` for paddings and margins |
| `$noflip: true` in an `@media` or `"&:hover"` key of a style with `$rtl` | Right-to-left has the side of the key and the one around it | Both sides in the key |
| A list, `paddingLeft: ["4px", "var(--gap)"]`, or `!important` in `textAlign` under `$rtl`. A `".dark &"` key there, with the class on `<html>`. A pseudo-element there, such as `"&::before"`, under WyW's `preprocessor: "none"` | Right-to-left is mirrored. 1.x did not mirror it | `$noflip: true`, if the sides must stay |
| A side in a `":global()"` key of a style with `$rtl`. A `"&:dir(rtl)"` key below `"& :global(.dark)"`, with `$rtl` or `$noflip` | The mirrored side, and the key, apply in right-to-left only. In 1.x they applied in left-to-right too, except in the semantic output with WyW 2.9. In the atomic output `"& :global(.dark)"` is a build error now: `".dark &"` | What left-to-right should have, if your style made up for that |
| `$rtl` on `<input type="tel">`, on an element with a `dir`, or under a class that sets `direction` or a vertical `writing-mode` | The sides follow the element, not the page, in left-to-right too. In vertical writing they are the top or the bottom | [Both sides](../rtl.md#where-the-sides-need-your-help) |
| `textAlign: "left"` with `$rtl`, above a child with a `dir` | The child aligns to its own start, in left-to-right too | `"left"` under `$noflip: true`, and `"right"` under `"&:dir(rtl)"` |
| `$rtl` in a build that turned the `:dir(rtl)` of 1.x into a list of languages, such as Vite 8 at its defaults | The sides follow the direction of the element, not its `lang`: a page with `lang="en" dir="rtl"` is mirrored now, and one with `lang="ar"` and no `dir` is not | `dir="rtl"` on `<html>` |
| A build for older browsers, such as Rspack at its defaults or `build.target: "es2020"` in Vite | In left-to-right too the sides win over a later class without `$rtl`, and over a shorthand in an `@media` key | [Newer targets](../rtl.md#browsers-and-build-targets) |
| postcss-preset-env from version 8 | Right-to-left is not mirrored | [Its option](../rtl.md#browsers-and-build-targets) that keeps the names |
| A library on 1.x in an application on 2.0 | Its sides for right-to-left win over your `$rtl` styles too, not only over plain ones | The library on 2.0, or in a lower cascade layer |
| `getComputedStyle(element).paddingLeft` in jsdom before 31 and in happy-dom | Empty, `0` or `auto` | `paddingInlineStart` |

If csso minifies your CSS, or cssnano before 9, as in webpack and Next.js, read [what they do to a
side](../rtl.md) too.

## In the browser and in tests

- `assignVars()` throws `is not one var() reference` for a leaf that 1.x left out, such as `"10"` in a
  contract that you wrote by hand. The build does not see it. Take the leaf out.
- Without the plugin, as in many tests, the calls throw the messages of the build.
- Snapshots change once: the hashed names, and some classes that start with `dxs_`, `dxt_` or `dxk_`.
- In `dx-styles/test-support`, `css(handle)` keeps the class of the handle, and `resolveStyle()`
  returns its styles too.

## New options

You can move without them.

`import "dx-styles"` no longer types the options of dx-styles in WyW's config.
`dxStylesProcessors()` does:

```ts
import wyw from "@wyw-in-js/vite";
import { dxStylesProcessors } from "dx-styles";

wyw({ processors: dxStylesProcessors({ cascade: { layer: "acme" } }) });
```

[`cascade`](../wyw-integration.md#the-cascade-option) can replace `layer: "acme"`, which still works.
Tokens, themes and components then have a fixed order inside the layer:

- A component wins over a theme class on the same element. With `layer` the later rule won.
- Any selector key with `:global(` but a [`":global()"` block](../wyw-integration.md#global-keys) is a build
  error, and so is any `@layer` but `reset`.
- The atomic output does not take `cascade`.
