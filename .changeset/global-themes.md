---
"dx-styles": minor
---

Add `createGlobalTheme()`, which writes the values of a contract on a selector: defaults on `:root`, and themes that an attribute or a media condition switches.

- `createGlobalTheme(selector, contract, values, { sublayer, extra })` emits CSS and returns its contract, so a library exports the two together: `export const tokens = createGlobalTheme(":root", contract, values);`. The build puts the contract in place of the call. Any leaf may be left out, and `extra` is that of `createTheme()`. New type: `GlobalThemeOptions`. Both are in `dx-styles/test-support` too.
- With `cascade` the rule goes into the sublayer `tokens`, below every theme class. `sublayer` names any other sublayer declared before `components`, such as `themes`. With `layer` or neither option, write defaults on `:where(:root)`, so that a theme class on `<html>` wins.
- A contract that is not a name or a chain of members is a build error. So are a selector that is not one complete list or that holds a comment, a value that is not complete, such as `"calc(1px"`, and any other option. Without the plugin the errors are the same, but for those that only a build finds: the form of the contract, a sublayer that the library does not declare, and the class of a `css()` or `createTheme()` call in the selector.
- A bundler keeps the CSS of a global theme only with its module. List the module in the package's `sideEffects`, the source and the built file, and import it bare or give it an entry of its own. An import that only styles read does not bring the CSS, in an application either: see "Publish global themes" in the guide on tokens and themes.
- The explain metadata lists a global theme with its selector as `className`, `node: "global"` and the key of its rule, `ruleKey`.
