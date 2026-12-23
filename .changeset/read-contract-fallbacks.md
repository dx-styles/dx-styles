---
"dx-styles": patch
---

`assignVars()`, `createTheme()`, `setVar()` and `varName()` read a token contract whose leaves carry a fallback, such as `var(--acme-radius, 4px)` or `var(--acme-button-bg, var(--acme-color-primary))`: the contract of a library built with a newer dx-styles. They set the property that the leaf names. Before, `assignVars()` skipped such a leaf without an error or set a property with a broken name, `createTheme()` failed or wrote the broken name, and `setVar()` and `varName()` failed. Plain `var(--name)` leaves give the same output as before.
