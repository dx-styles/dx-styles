---
"dx-styles": major
---

**Breaking:** `css()`, `recipe()`, `slotRecipe()` and `keyframes()` refuse a selector, an at-rule or a value that can take the CSS after it along. 1.x built it with no message, and the declarations or the styles after it were lost. The error names the call, the property and the text.

| Refused | Write |
| --- | --- |
| An open bracket, string or comment, or one that closes too much: `"calc(1px + 2px"`, `"&:is(.a"`, `"@media (min-width: 1px"`, `"red }"` | The missing character, or without the extra one |
| `//` outside strings and `url()`, which stylis reads as a comment: `"red // brand"`, `"https://acme.example"` | `/* brand */`, or the address in quotes or in `url()` |
| `;` between `{` and `}` in a custom property: `"{ a: b; c: d }"` | A string, or a property for each declaration |
| `/ *`, from which stylis drops the space | `/` or `*` |
| A value that holds `[object Object]`, as a key already did: `` `url(${image})` `` | The field that holds the text: `` `url(${image.src})` `` |
| A selector for the class or the tag `undefined`: `` `.${styles.typo} &` `` | A class that exists |

The error for `[object Object]` in a key has a new text. A text that a build writes right still builds, with the same CSS: comments, `!important`, a closing `;`, braces and escapes included.
