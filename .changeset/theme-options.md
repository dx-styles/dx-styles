---
"dx-styles": major
---

Add options to `createTheme()`: a class name of its own, a sublayer, a partial theme and more declarations.

- `createTheme(contract, values, { name, sublayer, partial, extra })`. `name` is the class as written, never hashed or minified. `partial: true` lets the theme leave out any leaf. `sublayer` puts it into a sublayer that `cascade` declares between `themes` and `components`, such as `contrast`. `extra` holds CSS properties, custom properties, and `@media`, `@supports` and `@container` blocks of them: `extra: { colorScheme: "dark" }`. A key or a string of `extra` that can take other CSS with it, such as a condition with an open bracket, the value `a // b`, or the escape `\e900` without a space after it, is an error, and so is any other option. A theme without options builds the CSS and the class it built before.
- A wrong call gives one error in the build, without the plugin and in `dx-styles/test-support`. It names the call and the path of the leaf: `Missing value for "bg".` is now `dx-styles createTheme(): Missing value for "color.bg". Give it a value, or pass { partial: true }.` `NaN` and `Infinity`, which fail a build, now throw without the plugin too. The explain report lists the custom properties of `extra` with those of the values, and leaves out one whose value is an empty string, which declares nothing.
- `createTheme()` is typed from the contract itself first, so it takes a nested contract that another version of dx-styles typed. New types: `ThemeOptions`, `ThemeExtra`, `ThemeProperties`, `ThemeAtRules`, `ThemeValuesOf<C>` and `PartialThemeValuesOf<C>`, in `dx-styles/test-support` too.
- **Breaking:** `ContractValues<T>` and the values of `createTheme()` take a string or `0`, since any other number has no unit there and fails the build. Code that compiled with 1.x may fail to compile:
  - A `0` in a constant has the type `number`: write `"0"`, or end the object with `as const`.
  - An object annotated `ContractValues<T>` that holds numbers for run time: annotate it `PartialContractValues<T>`.
