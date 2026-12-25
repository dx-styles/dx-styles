---
"dx-styles": major
---

**Breaking**, in types only: code that names a contract, or what `assignVars()`, `setVar()` and `varName()` return, may stop compiling. [The migration guide](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md#typescript) has what to write for each error.

- `assignVars()` and `setVar()` return `VarAssignments`, a record with keys that start with `--`. Another key (`assignVars(tokens, values).color`, TS2339) and a key of the type `string` (TS7053) are errors.
- `varName()` returns `` `--${string}` ``, not `string`. A variable, a list, a set or an `expect()` that takes its type from the result does not take any other string (TS2322, TS2345, TS2367, TS2769). Give it the type `string`.
- A contract is read only (TS2540).
- A value of `ContractShape` may be a leaf object, so a function that walks a shape and takes every object for a group is an error (TS2322, TS2345). Check for a leaf first.

`ContractValues<T>` makes the leaves with a `$default` optional. New types: `ContractLeaf`, `TokenContractOptions`, `ContractObject`, `PartialValuesOf<C>`, `CssValue`, `CssEmptyValue` and `VarAssignments`. `dx-styles/test-support` exports them too, and `ContractShape`, `TokenContract`, `ContractValues` and `PartialContractValues`, which it lacked.
