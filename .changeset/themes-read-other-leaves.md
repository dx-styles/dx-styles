---
"dx-styles": major
---

**Breaking:** a theme value that reads the property of its own leaf is an error in `createTheme()` and `createGlobalTheme()`, in the build and without the plugin: `{ accent: tokens.accent }`, or `` { accent: `color-mix(in srgb, ${tokens.accent}, black 50%)` } ``. 1.x built it with no message, and CSS gives such a property no value. The error names the leaf and the property.

Write the value itself in place of the reference. If the theme does not change the leaf, as with `{ ...tokens, accent: "red" }`, leave it out, with the new option `partial: true` of `createTheme()`. A value may still read other leaves.
