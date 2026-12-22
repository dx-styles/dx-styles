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

Only three authored keys are exempt from mirroring: `&:dir(rtl)`, `&:dir(rtl)` before a
pseudo-element (`&:dir(rtl)::before`), and `:dir(rtl) &`. Write the value that right-to-left should
have in them. An authored `&:dir(rtl)` key in a style with `$rtl`, also inside a `&::before` key,
goes with the generated override of its level: the author's declarations win, and the generated
ones the author did not set stay. `&:dir(rtl)::before` beside a `&::before` key is an ordinary rule
with the specificity of the override: of the two, the later one wins, as in 1.x. Under `$noflip`, or
in a style without `$rtl`, write `&:dir(rtl)::before` beside the `&::before` key: `&:dir(rtl)`
inside it gives a selector that browsers drop. An authored `:dir(rtl) &` key keeps its selector and
comes after the generated rule. Inside a `":global()"` block of a style with `$rtl` it is read as
`&:dir(rtl)`, since WyW drops what stands before `&` there. `$rtl` still mirrors a key that holds
`:dir(rtl)` in another place, such as `&:hover:dir(rtl)` or `.acme-chip:dir(rtl)`: write
`&:dir(rtl)` inside the `&:hover` key, or set `$noflip: true`. A key with a right-to-left condition
on an ancestor, such as `[dir="rtl"] &`, is mirrored like any other key, also when `dir` is on
`<html>`, where 1.x did not mirror it: write `&:dir(rtl)` or add `$noflip: true`. A key such as
`.dark &` is now mirrored also when the class and `dir` are both on `<html>`, and the side it does
not set is reset there. In the atomic output an authored `:dir(rtl) &` that gives another value to
a property which the `$rtl` override of the same key sets is a build error, also below a key for
another element, such as `& .acme-icon`. Its message says what to write instead: the value under
`&:dir(rtl)`, inside the same key unless the key is the element itself, in a style that sets
`$rtl: true` itself. A recipe variant does not take `$rtl` from its base. The marker is stripped
from emitted CSS.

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

Shorthands, border families, transforms, shadows, arbitrary strings, and CSS variables stay under
explicit author control.
