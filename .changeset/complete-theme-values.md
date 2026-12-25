---
"dx-styles": major
---

**Breaking:** `createTheme()` takes only complete values. These are errors outside strings and `url()`: a bracket or string without its pair (`"calc(1px"`), `//` (`"https://acme.example"`), `/ *`, a comment, `{`, `}`, `@`, a `;` outside brackets, also a last one (`"red;"`), a `!` other than that of a last `!important`, and an unfinished escape. So is an address in `url()` without quotes that holds a quote or a `(`.

1.x built them with no message. Some, such as `"calc(1px"`, lost the values or the styles after them. Others, such as `"red;"` and `"red /* brand */"`, worked. The error names the leaf. Put an address in quotes or in `url()`, and take out the `;` or the comment.
