---
"dx-styles": patch
---

`assignVars()` and `createTheme()` accept a token contract with groups that another version of dx-styles typed, such as the contract of a library built with a newer one, and check its values. Before, TypeScript rejected the call. Both functions have two signatures now, and TypeScript asks for a type in three rare places where it did not before: for the parameters of a function declared as `typeof assignVars`; for an exported constant such as `export const setAcme = assignVars<AcmeShape>` in a project that emits declarations; and for `assignVars` passed to a generic wrapper and then called with a contract that has groups, where `wrap(assignVars<AcmeShape>)` works. The same holds for `createTheme`.
