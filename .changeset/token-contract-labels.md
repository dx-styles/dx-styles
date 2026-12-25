---
"dx-styles": major
---

Let a token contract describe its custom properties for the [styling manifest](https://github.com/dx-styles/dx-styles/blob/main/docs/manifest.md), and reject options that `createTokenContract()` does not know.

- The options `category`, `stability`, `deprecated` and `declaredOn` describe the properties of a contract. The keys `$category`, `$stability`, `$deprecated`, `$declaredOn` and `$description` of a leaf object describe one of them. `internal` marks a contract as private to its library. See [Describe the properties](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#describe-the-properties).
- None of them changes the CSS, a name or the contract that the build writes. dx-styles checks the form of these values, and not what they say.
- **Breaking:** an unknown key in the options of `createTokenContract()` is an error that lists the known keys. 1.x ignored it. Remove or correct the key.
- New types: `Stability`, and `AnyPart` for the handle of any part.
