---
"dx-styles": major
---

Type contracts so that `assignVars()`, `setVar()` and `varName()` take one that another version of dx-styles built.

- `assignVars()` is typed from the contract itself first, so an application checks the values of a nested contract that a kit built with another version of dx-styles, 1.7.1 included; before, such a call failed. The form of 1.7.1, typed from the shape, stays for helpers that are generic over `TokenContract<T>`. A contract without groups from another version still accepts an unknown key, and `createTheme()` accepts a missing leaf of it.
- `ContractValues<T>` makes the leaves with a `$default` optional. New types: `ContractLeaf`, `TokenContractOptions`, `ContractObject`, `PartialValuesOf<C>`, `CssValue`, `CssEmptyValue` and `VarAssignments`. `dx-styles/test-support` exports them too, and `ContractShape`, `TokenContract`, `ContractValues` and `PartialContractValues`, which it lacked.
- Code that compiled with 1.x may now fail to compile. None of these changes what the code does at run time:
  - `assignVars()` and `setVar()` return `VarAssignments`, a record with keys that start with `--`. Reading or writing another key (`assignVars(tokens, values).color`, TS2339) and reading with a plain `string` (TS7053) are errors. Copy the result into a new object, `{ ...assignVars(tokens, values), color: "red" }`, or type the variable as `Record<string, string | number>`.
  - A contract is read only (TS2540). Build a new object instead of writing into it.
  - `createTheme()` does not accept a nested contract that another version of dx-styles typed (TS2345). 1.7.2 accepts it, so such a call stops compiling after an upgrade from 1.7.2 while the library stays on another version. The call builds and runs.
