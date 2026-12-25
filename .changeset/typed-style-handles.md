---
"dx-styles": major
---

Style handles are typed by their recipe. A misspelled axis, value or slot is an error of TypeScript, and an editor offers the right ones, also for the recipes of a library with another copy of dx-styles.

```ts
createSlotRecipeStyleHandles(card).slots.titel; // Property 'titel' does not exist … Did you mean 'title'?
```

- A library names the type of its handles without repeating the styles: `RecipeStyleHandles<RecipeVariantProps<typeof button>>`, and `SlotRecipeStyleHandles<"root" | "title", RecipeVariantProps<typeof card>>`. Without type arguments both take any name, as in 1.x.
- `splitRecipeProps()` and `splitSlotRecipeProps()` report a wrong value for a recipe of another copy too. For a recipe without variants, `otherProps` keeps the types of the props.
- `grid({ columns: "2" })` compiles for `variants: { columns: { 2: … } }`.
- **Breaking**, in types only: no class and no CSS changes. These may stop compiling: a handle read by a name of the type `string`, a function over the handles of any recipe, type arguments of `slotRecipe()`, `splitRecipeProps()` or `createRecipeStyleHandles()`, a type with `Recipe<infer V>`, and the type `StyleHandle` for a handle of a library on the other major version. [The migration guide](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md#typescript) has what to write for each error.
