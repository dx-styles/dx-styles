---
"dx-styles": patch
---

The build error for a style that needs the classes of a recipe of the same package, such as `css(createRecipeStyleHandles(button).root)`, says what is wrong and what to write. It said that the call "requires a dx-styles recipe", which `button` is. `variantAttributes(button, …)` at the top level of a module gives the same error when the build runs it.
