---
"dx-styles": major
---

**Breaking:** `css()`, `recipe()`, `slotRecipe()` and `keyframes()` refuse a selector, an at-rule or a value that can take the CSS after it along. 1.x built it with no message, and the declarations or the styles after it were lost. The error names the call, the property and the text.

| Refused | Write |
| --- | --- |
| An open bracket, string or comment, or one that closes too much: `"calc(1px + 2px"`, `"&:is(.a"`, `"@media (min-width: 1px"`, `"red }"` | The missing character, or without the extra one. A string ends in the line where it opens |
| An address in `url()` without quotes that holds a quote or a bracket: `"url(data:image/svg+xml,<svg fill='red'/>)"`. Browsers drop it, and the CSS after it may go too. `createTheme()` and `createGlobalTheme()` refuse it as well | The address in quotes: `` `url("data:image/svg+xml,<svg fill='red'/>")` ``. `"url(var(--image))"` never worked in browsers: put the whole `url("…")` into the custom property and write `"var(--image)"` |
| `//` outside strings and `url()`, which stylis reads as a comment: `"red // brand"`, `"https://acme.example"` | `/* brand */`, or the address in quotes or in `url()` |
| `;` between `{` and `}` in a custom property: `"{ a: b; c: d }"` | A string, or a property for each declaration |
| `/ *`, from which stylis drops the space | `/` or `*` |
| A value that holds `[object Object]`, as a key already did: `` `url(${image})` `` | The field that holds the text: `` `url(${image.src})` `` |
| A selector for the tag `undefined`: `` `& ${missing}` `` | A selector that exists. The class `undefined` is no error, since stylesheets use it |

The error for `[object Object]` in a key has a new text. Comments, `!important`, a closing `;`, braces and escapes build as before, with the same CSS.

With `preprocessor: "none"`, three of these texts worked and are errors too, since the calls do not know the preprocessor: `--x: https://acme.example`, `--x: { a: b; c: d }`, and `//` in a value such as `border-image: linear-gradient(red, blue) 30 // 10px`, where `/ /` with a space does the same.
