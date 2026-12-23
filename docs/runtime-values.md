# Runtime Values

Runtime styling in `dx-styles` is limited to class selection and CSS custom property assignment.

Use `assignVars(...)` when user input or application state needs to update token values without
creating new CSS rules.

```ts
import { assignVars } from "dx-styles";

import { tokens } from "./tokens";

const style = assignVars(tokens, {
  color: {
    accent: selectedColor,
  },
});
```

In React:

```tsx
<section style={style}>...</section>
```

The returned object maps CSS custom property names to values:

```ts
{
  "--app-color-accent": "#7c8cff";
}
```

Use `assignVars(...)` for values that are intentionally dynamic. Use `css(...)`, `recipe(...)`, and
`slotRecipe(...)` for static classes that should be extracted by the build.

## Contracts of a library built with another version

A library may be built with a newer dx-styles than your application uses. From 1.7.2 on,
`assignVars(...)`, `setVar(...)`, `varName(...)` and `createTheme(...)` read its contracts too:

- A leaf may carry a fallback, such as `var(--acme-button-radius, 4px)` or
  `var(--acme-button-bg, var(--acme-color-primary))`. The calls take the property name from the
  leaf, here `--acme-button-radius` and `--acme-button-bg`, and do not check the fallback, which
  the build of the library has checked.
- TypeScript checks the values against a contract that has groups. For a contract without groups
  that another version typed, it does not report an unknown key or a leaf that a theme leaves out.
