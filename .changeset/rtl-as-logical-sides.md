---
"dx-styles": major
---

**Breaking:** `$rtl: true` writes physical sides as logical properties, in the same rule: `left` as `inset-inline-start`, `marginRight` as `margin-inline-end`, `paddingLeft` as `padding-inline-start`, `textAlign: "left"` as `text-align: start`. 1.x kept the sides and wrote a second rule for right-to-left, `:dir(rtl) .x`.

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
