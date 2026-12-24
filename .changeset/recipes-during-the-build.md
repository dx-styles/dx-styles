---
"dx-styles": patch
---

The build error for a call that reads a recipe of the same package while the build runs, such as `css(createRecipeStyleHandles(button).base)`, or `variantAttributes(button, …)` at the top level of a module, says what is wrong and what to write. It said that the call "requires a dx-styles recipe", which `button` is.
