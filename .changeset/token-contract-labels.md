---
"dx-styles": major
---

Let a token contract describe its custom properties, and reject options that `createTokenContract()` does not know.

- **Breaking:** an unknown key in the options of `createTokenContract()` is an error that lists the known keys. 1.x ignored it, so a misspelled option did nothing and said nothing. Remove or correct the key.
- The options `category`, `stability`, `deprecated` and `declaredOn` describe the properties of a contract. The keys `$category`, `$stability`, `$deprecated`, `$declaredOn` and `$description` of a leaf object describe one of them, and replace what the contract says.
- `declaredOn` lists where the library's own styles may declare the properties: part handles, and `"themes"` for theme calls.
- `internal` marks a contract as private to its library. A contract with hashed names is internal by default.
- None of them changes the CSS, a name or the contract that the build writes. A wrong value is an error that names the option or the leaf.
- New types: `Stability`, and `AnyPart` for the handle of any part.
