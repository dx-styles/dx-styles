---
"dx-styles": minor
---

Add a cascade layer option. With `processors.dxStyles.layer: "dx"`, the rules of `css()`, `recipe()`, `slotRecipe()` and `createTheme()` are emitted inside `@layer dx`, so unlayered application styles override them whatever their specificity and the order of the stylesheets, state selectors such as `&[data-disabled]` included. `@keyframes` stay outside the layer. A value that is not a CSS layer name is a build error.
