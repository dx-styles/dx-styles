---
"dx-styles": patch
---

`assignVars()` and `createTheme()` accept a token contract with groups that another version of dx-styles typed, such as the contract of a library built with a newer one, and check its values. Before, TypeScript rejected the call.
