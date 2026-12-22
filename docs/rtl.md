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
styled element (`.acme-dark .arrow:dir(rtl)`). An authored `&:dir(rtl)` key, or `&:dir(rtl)::before`
beside a `&::before` key, merges with the generated override and is not mirrored: the merged rule
holds the generated declarations the author did not set, then the author's. An authored
`:dir(rtl) &` key keeps its selector, is not mirrored, and comes after the generated rule. In the
atomic output an authored `:dir(rtl) &` that sets a mirrored property is a build error, whose
message names the key that merges (`"&:dir(rtl)"`). The marker is stripped from emitted CSS.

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
