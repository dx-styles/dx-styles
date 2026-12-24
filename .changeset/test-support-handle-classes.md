---
"dx-styles": major
---

**Breaking:** `css()`, `recipe()` and `slotRecipe()` of `dx-styles/test-support` keep the classes of the style handles that they compose, as the package root and the build do. `css(createStyleHandle("acme-chip"), { color: "red" })` gives `acme-chip dxs_v5o77g`, where 1.x gave `dxs_v5o77g`, and a handle alone gives `acme-chip`. The same holds for the handles of `createRecipeStyleHandles()` and `createSlotRecipeStyleHandles()`, and `resolveStyle()` of the result now returns their styles too. No component changes. Update the tests and snapshots that hold these classes or styles. A class for which any code of the process made a handle counts as one, also when `css()` gets it in a string, so the class that `css()` gives there can depend on what ran before. In such a test compare `resolveStyle()` of the result, which gives the same styles either way.
