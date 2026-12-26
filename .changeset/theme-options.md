---
"dx-styles": major
---

Add options to `createTheme()`: a class name of its own, a partial theme, a sublayer and more declarations. See [Theme options](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#theme-options).

- `name` is the class as written, never hashed or minified. `partial: true` lets the theme leave out any leaf. `sublayer` puts it into a sublayer that `cascade` declares between `themes` and `components`, such as `contrast`. `extra` holds CSS properties, custom properties, and `@media`, `@supports` and `@container` blocks of them: `extra: { colorScheme: "dark" }`. Any other option is an error.
- A theme without options builds the CSS it built before, apart from the new hashed names.
- A wrong call gives one error in the build, without the plugin and in `dx-styles/test-support`, with the path of the leaf: `Missing value for "color.bg"`. `NaN` and `Infinity`, which fail a build, now throw without the plugin too.
- **Breaking:** `ContractValues<T>` and the values of `createTheme()` take a string or `0`, since any other number fails the build. A `0` in a constant has the type `number`: write `"0"`, or end the object with `as const`. Values that hold numbers for run time have the type `PartialContractValues<T>`.
- TypeScript reports a missing leaf also in values with a type of their own, such as the `ContractValues<T>` of a smaller shape. Only the build did before.
- New types: `ThemeOptions`, `ThemeExtra`, `ThemeProperties`, `ThemeAtRules`, `ThemeValuesOf<C>` and `PartialThemeValuesOf<C>`, in `dx-styles/test-support` too.
