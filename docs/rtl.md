# RTL Authoring

Prefer logical CSS properties for layouts that follow document direction.

```ts
export const item = css({
  paddingInlineStart: "12px",
  insetInlineEnd: 0,
  textAlign: "start",
});
```

When a style object needs physical declarations and those declarations can be mirrored safely, mark
that subtree with `$rtl: true`.

```ts
export const arrow = css({
  $rtl: true,
  left: 0,
  marginLeft: "4px",
  paddingRight: "8px",
  textAlign: "left",
});
```

The extractor emits the authored declarations and an override in the styled element's own compound,
in the same at-rule scope: `.arrow:dir(rtl)` for the style itself, `.arrow:hover:dir(rtl)` for a
`&:hover` key, and, for a key that ends in a pseudo-element, the condition before it:
`.arrow:dir(rtl)::before` for `&::before`. Declarations inside an at-rule or a nested key of such
a key get the same selector inside that at-rule or key (`.arrow:dir(rtl)::before:hover`). Each item
of a selector list gets the condition, and inside a `":global()"` block it goes into each key's own
selector (`.acme-chip:dir(rtl)`). Below a `& :global(.acme-dark)` key the condition stays on the
styled element (`.acme-dark .arrow:dir(rtl)`). Nothing inside an at-rule that holds no rules of the
element is mirrored: `@keyframes`, `@position-try`, `@page`, `@font-face`, `@property`,
`@counter-style`, `@font-feature-values`, `@font-palette-values` and `@view-transition`.

The override of a style or key comes right after its own declarations, before the at-rule and nested
keys inside it. So a declaration inside an `@media` key, or inside `&:hover`, wins over the one
outside it in both directions:

```ts
export const badge = css({
  $rtl: true,
  left: "8px",
  "@media (min-width: 600px)": { left: "16px" }, // right-to-left: right 8px, then 16px
});
```

The atomic output does not build this example. There, on its own element or its pseudo-element, a
style with `$rtl` that sets a mirrored side outside an at-rule key may not set a side of that pair
inside it, directly or with a shorthand or a logical property. With `textAlign: "left"` outside the
key, only `"right"` builds inside it, and with `"right"` only `"left"`. An `!important` value inside
the key builds when the one outside is not `!important`, and so does a side in a key such as
`&:hover` inside the at-rule key, when no such key outside it sets a side of that pair. The other
side with the same value builds too. Write each value under a range of its own:

```ts
export const badge = css({
  $rtl: true,
  "@media (width < 600px)": { left: "8px" },
  "@media (width >= 600px)": { left: "16px" },
});
```

An at-rule key that sets only one side keeps, in right-to-left, the other side that the level around
it sets with a mirrored declaration (the list below). When that level sets the other side with a
shorthand, a logical property or a list of fallback values, or an authored right-to-left key before
the at-rule key sets it, the key resets it (`auto` for `left` and `right`, `0` for margins and
paddings): write both sides in the key. A more specific key, such as `&:hover` or `.acme-page &`, or
a selector list that holds one, resets the side it does not set, unless it has `$noflip: true`.
Neither the reset nor a value kept from the level around that is not `!important` wins over an
`!important` value of the same key: set both sides there too. When such a key sets one side with
`!important` and the level around it sets the other side with `!important`, the outer value gets the
weight of the key in right-to-left, so it also wins over a later recipe variant or a later class of
`cx`: set both sides with `!important` in the same key of the later part.

The override weighs one class more than the declarations it mirrors, so in right-to-left it wins
over a shorthand, a logical property or `textAlign: "center"` that wins over them in left-to-right
by order alone, or by an element name only (`html &`, `div&`). Inside an at-rule key the build
repeats such a declaration for right-to-left when a level around the key sets a mirrored one; of
`margin`, `padding` and `inset` it repeats the left and right sides. It does not do so in these
places, where you set the physical sides instead, or `textAlign` under `&:dir(rtl)`:

- a shorthand with `var()`, `calc()` or another function, with a keyword other than `auto`, or with
  a list of fallback values: the build reads only numbers, `0`, `auto`, and lengths and percentages
  in `ch`, `em`, `px`, `rem`, `vh`, `vw` and `%`;
- in the atomic output, a shorthand in a key that also sets one side, and any such declaration in an
  at-rule key inside or after another at-rule key that sets a mirrored value;
- a property that an authored `&:dir(rtl)` or `:dir(rtl) &` before the at-rule key sets: write the
  value under `&:dir(rtl)` inside the at-rule key too;
- an `!important` declaration in an at-rule key, when the mirrored one around the key is
  `!important` too;
- in an at-rule key after another at-rule key that sets a mirrored side, when no level around them
  sets one;
- in a recipe variant or another part of a composition: `marginLeft: 0, marginRight: 0` with
  `$rtl: true`, not `margin: 0`, over a base with `marginLeft: "8px"`;
- in a more specific key before an at-rule key that sets the same sides;
- in a key that is more specific by an element name only;
- after an at-rule key, under `cascade.preprocessor: "none"`.

With WyW's `preprocessor: "none"` a declaration after an at-rule key wins over it in left-to-right;
the build mirrors that only under `cascade.preprocessor: "none"`. Under `"none"`, write
`&:dir(rtl)`, not `:dir(rtl) &`, inside a key with a pseudo-element: browsers drop the latter there.

Only three authored keys are exempt from mirroring: `&:dir(rtl)`, `&:dir(rtl)` before a
pseudo-element (`&:dir(rtl)::before`), and `:dir(rtl) &`. Write the value that right-to-left should
have in them.

An authored `&:dir(rtl)` key in a style with `$rtl`, also inside a `&::before` key, goes with the
override generated for the style or key that holds it: the author's declarations win, and the
generated ones the author did not set stay. `&:dir(rtl)::before` beside a `&::before` key is an
ordinary rule with the specificity of the override: of the two, the later one wins. Under `$noflip`,
or in a style without `$rtl`, write `&:dir(rtl)::before` beside the `&::before` key: `&:dir(rtl)`
inside it gives a selector that browsers drop. An authored `:dir(rtl) &` key keeps its selector and
comes after the generated rule (in a `":global()"` block, see below).

`$rtl` still mirrors a key that holds `:dir(rtl)` in another place, such as `&:hover:dir(rtl)` or
`.acme-chip:dir(rtl)`: write `&:dir(rtl)` inside the `&:hover` key, or set `$noflip: true`. A key
with a right-to-left condition on an ancestor, such as `[dir="rtl"] &`, is mirrored like any other
key, also when `dir` is on `<html>`, where 1.x did not mirror it: write `&:dir(rtl)` or add
`$noflip: true`. A key such as `.dark &` is now mirrored also when the class and `dir` are both on
`<html>`, and the side it does not set is reset there.

Inside a `":global()"` block of a style with `$rtl`, an authored `:dir(rtl) &` is read as
`&:dir(rtl)`, since WyW drops what stands before `&` there. Under `$noflip: true` it is not, as in a
style without `$rtl`: its values then apply in left-to-right too, so write `&:dir(rtl)` there. The
override weighs one class more than its key in the block, which it did not in 1.x: a key that is
more specific by one class and is written before it, or by an element name only (`div.acme-chip`),
no longer beats it in right-to-left when it sets `padding: 0` or `textAlign: "center"`, so set the
sides there too, or write the value under `&:dir(rtl)`.

In the atomic output an authored `:dir(rtl) &` that gives another value to a property which the
`$rtl` override of the same key sets is a build error, also below a key for another element, such as
`& .acme-icon`, and between the parts of one recipe or composition. Its message says what to write
instead: the value under `&:dir(rtl)`, inside the same key unless the key is the element itself, in
a style that sets `$rtl: true` itself. A recipe variant does not take `$rtl` from its base. The
build does not see what `cx` joins: there the later of the two wins, as in 1.x, but an element with
its own `dir="rtl"` on a left-to-right page can then lose that side or keep both, so write
`&:dir(rtl)` there too.

The `$rtl` marker is stripped from emitted CSS.

The override follows the element's own direction where the build keeps `:dir()`, so an `ltr`
island inside an `rtl` page keeps the authored sides. A build whose CSS targets include browsers
without `:dir()`, such as a default Vite 8 production build, rewrites `:dir(rtl)` to a list of
right-to-left languages (`:is(:lang(ar), …)`), and the override then follows the page's language.
To keep `:dir()` in Vite, set a `build.cssTarget` without Chrome or Edge below 120 and Safari or iOS
below 16.4, or exclude `Features.DirSelector` in `css.lightningcss`; in Next.js, set such a
browserslist. A kit needs this in its own build and in the application's build. The CSS `direction`
property alone does not trigger the override.

Supported mirrored declarations:

- `paddingLeft` and `paddingRight`
- `marginLeft` and `marginRight`
- `left` and `right`
- `textAlign: "left"` and `textAlign: "right"`

Use `$noflip: true` to stop an inherited transform for a nested subtree.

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

Such a key resets nothing: in right-to-left the element keeps the other side that the level around
the key mirrors. With `paddingLeft: "8px"` outside and `$noflip: true, paddingLeft: "2px"` in
`&:hover`, right-to-left has `padding-left: 2px` and `padding-right: 8px` on hover: set both sides
in the key. Write an at-rule key that sets the same sides before such a key: written after it, the
at-rule key can win in right-to-left.

Shorthands, border families, transforms, shadows, arbitrary strings, and CSS variables stay under
explicit author control.
