---
"dx-styles": patch
---

`dx-styles/runtime` has a `default` condition next to `import`, so Node's `require` and Jest in CommonJS mode resolve it from the published modules of a kit built with recipes.
