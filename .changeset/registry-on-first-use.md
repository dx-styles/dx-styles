---
"dx-styles": patch
---

A page no longer loads code of `css()` that it does not call. In 1.x a style handle brought the registry of styles that `css()` reads, and with Vite 8 so did `cx()`, `varName()` or a compiled recipe alone. What each call does is unchanged.

The size of a page that imports one of these, minified and gzipped with Vite 8, in bytes:

| The page imports                                   | 1.7.2 | 2.0  |
| -------------------------------------------------- | ----- | ---- |
| `cx`                                               | 1149  | 404  |
| `varName`                                          | 987   | 451  |
| `setVar`                                           | 999   | 543  |
| `assignVars`                                       | 1128  | 869  |
| `createStyleHandle`                                | 1590  | 301  |
| `dx-styles/runtime`, which compiled recipes import | 1691  | 1014 |

Without the build plugin the calls check their arguments as the build does, and recipes carry the code for parts, so such a page is larger: 2.1 → 3.7 kB with `css()`, 2.8 → 7.6 kB with `recipe()`, 3.1 → 8.3 kB with `slotRecipe()`.
