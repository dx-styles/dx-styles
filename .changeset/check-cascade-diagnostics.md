---
"dx-styles": minor
---

Add `checkCascade()` in `dx-styles/diagnostics`, a check of the page's cascade layers in development. A library calls it in the browser with its layer and the application's layers that it belongs after and before. It reports a library layer in the wrong place, with the `@layer` statement to add, a library layer without rules, and unlayered resets that beat the library. It only reads stylesheets, and importing `dx-styles` does not load it. See [Diagnostics](https://github.com/dx-styles/dx-styles/blob/main/docs/diagnostics.md).
