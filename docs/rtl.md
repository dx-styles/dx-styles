# RTL Authoring

Prefer logical CSS properties for layouts that follow document direction.

```ts
export const item = css({
  paddingInlineStart: "12px",
  insetInlineEnd: 0,
  textAlign: "start",
});
```

When a style is written with physical sides that should swap in right-to-left, mark it with
`$rtl: true`.

```ts
export const arrow = css({
  $rtl: true,
  left: 0,
  marginLeft: "4px",
  paddingRight: "8px",
  textAlign: "left",
});
```

The build writes each side under its logical name, in the rule and at the place where it stands:

| In the style                   | In the CSS                                   |
| ------------------------------ | -------------------------------------------- |
| `left`, `right`                | `inset-inline-start`, `inset-inline-end`     |
| `marginLeft`, `marginRight`    | `margin-inline-start`, `margin-inline-end`   |
| `paddingLeft`, `paddingRight`  | `padding-inline-start`, `padding-inline-end` |
| `textAlign: "left"`, `"right"` | `text-align: start`, `end`                   |

In left-to-right the element looks the same, and in right-to-left the browser swaps the sides. There
is no second rule: a shorthand, a state, an at-rule key or a later class that wins in left-to-right
wins in right-to-left too. Values are copied as they are, with `!important`, `var()` and lists of
fallback values.

Only one thing moves: a `paddingTop`, `paddingBottom`, `marginTop` or `marginBottom` after such a side is
written before it. cssnano before 9, which webpack and Next.js run, would otherwise drop the side. Write
`paddingTop` before an `@media` key that sets `padding`: behind that key it cannot move.

csso can swap a side of `$rtl` and a shorthand, also of two classes, so that the wrong one wins. Set its
option `restructure: false`, or use another minifier.

Shorthands, borders, corners, `float`, transforms, shadows and CSS variables stay as written.
Hyphenated names (`"margin-left"`) stay too: use the camel-case ones. So does the property in a
`transition`, and `left 200ms` does not run in right-to-left: write `inset-inline-start 200ms`, which runs
in both.

The marker holds for the keys nested in the style, the states of [parts](./parts.md#states) among them.
`$noflip: true` stops it for a subtree:

```ts
export const icon = css({
  $rtl: true,
  paddingLeft: "8px",
  "&::before": {
    $noflip: true,
    left: 0,
  },
});
```

The build removes both markers. Descriptors in `@keyframes`, `@position-try`, `@page` and other
at-rules that hold no rules of the element keep their sides.

## Keys for right-to-left only

`&:dir(rtl)`, `&:dir(rtl)` before a pseudo-element (`&:dir(rtl)::before`) and `:dir(rtl) &` keep
their sides under `$rtl` too. Write in them what right-to-left should have, and reset the side that
`$rtl` set:

```ts
export const badge = css({
  $rtl: true,
  left: "8px", // in right-to-left: right 8px
  "&:dir(rtl)": { left: "4px", right: "auto" },
});
```

Many builds turn `:dir(rtl)` into a list of languages: there such a key works on a page with
`lang="ar" dir="rtl"` and does nothing with `lang="en" dir="rtl"`. [Browsers and build
targets](#browsers-and-build-targets) names them.

These keys are plain CSS and weigh one class more than the style, so in right-to-left they also win over
an `@media` key after them. Repeat them in it when it sets the side too. In the atomic output such a pair
builds only when the conditions exclude each other:

```ts
export const badge = css({
  $rtl: true,
  left: "8px",
  "&:dir(rtl)": { left: "4px", right: "auto" },
  "@media (width >= 40rem)": {
    "&:not(:dir(rtl))": { left: "20px" }, // without it: a build error for atoms
    "&:dir(rtl)": { left: "auto", right: "20px" },
  },
});
```

In every other key, such as `&:hover:dir(rtl)`, `$rtl` writes the logical names. That goes for a key on
the attribute or on a class of the page (`.rtl &`) too, so its sides would be swapped once more. Add
`$noflip: true` to such a key:

```ts
export const badge = css({
  $rtl: true,
  left: "8px",
  '[dir="rtl"] &': { $noflip: true, left: "auto", right: "4px" }, // without $noflip: left 4px
});
```

Such a key works in every build and asks for the attribute on an ancestor, such as `<html>`. `&:dir(rtl)`
in its place needs a build that keeps `:dir()`.

- Beside a `&::before` key write `&:dir(rtl)::before`. Browsers drop the selector of a `&:dir(rtl)`
  key inside it.
- Inside a `":global()"` block of a style with `$rtl`, `:dir(rtl) &` is read as `&:dir(rtl)`, since
  WyW before 2.9 drops what stands before `&` there. Under `$noflip: true`, or without `$rtl`, write
  `&:dir(rtl)`.
- For an ancestor and the direction together write `&:dir(rtl)` inside `.acme-dark &`. Inside
  `& :global(.acme-dark)`, which builds only in the semantic output without `cascade`, it works under
  `$rtl` or `$noflip`, and WyW before 2.9 drops any other selector there.

## Where the sides need your help

**Classes that meet on one element.** `$rtl` changes the style that has it and no other. With a class
without `$rtl` on the element, before or after it, right-to-left gets both sides:

```ts
const base = css({ paddingLeft: "4px" });
const wide = css({ $rtl: true, paddingLeft: "8px" });
cx(base, wide); // right-to-left: padding-left 4px and padding-right 8px
```

Set `$rtl: true` in both. The same holds for a recipe: a variant does not take the marker from its
base. `css(base, { … })` merges the two styles before `$rtl` is read, so there one marker is enough.

A rule for a tag is such a class too. Under a reset with `ol, ul { padding-left: 2rem }`, a list with
`{ $rtl: true, paddingLeft: 0 }` keeps 2rem on the left in right-to-left. Write `padding: 0`, or both sides.

A package built with dx-styles 1.x has a separate `:dir(rtl)` rule or atom that is more specific, so
in right-to-left its sides win over a later class of yours, through `cx` too: build the package with
2.x, or put its CSS into a lower cascade layer.

**Vertical writing.** With `writing-mode: vertical-rl`, `padding-inline-start` is the top. A style
that sets a vertical `writingMode` in one place and a side under `$rtl` in another does not build,
and neither does a recipe whose parts can meet that way. There are three ways out:

- put the sides under `$noflip: true`, and those for right-to-left, with a reset of the first ones, under
  `&:dir(rtl)`;
- write the logical property that you mean;
- move the side into the variants that are horizontal.

When the writing mode comes from another class, an ancestor or another slot, the build cannot see it, and
the sides turn in left-to-right too: take the first way out there.

A `writingMode` from a token or a variable counts as vertical, since the build does not know its value.

**A `direction` in CSS.** The sides follow the CSS `direction` of the element. A style with
`direction: "rtl"` (a path that is cut at its start), `direction: "ltr"` (a number) or a `direction` from a
token or a variable, and a side or `textAlign` under `$rtl`, therefore does not build: `paddingLeft` would
become the right padding in left-to-right. The ways out are those of vertical writing, also for a
`direction` from another class, an ancestor or another slot, which the build cannot see.

**Elements with a `dir` of their own.** The sides follow the element, not the page. On a right-to-left page
`dir="ltr"`, `dir="auto"` with Latin text and `<input type="tel">`, which browsers make left-to-right, keep
their sides. On a left-to-right page `dir="auto"` turns them when the text is Hebrew or Arabic. An icon
beside such an input follows the page, so the padding that makes room for it is then on the other side. To
follow the page too, write both sides yourself:

```ts
export const phone = css({
  $noflip: true,
  paddingLeft: "32px",
  '[dir="rtl"] &': { paddingLeft: 0, paddingRight: "32px" },
});
```

**`text-align`.** `start` is inherited as `start`, so a child with a `dir` of its own aligns to its own
start, on left-to-right pages too: a Hebrew comment with `dir="auto"` below `textAlign: "left"` moves to
the right, and so does text under `unicode-bidi: plaintext`. To follow the page, write `textAlign: "left"`
under `$noflip: true`, and `textAlign: "right"` under `&:dir(rtl)`. `getComputedStyle()` returns
`start`, not `left`.

**`::first-letter`.** Chromium does not read `padding-inline-start` there, so a padding of
`&::first-letter` under `$rtl` does not build. Put it under `$noflip: true`, and the padding for
right-to-left, with `0` for the first one, under `&:dir(rtl)::first-letter`. Margins work.

**Tests.** In jsdom before 31 and in happy-dom up to 21.0.4, `getComputedStyle(element).paddingLeft` is
empty or 0 when the CSS sets `padding-inline-start`: read `paddingInlineStart` there, or use a browser.

## In the atomic output

A side of `$rtl` is the left or the right one there, never the top, so it builds next to `top` and
`marginTop`. In left-to-right a later `paddingLeft` replaces an earlier one, with the marker or without it.
In right-to-left the two are different sides, and an atom cannot keep both. A recipe that sets a pair of
sides with `$rtl` in one place and without it in another therefore does not build:

```ts
recipe({
  base: { paddingLeft: "4px" },
  variants: { size: { lg: { $rtl: true, paddingLeft: "8px" } } },
}); // error: set $rtl: true in both
```

`cx` cannot check this. An atom of `paddingRight` without `$rtl` and one of `paddingLeft` with it both set
the right padding in right-to-left, and which one wins is chance. Set `$rtl: true` in both styles. The
build checks a recipe for the styled element only: of a side that it sets for a child (`& .c`) with `$rtl` in
one place and without it in another, right-to-left has the later one, and there is no error.

For a `&:dir(rtl)` key next to an `@media` key, see [Keys for right-to-left only](#keys-for-right-to-left-only).

## Browsers and build targets

Browsers have these properties since Chrome and Edge 87, Safari 14.1 and Firefox 63. The default builds of
Vite 8, Next.js 16 and Rsbuild 2 keep the names. Two tools rewrite them for older targets.

**Lightning CSS** writes a side under a list of languages: `.badge:not(:is(:lang(ar), …)) { left: 0 }`.
It does so for `left` and `right` below Chrome and Edge 87 or Safari 14.1, for margins and paddings below
Chrome 69, Edge 79 or Safari 12.1, and for `text-align` below Edge 79. Such a rule follows the language of
the page and not its direction, and where the two disagree an element can get both sides. It is also more
specific, so in left-to-right too it wins over a later class without `$rtl`, and over a shorthand of the
same style in an `@media` key or a variant:

```ts
css({ $rtl: true, paddingLeft: "32px", "@media (width < 40rem)": { padding: "8px" } });
// for Chrome 68 or Safari 12.0 the left padding is 32px on a narrow screen too
```

These builds have such targets:

| Build                                              | What it rewrites                               |
| -------------------------------------------------- | ---------------------------------------------- |
| Rspack 1 and 2 without Rsbuild, at their defaults  | all sides and `text-align`, in production only |
| Next.js 15 with Turbopack, for the CSS of a kit    | all sides                                      |
| Rsbuild 1, at its defaults                         | `left` and `right`                             |
| Vite 8 with `build.target` at `es2020` or `es2021` | `left` and `right`                             |
| Vite 8 with `build.target` at `es2018` or `es2019` | all sides                                      |

**postcss-preset-env** from version 8 writes the sides for left-to-right only at its default browsers, so
right-to-left is not mirrored.

Raise the targets in the application, whose build also reads the CSS of its kits:

```json
{ "browserslist": ["chrome 111", "edge 111", "firefox 114", "safari 16.4"] }
```

Rspack 2 reads it only if its `target` is left out or names it, such as `["web", "browserslist"]`. In Rspack 1,
or beside a `target` of your own, list the minimizers with their targets:

```js
optimization: {
  minimizer: [
    new rspack.SwcJsMinimizerRspackPlugin(),
    new rspack.LightningCssMinimizerRspackPlugin({
      minimizerOptions: { targets: ["chrome 111", "edge 111", "firefox 114", "safari 16.4"] },
    }),
  ],
},
```

Vite does not read a browserslist either. Set `build.cssTarget` there, which leaves the target of the
JavaScript as it is. A kit does so in its own build too, since the CSS that it publishes stays rewritten:

```ts
export default defineConfig({
  build: {
    target: "es2020",
    cssTarget: ["chrome111", "edge111", "firefox114", "safari16.4"],
  },
});
```

For postcss-preset-env, the option `features: { "logical-properties-and-values": false }` also keeps the names.

`&:dir(rtl)`, which you write yourself, needs Chrome and Edge 120 and Safari 16.4. For older targets, such as
those above and the defaults of Vite 8, Rsbuild 2, Rspack 2 and Next.js 16 with Turbopack (for the CSS that
the application imports), Lightning CSS turns it into the same list of languages.
