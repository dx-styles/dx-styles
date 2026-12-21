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
`.arrow:dir(rtl)::before` for `&::before`. The override follows the element's own direction, so an
`ltr` island inside an `rtl` page keeps the authored sides. Each item of a selector list gets the
condition, and inside a `":global()"` block it goes into each key's own selector
(`.acme-chip:dir(rtl)`). An authored `&:dir(rtl)` key merges with the generated override; an
authored `:dir(rtl) &` key keeps its selector, is not mirrored, and comes after the generated rule.
The marker is stripped from emitted CSS.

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
