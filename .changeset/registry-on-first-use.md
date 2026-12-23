---
"dx-styles": patch
---

A page loads the runtime of `css()` only when it uses `css()`, `recipe()` or `slotRecipe()` without the build plugin. dx-styles made the registry of styles that `css()` reads while the module loaded, and Vite 8 and esbuild kept that code in a page that imports only `cx()` or `varName()`. Style handles, `createRecipeStyleHandles()` and `createSlotRecipeStyleHandles()` loaded it with every bundler, in a page built with the plugin too. The registry is now made on the first use, and the classes of style handles are kept apart from it. What each call does is unchanged.

Minified and gzipped with Vite 8, in bytes. "Before" is the unreleased 2.0 without this change:

| The page imports                                   | 1.7.1 | Before | After |
| -------------------------------------------------- | ----- | ------ | ----- |
| `cx`                                               | 1149  | 1151   | 404   |
| `varName`                                          | 917   | 1168   | 451   |
| `setVar`                                           | 932   | 1272   | 543   |
| `assignVars`                                       | 1073  | 1753   | 1095  |
| `createStyleHandle`                                | 1590  | 1586   | 387   |
| `dx-styles/runtime`, which compiled recipes import | 1691  | 1693   | 998   |

`assignVars()` reads more forms of a reference in 2.0, so its page stays about as large as with 1.7.1. Without the build plugin, a page with `css()` is 10 bytes larger, and one with `slotRecipe()` 14.
