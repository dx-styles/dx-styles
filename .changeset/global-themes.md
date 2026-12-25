---
"dx-styles": minor
---

Add `createGlobalTheme()`, which writes the values of a contract on a selector: defaults on `:root`, and themes that an attribute or a media condition switches. See [Global themes](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#global-themes).

- `createGlobalTheme(selector, contract, values, { sublayer, extra })` emits CSS and returns its contract, so a library exports the two together: `export const tokens = createGlobalTheme(":root", contract, values);`. Any leaf may be left out, and `extra` is that of `createTheme()`. New type: `GlobalThemeOptions`. Both are in `dx-styles/test-support` too.
- With `cascade` the rule goes into the sublayer `tokens`, below every theme class. `sublayer` names any other sublayer declared before `components`, such as `themes`. With `layer` or neither option, write defaults on `:where(:root)`, so that a theme class on `<html>` wins.
- The contract is a name or a chain of members. Any other expression, a selector or a value that is not complete, and any other option are errors.
- A bundler keeps the CSS of a global theme only with its module. An import that only styles read does not bring it, so import the module bare, and in a library list it in `sideEffects`: see [The CSS of a theme](https://github.com/dx-styles/dx-styles/blob/main/docs/publishing-a-library.md#the-css-of-a-theme).
