---
"dx-styles": major
---

**Breaking:** an unknown key in the config of `recipe()` or `slotRecipe()` is an error that lists the known keys, also when its value is `undefined`. 1.x ignored it, so a misspelled `defaultVariant` did nothing and said nothing, and TypeScript reports such a key only in an object literal that it checks against the type of the config. The build, the calls without the plugin and `dx-styles/test-support` give the same error. Remove or correct the key; of an object that holds other data too, such as a module with a default export, pass only the keys of the config.
