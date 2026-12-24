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

Shorthands, borders, corners, `float`, transforms, shadows and CSS variables stay as written.
Hyphenated names (`"margin-left"`) stay too: use the camel-case ones.

The marker holds for the keys nested in the style. `$noflip: true` stops it for a subtree:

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

These keys are plain CSS and weigh one class more than the style, so in right-to-left they also win over
an `@media` key after them. Repeat them in it when it sets the side too.

In every other key, such as `&:hover:dir(rtl)` or `[dir="rtl"] &`, `$rtl` writes the logical names.

- Beside a `&::before` key write `&:dir(rtl)::before`. Browsers drop the selector of a `&:dir(rtl)`
  key inside it.
- Inside a `":global()"` block of a style with `$rtl`, `:dir(rtl) &` is read as `&:dir(rtl)`, since
  WyW drops what stands before `&` there. Under `$noflip: true`, or without `$rtl`, write
  `&:dir(rtl)`.
- Below a `& :global(.acme-dark)` key of a style with `$rtl`, `&:dir(rtl)` gives
  `.acme-dark .badge:dir(rtl)`. WyW drops other selectors nested there.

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

A package built with dx-styles 1.x has a separate `:dir(rtl)` rule or atom that is more specific, so
in right-to-left its sides win over a later class of yours, through `cx` too: build the package with
2.x, or put its CSS into a lower cascade layer.

**Vertical writing.** With `writing-mode: vertical-rl`, `padding-inline-start` is the top. A style
that sets a vertical `writingMode` in one place and a side under `$rtl` in another does not build,
and neither does a recipe whose parts can meet that way. Put the sides under `$noflip: true`, or write
the logical property that you mean. When the writing mode comes from another class, an ancestor or a
variable, the build cannot see it, and the sides turn in left-to-right too: give such styles
`$noflip: true`, and write the sides for right-to-left under `&:dir(rtl)`.

**The direction.** The sides follow the CSS `direction` of the element, which `dir` sets, and so
does `direction: rtl` in a class. `text-align: start` is inherited as `start`: a child with a `dir`
of its own aligns to its own start. `getComputedStyle()` returns `start`, not `left`.

**Tests.** In jsdom before 31 and in happy-dom up to 21.0.4, `getComputedStyle(element).paddingLeft`
is empty when the CSS sets `padding-inline-start`: read `paddingInlineStart` there, or use a browser.

## Browsers and build targets

Browsers have these properties since Chrome and Edge 87, Safari 14.1 and Firefox 63. At such
targets, which a default Vite 8 or Next.js 16 build has, bundlers keep the names.

For older targets Lightning CSS writes the sides as `left` and `right` under a list of languages
(`.badge:not(:is(:lang(ar), …)) { left: 0 }`). Such a rule has two faults: it follows the language of
the page and not its direction, and it is more specific, so a later class without `$rtl` no longer
wins over it, in left-to-right too. Below Chrome 69 and Safari 12.1 a page whose language and direction
disagree can even get both sides. **Next.js 15 with Turbopack has such targets by default.** Raise them
in the application, whose build also reads the CSS of its kits:

```json
{ "browserslist": ["chrome 87", "edge 87", "firefox 78", "safari 14.1"] }
```

In Vite, set `build.cssTarget` when it names older browsers.

`&:dir(rtl)`, which you write yourself, needs Chrome and Edge 120 and Safari 16.4. For older targets,
a default Vite 8 build among them, Lightning CSS turns it into the same list of languages.
