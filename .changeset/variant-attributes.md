---
"dx-styles": minor
---

An application can select a variant of a component's part, with a public class and an attribute.

- `variantAttributes` in the config of a recipe over parts names the parts that carry the attributes: `slotRecipe({ parts: select, variantAttributes: ["root", "popup"], … })`, or `recipe({ part: select.trigger, variantAttributes: true, … })`.
- The new function `variantAttributes(selectStyles, { size: "md" })` returns them for a choice, with the defaults: `{ "data-size": "md" }`. The component puts them on each of these parts, also in a portal. An axis of `true` and `false` is an attribute that is there or not. The type of the result is `VariantAttributes`.
- The application writes `.acme-select__popup[data-size="md"]`. The classes and the attributes are the same in the semantic and the atomic output, with `minifyClassNames`, without the plugin and in `dx-styles/test-support`.
- `recipes` in the styling manifest lists the recipes over parts with their variants, their defaults and the selector of each value.
- Two axes with one attribute, and an axis with the attribute of a state of the part, are errors.
- A recipe that does not use the option keeps its code and its CSS. An attribute is public API, so list only the parts that applications style by variant.
