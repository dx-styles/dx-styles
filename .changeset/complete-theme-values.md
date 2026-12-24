---
"dx-styles": major
---

**Breaking:** `createTheme()` refuses a value that can take the CSS after it along, as `createGlobalTheme()` and `extra` do: one with an open bracket or string, such as `"calc(1px"`, or with `//`, a comment, `{`, `}`, `@` or an unfinished escape outside strings and `url()`, such as `"https://acme.example"`. 1.x built such a theme with no message, and the values after it, or every later style, were lost. The error names the leaf. Put an address in quotes or in `url()`, and take a comment out.
