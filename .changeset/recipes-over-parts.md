---
"dx-styles": minor
---

Recipes take the parts of a component, and put the public class of each part first in what they return. See [Recipes over parts](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md#recipes-over-parts).

- `slotRecipe({ parts: select })` has a slot for each part of the block that `defineParts()` declares. A part without styles has its class too: `selectStyles().itemIndicator` is `"acme-select__item-indicator"`. `slots` beside `parts` lists private elements, with generated classes only.
- `recipe({ part: select.trigger })` does the same for one part, also for one that `extendParts()` adds.
- The class is written whole and first in the semantic and the atomic output, with `minifyClassNames`, without the plugin and in `dx-styles/test-support`. A recipe without parts keeps its CSS and its code, apart from the new hashed names.
- A style handle of a recipe over parts brings the class of the part. After a library moves a recipe to parts, an element that an application styles with such a handle is found as that part.
- A part in the place of a style, such as `css(select.trigger)` or `css({ "& > a": select.trigger })`, is an error.
- The types `VariantDefinitions` and `SlotVariantDefinitions` are exported. A library that emits declarations can now export a recipe without variants, which TypeScript refused with TS2883 or TS2742.
