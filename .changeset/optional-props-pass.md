---
"dx-styles": patch
---

With `exactOptionalPropertyTypes` in the TypeScript config, a component may pass its optional props on. `button({ size })`, `variantAttributes(styles, { size })`, `splitRecipeProps(button, props)` and `assignVars(tokens, { bg })` were type errors (TS2375, TS2379, TS2769) where the prop may be `undefined`, and so were the values of partial and global themes, and a leaf with a default in a full theme. The types now take `undefined` there. It means what it did at run time: the axis has its default, and the leaf gets no value.
