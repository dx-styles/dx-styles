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

`setVar(...)` does the same for one property:

```tsx
<section style={setVar(tokens.color.accent, selectedColor)}>...</section>
```

The returned object maps CSS custom property names to values:

```ts
{
  "--app-color-accent": "#7c8cff";
}
```

Both return a new object that TypeScript takes as a style of React and Vue. Its keys are custom
properties: to add another property, copy the result into a new object,
`{ ...assignVars(tokens, values), color: "red" }`.

A number stays a number here, unlike in a [build-time style](./tokens-and-themes.md#numbers), and
the framework writes it without a unit. Give a length its unit: `"8px"`.

To switch a [space toggle](./tokens-and-themes.md#empty-values) at run time, set `emptyValue` or
`"initial"`.

Use `assignVars(...)` for values that are intentionally dynamic. Use `css(...)`, `recipe(...)`, and
`slotRecipe(...)` for static classes that should be extracted by the build.

## A variable of one component

`createVar()` makes a single variable for a value that only one component uses. A style reads it, and
`setVar()` sets it:

```tsx
import { createVar, css, setVar } from "dx-styles";

const progress = createVar();
const bar = css({ width: progress });

export function ProgressBar({ percent }: { percent: number }) {
  return <div className={bar} style={setVar(progress, `${percent}%`)} />;
}
```

The name of the variable is hashed. If others may set it, declare it in a
[token contract](./tokens-and-themes.md) instead.
