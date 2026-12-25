---
"dx-styles": major
---

**Breaking:** an unknown key in the config of `recipe()` or `slotRecipe()` is an error that lists the known keys. 1.x ignored it, so a misspelled `defaultVariant` did nothing and said nothing. Remove or correct the key. If the config is an object that holds other data too, such as a module with a default export, pass only the keys of the config.
