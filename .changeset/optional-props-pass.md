---
"dx-styles": major
---

With `exactOptionalPropertyTypes` in the TypeScript config, a component may pass its optional props on. `button({ size })`, `variantAttributes(styles, { size })`, `splitRecipeProps(button, props)` and `assignVars(tokens, { bg })` were type errors (TS2375, TS2379, TS2769) where the prop may be `undefined`, and so were the values of partial and global themes, and a leaf with a default in a full theme. The types now take `undefined` there. It means what it did at run time: the axis has its default, and the leaf gets no value.

**Breaking**, in types only and only with this option: `RecipeVariantProps<typeof button>` and the `variantProps` of `splitRecipeProps()` and `splitSlotRecipeProps()` hold `undefined` too. So a `Record` over `Required<RecipeVariantProps<typeof button>>["size"]` is an error (TS2344), and so is `variantProps` for a component with `size?: "sm"` (TS2375, TS2379). Write `NonNullable<RecipeVariantProps<typeof button>["size"]>`, and `size?: "sm" | undefined` in that component.
