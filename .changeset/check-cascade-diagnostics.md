---
"dx-styles": minor
---

Add `checkCascade()` in the new subpath `dx-styles/diagnostics`: a development check of the page's cascade layers. A library calls it in the browser with its layer and the application layers that it belongs after and before. It reports a library layer in the wrong place with the `@layer` statement to add, a library layer without rules, and unlayered resets that beat the library. It only reads stylesheets, works with and without the WyW plugin, and returns `supported: false` without a DOM and in test DOMs without layer support. Importing `dx-styles` does not load it; the types `CheckCascadeOptions`, `CascadeReport` and `CascadeProblem` are exported from the package root as well.
