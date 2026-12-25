---
"dx-styles": patch
---

`dx-styles/test-support` exports every type of the root entry. It lacked 18 of them, `RecipeVariantProps`, `StyleHandle` and `StyleObject` among them, so with a TypeScript `paths` alias from `dx-styles` to it, as the guide gives for Angular, an import of such a type was an error.
