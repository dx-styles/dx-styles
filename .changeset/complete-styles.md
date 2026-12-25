---
"dx-styles": major
---

**Breaking:** `css()`, `recipe()`, `slotRecipe()` and `keyframes()` refuse a selector, an at-rule or a value that is not complete. 1.x built them with no message, and most of them took the declarations or the styles after them along. The error names the call, the property and the text, and in a build the constant of the style, as in `css() "card"`. These are errors now:

- An open bracket, string or comment, or a bracket too many: `"calc(1px + 2px"`, `"&:is(.a"`, `"red }"`.
- `//` outside strings and `url()`, which stylis reads as a comment: `"red // brand"`, `"https://acme.example"`.
- An address in `url()` without quotes that holds a quote or a `(`, and `"url(var(--image))"`, which never worked in browsers.
- A `;` between `{` and `}` in a custom property. Write a string, or a property for each declaration.
- `/ *`, from which stylis drops the space.
- A value that holds `[object Object]`, as a key already did, and a selector for the tag `undefined`.

See [what to write](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md#build). Comments, `!important`, a closing `;`, braces and escapes build as before, with the same CSS.

With `preprocessor: "none"`, a `//` and a `;` between braces worked. They are errors there too, since the calls do not know the preprocessor.
