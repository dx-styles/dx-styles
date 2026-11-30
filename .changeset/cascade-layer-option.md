---
"dx-styles": minor
---

Add a cascade layer option. With `processors.dxStyles.layer: "dx"`, the rules of `css()`, `recipe()`, `slotRecipe()` and `createTheme()` are emitted inside `@layer dx`, so unlayered application styles override them whatever their specificity and the order of the stylesheets, state selectors such as `&[data-disabled]` included. `keyframes()` and `@keyframes` at the top level of a style stay outside the layer. The option is for the semantic output model: with `output: "atomic"` it fails the build, and so does a value that is not a CSS layer name.
