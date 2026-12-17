---
"dx-styles": minor
---

`dx-styles/test-support` now exports `createVar`, `setVar` and `varName`, so it replaces every value export of the root entry in tests. `dx-styles/runtime` gains a `default` condition next to `import`, so Node's `require` and Jest in CommonJS mode resolve it from the published modules of a kit built with recipes. The docs describe how to replace `dx-styles` with `dx-styles/test-support` under Bun, Vitest, Jest and Angular.
