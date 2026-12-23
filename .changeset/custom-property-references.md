---
"dx-styles": major
---

Read every `var()` reference the same way, build fallbacks from code, and reject numbers without a unit on custom properties.

- `parseVarRef(ref)` reads the name and the fallback of a string that is exactly one `var()` reference, and gives `null` for any other string. `fallbackVar(a, b, "4px")` builds `var(--a, var(--b, 4px))`; a reference that has a default keeps it. `emptyValue` is the empty value of a custom property in a form that stylis, Lightning CSS, esbuild and cssnano keep, `var(--dx-styles-empty,)`: a declaration of a custom property, a `$default` and the last argument of `fallbackVar()` take it, and a declaration of another property is an error. All three are in `dx-styles/test-support` too.
- **Breaking:** `assignVars()`, `createTheme()`, `setVar()` and `varName()` read a leaf with a fallback, such as `var(--acme-gap, 4px)`, and throw for a leaf in which they find no name, such as `var(--a b)`. `createTheme()` also throws for every other leaf that is not one complete reference, such as `var(--a, b; c)`. The other three do not look at the text after the comma, so that a page does not load a parser: `var(--a, 1px) var(--b, 2px)` gives them `--a`. In 1.x all four took a text such as `--a b` for the name, `assignVars()` left out a leaf that it could not read, and `setVar()` and `varName()` threw for every fallback. Correct the reference that the message names.
- **Breaking:** a number other than `0` on a custom property is an error in a theme, a style object and the frames of `keyframes()`, also when it comes from `setVar()` or `assignVars()`. 1.x added `px` to it, whatever the property was for. Write `"8px"` for a length, or `"8"` where the property is read as a number: a font weight, a line height, a `z-index` or a factor in `calc()`. `assignVars()` and `setVar()` still take numbers for inline styles at run time.
- **Breaking:** a style, a theme, `setVar()` or `createVar()` that declares `--dx-styles-empty` is an error.
