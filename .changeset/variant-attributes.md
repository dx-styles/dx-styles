---
"dx-styles": minor
---

An application can select a variant of a component's part, with a public class and an attribute: `.acme-select__popup[data-size="md"]`. See [Variants as attributes](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md#variants-as-attributes).

- `variantAttributes` in the config of a recipe over parts names the parts that carry the attributes: `slotRecipe({ parts: select, variantAttributes: ["root", "popup"], … })`, or `recipe({ part: select.trigger, variantAttributes: true, … })`.
- The new function `variantAttributes(selectStyles, { size: "md" })` returns them for a choice, with the defaults: `{ "data-size": "md" }`. The component puts them on each of these parts, also in a portal. An axis of `true` and `false` is an attribute that is there or not. The type of the result is `VariantAttributes`.
- Two axes with one attribute, and an axis with the attribute of a state of the part, are errors.
- An attribute is public API, so list only the parts that applications style by variant.
