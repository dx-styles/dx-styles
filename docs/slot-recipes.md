# Slot Recipes

Use `slotRecipe(...)` for components that style multiple coordinated elements.

```ts
import { slotRecipe } from "dx-styles";

export const field = slotRecipe({
  slots: ["root", "label", "control", "message"],
  base: {
    root: { display: "grid", gap: "6px" },
    label: { fontWeight: 600 },
    control: { border: "1px solid var(--field-border)" },
    message: { fontSize: "12px" },
  },
  variants: {
    state: {
      valid: {
        message: { color: "var(--field-success)" },
      },
      invalid: {
        control: { borderColor: "var(--field-danger)" },
        message: { color: "var(--field-danger)" },
      },
    },
  },
  defaultVariants: {
    state: "valid",
  },
});
```

Use the returned slot map in component markup:

```tsx
const slots = field({ state: error ? "invalid" : "valid" });

return (
  <label className={slots.root}>
    <span className={slots.label}>Email</span>
    <input className={slots.control} />
    <span className={slots.message}>{error}</span>
  </label>
);
```

Call the recipe once, in the component that owns the elements, and pass the classes down: each call makes
those of all slots. For an element that repeats many times, such as the cell of a table, write a
[recipe](./recipes.md) of its own.

In each slot the variants win over the base, as in a recipe: see
[which style wins](./recipes.md#which-style-wins).

A slot takes the result of `css()` too, for a style that slots or components share. Bind the result
to a constant first: a `css()` call written inside the recipe fails the build. See
[shared styles](./recipes.md#shared-styles).

To give the elements public classes that an application can use, declare them with `defineParts()`
and pass the block: `slotRecipe({ parts: select, slots: ["inner"], … })`. The parts are slots of the
recipe, and `slots` lists those that stay private. See
[recipes over parts](./parts.md#recipes-over-parts). `variantAttributes: ["root"]` lets an application
select a variant of a part: see [variants as attributes](./parts.md#variants-as-attributes).

Components that expose slot recipe variants as props can use `RecipeVariantProps<typeof field>`
for their variant type and `splitSlotRecipeProps(field, props)` to separate those variants from the
props forwarded to the root element. The result has the same `{ variantProps, otherProps }` shape as
`splitRecipeProps(...)`.
