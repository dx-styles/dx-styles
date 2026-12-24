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

**Breaking**, in types only. No class and no CSS changes.

- `handles.variants.size[name]` and `handles.slots[name]` with `name: string`: "Element implicitly has an 'any' type because expression of type 'string' can't be used to index type …" (TS7053). Give `name` the type of the values, or annotate the handles with `RecipeStyleHandles` or `SlotRecipeStyleHandles`, without type arguments.
- `variants.size` in the handles and `variantProps.size` of a recipe without variants: "Property 'size' does not exist on type …" (TS2339). There is no such variant, so remove the reading.
- `slotRecipe<"root">({ variants: { size: … } })`, with a type argument, has no variants in its type: "Property 'size' does not exist on type …" (TS2339) in its handles, in `RecipeVariantProps` and in `variantProps`, and TS2322 or TS2353 where a component gets `size`. TypeScript also stops checking the values in `card({ size: 5 })`. Remove the type argument.
- Code for the handles of any recipe. A function over `Recipe<V>` that lists them: "Argument of type 'unknown' is not assignable to parameter of type 'StylePart'" (TS2345), or that reads one by its name: TS2339 or TS7053. The handles of another recipe as `typeof buttonHandles`: TS2345 or TS2322. `ReturnType<typeof createRecipeStyleHandles>`: "Property 'size' does not exist on type '{}'" (TS2339). Annotate these handles with `RecipeStyleHandles` or `SlotRecipeStyleHandles`, without type arguments.
- With `exactOptionalPropertyTypes`, `handles.slots` for a type of your own whose slots are optional: "Argument of type … is not assignable to parameter of type … with 'exactOptionalPropertyTypes: true'" (TS2379), or TS2375 for a property. A slot without styles has `undefined`, so write `StyleHandle | undefined` in that type.
- `splitRecipeProps(value, props).variantProps.size` with `value: any`: "Property 'size' does not exist on type 'object'" (TS2339). Give the recipe its type.
- Type arguments of `splitRecipeProps()`, `splitSlotRecipeProps()`, `createRecipeStyleHandles()` and `createSlotRecipeStyleHandles()`: "Argument of type … is not assignable to parameter of type …" (TS2345) or "Expected 2 type arguments, but got 3" (TS2558). Remove them.
- `T extends Recipe<infer V> ? RecipeConfig<V> : never`: "Type 'V' does not satisfy the constraint 'VariantDefinitions'" (TS2344). The same for a type of your own that wants styles there. Write `infer V extends VariantDefinitions`, and for `SlotRecipe` `infer V extends SlotVariantDefinitions<string>`.

Between 1.x and 2.0, in both directions, `css()` takes the style handles of a library with the other version, and an annotation with `StyleHandle`, `RecipeStyleHandles` or `SlotRecipeStyleHandles` does not (TS2322 or TS2741). Pass such handles to `css()`, or bring both packages to one major. The types of a recipe from a library on 1.x have no value for a numeric key such as `2`, so its handles have none either: annotate them with `RecipeStyleHandles`.
