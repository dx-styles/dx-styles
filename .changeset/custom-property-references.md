---
"dx-styles": major
---

Read every `var()` reference the same way, build fallbacks from code, and reject numbers without a unit on custom properties.

- `parseVarRef(ref)` gives the name and the fallback of a string that is exactly one `var()` reference, and `null` for any other string. `fallbackVar(a, b, "4px")` builds `var(--a, var(--b, 4px))`. See [References](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#references).
- `emptyValue` is the empty value of a custom property, in a form that stylis, Lightning CSS, esbuild and cssnano keep. See [Empty values](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#empty-values).
- **Breaking:** `assignVars()`, `createTheme()`, `setVar()` and `varName()` throw for a leaf in which they find no name, such as `var(--a b)`. 1.x took `--a b` for the name, and `assignVars()` left out a leaf that it could not read, such as `"10"`. `createTheme()` also throws for every other leaf that is not one complete reference, such as `var(--a, b; c)`. Correct the reference that the message names. All four read a leaf with a fallback, as in 1.7.2; 1.7.1 did not.
- **Breaking:** `setVar()` and `varName()` take only a string. Write `String(ref)` for an object with `toString()`.
- **Breaking:** a number other than `0` on a custom property is an error in a theme, a style object and the frames of `keyframes()`, also when it comes from `setVar()` or `assignVars()`. 1.x added `px` to it, whatever the property was for. Write `"8px"` for a length, or `"8"` where the property is read as a number, such as a font weight or a factor in `calc()`. `assignVars()` and `setVar()` still take numbers for inline styles at run time.
- **Breaking:** the name `--dx-styles-empty` is reserved. A contract, a style, a theme, `setVar()` or `createVar()` that declares it is an error.
