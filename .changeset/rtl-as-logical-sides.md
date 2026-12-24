---
"dx-styles": major
---

`$rtl: true` writes physical sides as logical properties, in the same rule and at the same place: `left` as `inset-inline-start`, `marginRight` as `margin-inline-end`, `paddingLeft` as `padding-inline-start`, `textAlign: "left"` as `text-align: start`. 1.x kept the sides and wrote a second rule for right-to-left, `:dir(rtl) .x`.

In left-to-right the elements keep their values, except where a point below says otherwise. In right-to-left they now have what left-to-right has with the sides swapped: a shorthand, a state, an `@media` key or a later class wins in both directions, where the second rule of 1.x often won over it. Snapshot tests of `$rtl` styles change.

`$rtl` now follows the CSS `direction` of the element itself: a `dir` on it, a left-to-right island of a right-to-left page, the host of a shadow tree, and a class that sets `direction` without `dir`. A default Vite 8 or Next.js 16 build no longer needs a right-to-left `lang` on the page.

What to check:

- **A class with `$rtl` and one without it on one element.** `cx(css({ paddingLeft: 4 }), css({ $rtl: true, paddingLeft: 8 }))` gives right-to-left both `padding-left: 4px` and `padding-right: 8px`; 1.x reset the left one. In the other order right-to-left has `padding-left: 4px` too, where in 1.x the rule of `$rtl` won. The same holds for the base and a variant of a recipe. Set `$rtl: true` in both.
- **Vertical writing.** A style, or a recipe whose parts can meet, that sets a vertical `writingMode` and a side under `$rtl` is a build error: put the sides under `$noflip: true`, or write the logical property. When the writing mode comes from another class, an ancestor or a variable there is no error, and the side is the top or the bottom, in left-to-right too: add `$noflip: true`, and `"&:dir(rtl)": { ... }` with the sides for right-to-left.
- **Old browsers.** For targets below Chrome and Edge 87, Safari 14.1 or Firefox 63, Lightning CSS writes the sides as `left` and `right` under a list of languages. They follow the language of the page, and the rule is more specific, so a later class without `$rtl` loses to it, in left-to-right too. Next.js 15 with Turbopack has such targets by default. Raise them with `browserslist`, or with `build.cssTarget` in Vite.
- **Packages built with 1.x.** Their right-to-left rule is more specific, so in right-to-left it wins over a `$rtl` style of an application on 2.x, also when `cx` joins atoms. Build the package with 2.x, or put its CSS into a lower cascade layer.
- **`text-align`** is `start` or `end`: a child with a `dir` of its own aligns to its own start, and `getComputedStyle()` returns `start`.
- **Tests in jsdom before 31 and in happy-dom:** `getComputedStyle(element).paddingLeft` is empty when the CSS sets `padding-inline-start`. Read `paddingInlineStart`, or use a browser.
- **Lists and `!important`.** `paddingLeft: ["4px", "var(--gap)"]`, `textAlign: "left !important"` and, with WyW's `preprocessor: "none"`, the sides of `&::before` were not mirrored in 1.x and are now. Add `$noflip: true` to keep them.
- **Keys for right-to-left.** `&:dir(rtl)` and `&:dir(rtl)::before` in a style with `$rtl` keep the sides that you write, where 1.x mirrored them: write what right-to-left should have, with a reset of the other side. In right-to-left they win over a side in an `@media` key after them, being more specific: repeat them in it. A key such as `[dir="rtl"] &` or `.dark &` is written like any other also when `dir` is on `<html>`, where 1.x did not mirror it: write `&:dir(rtl)`, or add `$noflip: true`.
- **`$noflip: true` in an `@media` or `&:hover` key** now holds in right-to-left too, where the rule of 1.x around the key won over it. The side around the key stays: with `paddingLeft: 8` around it and `paddingLeft: 2` in it, right-to-left has `padding-left: 2px` and `padding-right: 8px`. Set both sides in the key.
- **`:global()`.** The sides of a `":global()"` block and of a `:global(.acme-chip)` key are mirrored in right-to-left only; in 1.x the mirrored rule applied in left-to-right too. In a block, `:dir(rtl) &` is read as `&:dir(rtl)`. Below `& :global(.acme-dark)`, a `&:dir(rtl)` key no longer applies in left-to-right.
- **At-rules that hold no rules of the element**, such as `@keyframes` and `@position-try`, keep their sides. For other keyframes in right-to-left, name them in `animation` under `&:dir(rtl)`.

In the atomic output:

- A side of `$rtl` is one atom instead of three. In left-to-right `cx` replaces it as before.
- More styles build: a side and the other one in an `@media` key, or in `&:hover` and `&:active`.
- A recipe that sets a pair of sides with `$rtl` in one place and without it in another is a build error. Set `$rtl: true` in both places.
- `cx` with an atom of one side without `$rtl` and one of the other side with it has no fixed winner in right-to-left. Set `$rtl: true` in both styles.
